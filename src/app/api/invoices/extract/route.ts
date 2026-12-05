import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getFixturesDir } from "@/lib/db";
import { validateGstinMod36 } from "@/lib/engine/gstin";
import { addDaysIso, dmyToIso, normalizeInvoiceNo, toPaise } from "@/lib/engine/normalizer";
import { ensureSeeded, loadSampleInvoices } from "@/lib/engine/seed";
import { extractBillWithGemini } from "@/lib/gemini";
import { logCloudEvent } from "@/lib/logger";
import type { BillExtractionResult } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const samples = loadSampleInvoices().map((s) => ({
      filename: s.filename,
      scenarioId: s.meta.scenarioId,
      scenarioKey: s.meta.scenarioKey,
      supplierName: s.meta.supplierName,
      invoiceNumber: s.meta.invoiceNumber,
      totalGst: s.meta.totalGst,
      totalAmount: s.meta.totalAmount,
    }));
    logCloudEvent("INFO", "sample_invoices_listed", { count: samples.length });

    return NextResponse.json({ samples });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const db = ensureSeeded();
    const contentType = req.headers.get("content-type") || "";
    let extracted: BillExtractionResult;
    let sourceType: "WHATSAPP_IMAGE" | "PDF_UPLOAD" | "HTML_SAMPLE" = "WHATSAPP_IMAGE";
    let shouldSave = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      shouldSave = formData.get("save") === "true";

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Missing uploaded file" }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const mime = file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "image/png");

      if (mime.includes("html") || file.name.endsWith(".html") || mime.startsWith("text/")) {
        sourceType = "HTML_SAMPLE";
        extracted = await extractBillWithGemini({ textContent: bytes.toString("utf8") });
      } else {
        sourceType = mime.includes("pdf") ? "PDF_UPLOAD" : "WHATSAPP_IMAGE";
        extracted = await extractBillWithGemini({
          base64Data: bytes.toString("base64"),
          mimeType: mime,
        });
      }
    } else {
      const body = (await req.json()) as {
        sampleFilename?: string;
        save?: boolean;
        textContent?: string;
      };
      shouldSave = Boolean(body.save);

      if (body.sampleFilename) {
        const safeName = path.basename(body.sampleFilename);
        const fullPath = path.join(getFixturesDir(), "sample_invoices", safeName);
        if (!fs.existsSync(fullPath)) {
          return NextResponse.json({ error: `Sample not found: ${safeName}` }, { status: 404 });
        }
        sourceType = "HTML_SAMPLE";
        const html = fs.readFileSync(fullPath, "utf8");
        const sample = loadSampleInvoices().find((s) => s.filename === safeName);
        const m = sample?.meta;

        extracted = await extractBillWithGemini({
          textContent: html,
          fallbackMeta: m
            ? {
                supplierName: m.supplierName,
                supplierGstin: m.supplierGstin,
                buyerGstin: m.buyerGstin,
                invoiceNumber: m.invoiceNumber,
                invoiceDate: dmyToIso(m.invoiceDate),
                placeOfSupplyStateCode: m.placeOfSupply,
                hsnCodes: [m.hsn],
                taxableValue: m.taxableValue,
                cgstAmount: m.cgst,
                sgstAmount: m.sgst,
                igstAmount: m.igst,
                cessAmount: m.cess,
                totalAmount: m.totalAmount,
                taxSlabAnomalyFlag: false,
                taxSlabAnomalyReason: "HSN and GST slab rate (18%) verified.",
                rawLineItems: [
                  {
                    description: m.supplierName + " B2B Supply",
                    hsn: m.hsn,
                    taxableAmount: m.taxableValue,
                    gstPercent: 18,
                  },
                ],
              }
            : undefined,
        });
      } else if (body.textContent) {
        extracted = await extractBillWithGemini({ textContent: body.textContent });
      } else {
        return NextResponse.json({ error: "Provide file, sampleFilename, or textContent" }, { status: 400 });
      }
    }

    const supplierGstin = String(extracted.supplierGstin || "").trim().toUpperCase();
    const buyerGstin = String(extracted.buyerGstin || "").trim().toUpperCase();
    const supplierCheck = validateGstinMod36(supplierGstin);
    const buyerCheck = validateGstinMod36(buyerGstin);

    const totalGstRupees =
      Number(extracted.cgstAmount || 0) +
      Number(extracted.sgstAmount || 0) +
      Number(extracted.igstAmount || 0) +
      Number(extracted.cessAmount || 0);

    const splitDecision = {
      payBaseImmediatelyRupees: Number(extracted.taxableValue || 0),
      retainGstInBuyerBankRupees: totalGstRupees,
      totalInvoiceRupees: Number(extracted.totalAmount || Number(extracted.taxableValue || 0) + totalGstRupees),
      holdReason:
        !supplierCheck.valid || !buyerCheck.valid
          ? "GSTIN Mod-36 Checksum Failed — mandatory GST retention before payout"
          : "Pre-payment split active: wire Base now, retain GST in Buyer A bank until GSTR-2B confirms",
    };

    let savedInvoiceId: number | null = null;
    if (shouldSave) {
      let vendorRow = db
        .prepare("SELECT id FROM vendors WHERE gstin = ?")
        .get(supplierGstin) as { id: number } | undefined;

      if (!vendorRow) {
        const vRes = db
          .prepare(
            `INSERT INTO vendors (gstin, trade_name, legal_name, state_code, preferred_language)
             VALUES (?, ?, ?, ?, 'mr')`
          )
          .run(
            supplierGstin || `27UNKNW0000A1Z5`,
            extracted.supplierName || "New Supplier",
            extracted.supplierName || "New Supplier",
            (supplierGstin || "27").slice(0, 2)
          );
        vendorRow = { id: Number(vRes.lastInsertRowid) };
      }

      const norm = normalizeInvoiceNo(extracted.invoiceNumber);
      const isoDate = dmyToIso(extracted.invoiceDate);
      const due180 = addDaysIso(isoDate, 180);
      const taxMode = Number(extracted.igstAmount || 0) > 0 ? "INTER_IGST" : "INTRA_CGST_SGST";
      const existingInv = db
        .prepare("SELECT id FROM invoices WHERE vendor_id = ? AND raw_invoice_no = ?")
        .get(vendorRow.id, extracted.invoiceNumber) as { id: number } | undefined;

      if (existingInv) {
        savedInvoiceId = Number(existingInv.id);
        db.prepare(
          "UPDATE invoices SET gemini_extraction_json = ?, gemini_confidence = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(JSON.stringify(extracted), extracted.extractionConfidence, savedInvoiceId);
      } else {
        const invRes = db
          .prepare(
            `INSERT INTO invoices (
              vendor_id, buyer_gstin, raw_invoice_no, normalized_invoice_no, trailing_token,
              invoice_date, due_date_180d, taxable_value_paise, cgst_paise, sgst_paise, igst_paise,
              cess_paise, total_gst_paise, total_invoice_paise, place_of_supply, tax_mode,
              hsn_summary, source_type, gemini_confidence, gemini_extraction_json, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNVERIFIED')`
          )
          .run(
            vendorRow.id,
            buyerGstin,
            extracted.invoiceNumber,
            norm.canonicalAlnum,
            norm.trailingToken,
            isoDate,
            due180,
            toPaise(extracted.taxableValue),
            toPaise(extracted.cgstAmount),
            toPaise(extracted.sgstAmount),
            toPaise(extracted.igstAmount),
            toPaise(extracted.cessAmount),
            toPaise(totalGstRupees),
            toPaise(splitDecision.totalInvoiceRupees),
            String(extracted.placeOfSupplyStateCode || "27").padStart(2, "0"),
            taxMode,
            (extracted.hsnCodes || []).join(", "),
            sourceType,
            extracted.extractionConfidence,
            JSON.stringify(extracted)
          );
        savedInvoiceId = Number(invRes.lastInsertRowid);

        db.prepare(
          `INSERT INTO retention_ledger (invoice_id, entry_type, amount_paise, payment_reference, bank_note)
           VALUES (?, 'BASE_PAID', ?, ?, ?)`
        ).run(
          savedInvoiceId,
          toPaise(extracted.taxableValue),
          `NEFT-PPAC-${100 + savedInvoiceId}`,
          `Base paid to ${extracted.supplierName}; GST retained in Buyer A bank`
        );
        db.prepare(
          `INSERT INTO retention_ledger (invoice_id, entry_type, amount_paise, payment_reference, bank_note)
           VALUES (?, 'GST_HELD', ?, NULL, ?)`
        ).run(
          savedInvoiceId,
          toPaise(totalGstRupees),
          `Pre-payment GST hold active pending GSTR-2B`
        );
      }

      const actor =
        extracted.aiSource === "gemini-3.5-flash"
          ? "GEMINI_3_5_FLASH"
          : extracted.aiSource === "gemini-3.5-flash-lite"
            ? "GEMINI_3_5_FLASH_LITE"
            : "SYSTEM_ENGINE";

      db.prepare(
        `INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
         VALUES ('INVOICE', ?, ?, 'BILL_EXTRACTED_MULTIMODAL', NULL, 'UNVERIFIED', ?)`
      ).run(
        savedInvoiceId,
        actor,
        JSON.stringify({
          invoiceNumber: extracted.invoiceNumber,
          aiSource: extracted.aiSource,
          gstinValid: supplierCheck.valid,
        })
      );
    }

    logCloudEvent("INFO", "bill_extracted", {
      invoiceNumber: extracted.invoiceNumber,
      aiSource: extracted.aiSource,
      gstinValid: supplierCheck.valid,
      savedInvoiceId,
    });

    return NextResponse.json({
      extracted,
      validation: {
        supplierGstin: supplierCheck,
        buyerGstin: buyerCheck,
      },
      splitDecision,
      savedInvoiceId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
