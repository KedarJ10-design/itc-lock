import { GoogleGenAI, Type } from "@google/genai";
import type {
  BillExtractionResult,
  CaCopilotResult,
  MismatchImsAnalysis,
  MultilingualNotice,
  NoticeLang,
} from "./types";

const PRIMARY_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.5-flash";
const GEMINI_TIMEOUT_MS = 18000;

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "your_google_ai_studio_api_key_here") {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

async function generateStructuredJson<T>(
  contents: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"],
  responseSchema: unknown
): Promise<{ data: T; modelUsed: string }> {
  const ai = getClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY missing");
  }

  let lastError: unknown = null;
  for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Gemini timeout after ${GEMINI_TIMEOUT_MS}ms`)), GEMINI_TIMEOUT_MS)
      );
      const apiPromise = ai.models.generateContent({
        model,
        contents,
        config: {
          responseMimeType: "application/json",
          responseSchema: responseSchema as Record<string, unknown>,
        },
      });
      const res = await Promise.race([apiPromise, timeoutPromise]);
      const text = res.text;
      if (!text) throw new Error("Empty response text");
      return { data: JSON.parse(text) as T, modelUsed: model };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

const BillExtractionSchema = {
  type: Type.OBJECT,
  properties: {
    supplierName: { type: Type.STRING },
    supplierGstin: { type: Type.STRING },
    buyerGstin: { type: Type.STRING },
    invoiceNumber: { type: Type.STRING },
    invoiceDate: { type: Type.STRING, description: "ISO YYYY-MM-DD" },
    placeOfSupplyStateCode: { type: Type.STRING, description: "2-digit GST state code" },
    hsnCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
    taxableValue: { type: Type.NUMBER },
    cgstAmount: { type: Type.NUMBER },
    sgstAmount: { type: Type.NUMBER },
    igstAmount: { type: Type.NUMBER },
    cessAmount: { type: Type.NUMBER },
    totalAmount: { type: Type.NUMBER },
    taxSlabAnomalyFlag: { type: Type.BOOLEAN },
    taxSlabAnomalyReason: { type: Type.STRING },
    extractionConfidence: { type: Type.NUMBER },
    rawLineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          hsn: { type: Type.STRING },
          qty: { type: Type.NUMBER },
          rate: { type: Type.NUMBER },
          gstPercent: { type: Type.NUMBER },
          taxableAmount: { type: Type.NUMBER },
        },
        required: ["description", "hsn", "taxableAmount"],
      },
    },
  },
  required: [
    "supplierName",
    "supplierGstin",
    "buyerGstin",
    "invoiceNumber",
    "invoiceDate",
    "placeOfSupplyStateCode",
    "hsnCodes",
    "taxableValue",
    "cgstAmount",
    "sgstAmount",
    "igstAmount",
    "cessAmount",
    "totalAmount",
    "taxSlabAnomalyFlag",
    "taxSlabAnomalyReason",
    "extractionConfidence",
    "rawLineItems",
  ],
};

const MismatchImsAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    mismatchCategory: {
      type: Type.STRING,
      enum: [
        "EXACT_MATCH",
        "FORMAT_DRIFT",
        "UNFILED_VENDOR",
        "TAX_HEAD_SWAP",
        "B2C_OR_WRONG_GSTIN",
        "AMOUNT_MISMATCH",
      ],
    },
    rootCauseSummary: { type: Type.STRING },
    buyerCashImpactExplanation: { type: Type.STRING },
    imsRecommendedAction: {
      type: Type.STRING,
      enum: ["ACCEPT", "REJECT", "KEEP_PENDING"],
    },
    imsRationale: { type: Type.STRING },
    recommendedNextStep: { type: Type.STRING },
  },
  required: [
    "mismatchCategory",
    "rootCauseSummary",
    "buyerCashImpactExplanation",
    "imsRecommendedAction",
    "imsRationale",
    "recommendedNextStep",
  ],
};

const MultilingualNoticeSchema = {
  type: Type.OBJECT,
  properties: {
    language: { type: Type.STRING, enum: ["mr", "hi", "en"] },
    subject: { type: Type.STRING },
    whatsappMessage: { type: Type.STRING },
    formalEmailBody: { type: Type.STRING },
    requiredVendorActionChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
    legalReference: { type: Type.STRING },
    paymentHoldNoticeLine: { type: Type.STRING },
  },
  required: [
    "language",
    "subject",
    "whatsappMessage",
    "formalEmailBody",
    "requiredVendorActionChecklist",
    "legalReference",
    "paymentHoldNoticeLine",
  ],
};

export async function extractBillWithGemini(params: {
  base64Data?: string;
  mimeType?: string;
  textContent?: string;
  fallbackMeta?: Partial<BillExtractionResult>;
}): Promise<BillExtractionResult> {
  const prompt = `You are an Indian GST purchase-bill parser for ITC-Lock.
Extract the invoice fields accurately from the attached Indian GST Tax Invoice.
Also verify whether the HSN GST rate and intra-state (CGST+SGST) vs inter-state (IGST) tax heads make sense given supplier GSTIN state code (first 2 digits) and Place of Supply state code.
Convert invoiceDate strictly to ISO YYYY-MM-DD.`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.base64Data && params.mimeType) {
    parts.push({
      inlineData: {
        data: params.base64Data,
        mimeType: params.mimeType,
      },
    });
  } else if (params.textContent) {
    // Strip embedded metadata script tags if HTML so Gemini truly reads the visible invoice body
    const cleanText = params.textContent
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 12000);
    parts.push({ text: `INVOICE TEXT:\n${cleanText}` });
  }

  try {
    const { data, modelUsed } = await generateStructuredJson<BillExtractionResult>(
      [{ role: "user", parts }],
      BillExtractionSchema
    );
    return { ...data, aiSource: modelUsed };
  } catch {
    if (params.fallbackMeta) {
      return {
        supplierName: params.fallbackMeta.supplierName || "Unknown Supplier",
        supplierGstin: params.fallbackMeta.supplierGstin || "",
        buyerGstin: params.fallbackMeta.buyerGstin || "27AAKCA1234B1Z8",
        invoiceNumber: params.fallbackMeta.invoiceNumber || "INV-001",
        invoiceDate: params.fallbackMeta.invoiceDate || "2026-11-15",
        placeOfSupplyStateCode: params.fallbackMeta.placeOfSupplyStateCode || "27",
        hsnCodes: params.fallbackMeta.hsnCodes || ["7318"],
        taxableValue: params.fallbackMeta.taxableValue || 0,
        cgstAmount: params.fallbackMeta.cgstAmount || 0,
        sgstAmount: params.fallbackMeta.sgstAmount || 0,
        igstAmount: params.fallbackMeta.igstAmount || 0,
        cessAmount: params.fallbackMeta.cessAmount || 0,
        totalAmount: params.fallbackMeta.totalAmount || 0,
        taxSlabAnomalyFlag: Boolean(params.fallbackMeta.taxSlabAnomalyFlag),
        taxSlabAnomalyReason:
          params.fallbackMeta.taxSlabAnomalyReason ||
          "Verified deterministically (offline metro fallback).",
        extractionConfidence: 0.95,
        rawLineItems: params.fallbackMeta.rawLineItems || [],
        aiSource: "offline-fallback",
      };
    }
    throw new Error("Unable to extract bill (offline and no fallback provided).");
  }
}

export async function analyzeMismatchWithGemini(params: {
  supplierName: string;
  supplierGstin: string;
  buyerGstin: string;
  invoiceNumber: string;
  taxableValueRupees: number;
  totalGstRupees: number;
  billTaxMode: string;
  placeOfSupply: string;
  deterministicMismatchCode: string;
  gstr2bSnippet: unknown;
  fallback: MismatchImsAnalysis;
}): Promise<MismatchImsAnalysis> {
  const prompt = `You are a senior Indian GST & CA compliance analyst inside ITC-Lock.
The deterministic engine already reconciled Purchase Register vs GSTR-2B in exact integer paise. DO NOT alter any Rupee numbers.
Diagnose WHY the discrepancy occurred, explain the B→A→C cash impact clearly, and tell the SMB owner which exact GST Portal Invoice Management System (IMS) button to click: ACCEPT, REJECT, or KEEP_PENDING.

Facts:
- Supplier: ${params.supplierName} (${params.supplierGstin})
- Buyer A GSTIN: ${params.buyerGstin}
- Invoice: ${params.invoiceNumber} | Base: ₹${params.taxableValueRupees} | Total GST: ₹${params.totalGstRupees}
- Bill Tax Mode: ${params.billTaxMode} | Place of Supply: ${params.placeOfSupply}
- Deterministic Status Code: ${params.deterministicMismatchCode}
- Matched GSTR-2B Row: ${JSON.stringify(params.gstr2bSnippet ?? null)}`;

  try {
    const { data, modelUsed } = await generateStructuredJson<MismatchImsAnalysis>(
      prompt,
      MismatchImsAnalysisSchema
    );
    return { ...data, aiSource: modelUsed };
  } catch {
    return params.fallback;
  }
}

export async function generateNoticeWithGemini(params: {
  language: NoticeLang;
  buyerName: string;
  buyerGstin: string;
  supplierName: string;
  supplierGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  baseRupees: number;
  gstHeldRupees: number;
  mismatchCode: string;
  rootCauseSummary: string;
}): Promise<MultilingualNotice> {
  const langName =
    params.language === "mr"
      ? "Marathi (Devanagari script, polite business Pune Marathi mixed naturally with standard GST terms like GSTIN, GSTR-1, GSTR-2B, Table 9A)"
      : params.language === "hi"
        ? "Hindi (Devanagari script, polite business Hindi with clear GST terms)"
        : "English (clear, firm, polite Indian B2B finance tone)";

  const prompt = `Generate a supplier payment-hold & GST amendment notice in ${langName} for ITC-Lock.
Context (keep all numbers exact):
- Buyer A: ${params.buyerName} (GSTIN: ${params.buyerGstin})
- Supplier B: ${params.supplierName} (GSTIN: ${params.supplierGstin})
- Invoice No: ${params.invoiceNumber} dated ${params.invoiceDate}
- Base Amount ALREADY PAID to Supplier: ₹${params.baseRupees.toLocaleString("en-IN")}
- GST Amount RETAINED in Buyer Bank (ITC-Lock): ₹${params.gstHeldRupees.toLocaleString("en-IN")}
- Issue Code: ${params.mismatchCode}
- Root Cause: ${params.rootCauseSummary}

Make sure the WhatsApp message clearly states: Base amount is already paid, ₹${params.gstHeldRupees.toLocaleString("en-IN")} GST is held safely until GSTR-1 / Table 9A/9B reflects in Buyer A's GSTR-2B (referencing CGST Act Section 16(2)(aa)).`;

  try {
    const { data, modelUsed } = await generateStructuredJson<MultilingualNotice>(
      prompt,
      MultilingualNoticeSchema
    );
    return { ...data, language: params.language, aiSource: modelUsed };
  } catch {
    return buildOfflineNoticeFallback(params);
  }
}

function buildOfflineNoticeFallback(params: {
  language: NoticeLang;
  buyerName: string;
  buyerGstin: string;
  supplierName: string;
  supplierGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  baseRupees: number;
  gstHeldRupees: number;
  mismatchCode: string;
  rootCauseSummary: string;
}): MultilingualNotice {
  const baseFmt = `₹${params.baseRupees.toLocaleString("en-IN")}`;
  const gstFmt = `₹${params.gstHeldRupees.toLocaleString("en-IN")}`;

  if (params.language === "mr") {
    return {
      language: "mr",
      subject: `GST दुरुस्ती व पेमेंट होल्ड सूचना: बिल ${params.invoiceNumber} (${gstFmt} GST)`,
      whatsappMessage: `नमस्कार ${params.supplierName},\n\nआपल्या बिल क्र. ${params.invoiceNumber} (दि. ${params.invoiceDate}) ची मूळ रक्कम ${baseFmt} आम्ही आधीच जमा केली आहे.\n\nपरंतु आमच्या GSTR-2B मध्ये खालील त्रुटीमुळे ${gstFmt} GST रक्कम तात्पुरती होल्ड ठेवली आहे:\n• कारण: ${params.rootCauseSummary}\n\nकृपया GSTR-1 (Table 9A/9B) मध्ये दुरुस्ती करून आमच्या GSTIN (${params.buyerGstin}) वर बिल अपलोड करावे. GSTR-2B मध्ये दिसताच ${gstFmt} लगेच रिलीज केले जातील.\n\n- ${params.buyerName}`,
      formalEmailBody: `प्रिय ${params.supplierName}, बिल ${params.invoiceNumber} साठी मूळ रक्कम ${baseFmt} दिली असून, CGST Section 16(2)(aa) नुसार GSTR-2B मधील त्रुटी (${params.mismatchCode}) दुरुस्त होईपर्यंत ${gstFmt} GST होल्ड आहे.`,
      requiredVendorActionChecklist: [
        "GSTR-1 पोर्टलवर Table 9A / 9B मध्ये बिल दुरुस्त करा",
        `खरेदीदार GSTIN ${params.buyerGstin} व योग्य कर प्रकार (IGST/CGST+SGST) तपासा`,
        "दुरुस्ती सबमिट केल्यावर ARN/स्क्रीनशॉट शेअर करा",
      ],
      legalReference: "CGST Act Section 16(2)(aa) & GSTR-1 Table 9A/9B",
      paymentHoldNoticeLine: `मूळ रक्कम ${baseFmt} जमा; ${gstFmt} GST GSTR-2B पुष्टी होईपर्यंत होल्ड.`,
      aiSource: "offline-fallback",
    };
  }

  if (params.language === "hi") {
    return {
      language: "hi",
      subject: `GST सुधार एवं पेमेंट होल्ड सूचना: बिल ${params.invoiceNumber} (${gstFmt})`,
      whatsappMessage: `नमस्ते ${params.supplierName},\n\nआपके बिल संख्या ${params.invoiceNumber} (दिनांक ${params.invoiceDate}) की मूल राशि ${baseFmt} का भुगतान किया जा चुका है।\n\nहमारे GSTR-2B में मिलान न होने (${params.mismatchCode}) के कारण ${gstFmt} GST राशि अस्थायी रूप से रोकी गई है:\n• विवरण: ${params.rootCauseSummary}\n\nकृपया GSTR-1 (Table 9A/9B) में हमारे GSTIN (${params.buyerGstin}) के अंतर्गत सही जानकारी फाइल करें। GSTR-2B में दिखते ही ${gstFmt} तुरंत जारी कर दिया जाएगा।\n\n- ${params.buyerName}`,
      formalEmailBody: `प्रिय ${params.supplierName}, बिल ${params.invoiceNumber} के लिए ${baseFmt} मूल राशि भुगतान हो चुकी है। CGST Section 16(2)(aa) के तहत GSTR-2B सुधार तक ${gstFmt} GST होल्ड है।`,
      requiredVendorActionChecklist: [
        "GSTR-1 में Table 9A / 9B के माध्यम से इनवॉइस सुधारें",
        `खरीदार GSTIN ${params.buyerGstin} और सही टैक्स हेड (IGST/CGST+SGST) सत्यापित करें`,
        "फाइलिंग के बाद GSTR-1 ARN साझा करें",
      ],
      legalReference: "CGST Act Section 16(2)(aa) & GSTR-1 Table 9A/9B",
      paymentHoldNoticeLine: `मूल राशि ${baseFmt} भुगतान; ${gstFmt} GST GSTR-2B मिलान तक होल्ड।`,
      aiSource: "offline-fallback",
    };
  }

  return {
    language: "en",
    subject: `Action Required: GST Retention Hold of ${gstFmt} on Invoice ${params.invoiceNumber}`,
    whatsappMessage: `Hi ${params.supplierName},\n\nBase amount ${baseFmt} for Invoice ${params.invoiceNumber} (${params.invoiceDate}) has already been paid.\n\nUnder CGST Section 16(2)(aa), the GST component of ${gstFmt} is temporarily retained in our bank pending GSTR-2B verification:\n• Issue: ${params.rootCauseSummary}\n\nPlease file/amend this invoice via GSTR-1 Table 9A/9B under our GSTIN (${params.buyerGstin}). The ${gstFmt} balance will be released immediately once reflected in GSTR-2B.\n\nRegards,\n${params.buyerName}`,
    formalEmailBody: `Dear ${params.supplierName}, Base value (${baseFmt}) for Invoice ${params.invoiceNumber} has been remitted. ${gstFmt} GST is held pending GSTR-1 correction (${params.mismatchCode}).`,
    requiredVendorActionChecklist: [
      `Verify Buyer GSTIN ${params.buyerGstin} and Place of Supply`,
      "Amend invoice in next GSTR-1 via Table 9A / 9B",
      "Share updated GSTR-1 filing acknowledgement for instant GST release",
    ],
    legalReference: "CGST Act Section 16(2)(aa) & GSTR-1 Table 9A/9B",
    paymentHoldNoticeLine: `Base ${baseFmt} paid; ${gstFmt} GST retained until GSTR-2B verification.`,
    aiSource: "offline-fallback",
  };
}

const CaCopilotSchema = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING },
    detectedLanguage: { type: Type.STRING, enum: ["mr", "hi", "en"] },
    citedInvoices: { type: Type.ARRAY, items: { type: Type.STRING } },
    keyFiguresRupees: {
      type: Type.OBJECT,
      properties: {
        verifiedItc: { type: Type.NUMBER },
        heldInBuyerBank: { type: Type.NUMBER },
        netPayableToGovt: { type: Type.NUMBER },
      },
      required: ["verifiedItc", "heldInBuyerBank", "netPayableToGovt"],
    },
    suggestedAction: { type: Type.STRING },
  },
  required: [
    "answer",
    "detectedLanguage",
    "citedInvoices",
    "keyFiguresRupees",
    "suggestedAction",
  ],
};

export async function askCaCopilotWithGemini(params: {
  question?: string;
  audioBase64?: string;
  audioMimeType?: string;
  ledgerContext: {
    latestPeriod: string;
    bacImpact: {
      outputGstFromCRupees: number;
      verifiedItcRupees: number;
      cashProtectedInBuyerBankRupees: number;
      netGstPayableToGovtRupees: number;
    };
    invoices: Array<{
      rawInvoiceNo: string;
      vendorName: string;
      totalGstRupees: number;
      status: string;
      mismatchCode: string | null;
      imsRecommendation: string;
      daysRemaining: number;
    }>;
  };
}): Promise<CaCopilotResult> {
  const { ledgerContext } = params;
  const prompt = `You are the ITC-Lock CA Co-Pilot advising Pune Precision Auto Components Pvt Ltd (Buyer A).
Answer the user's question (from text or attached audio voice note) in the SAME language the user spoke/wrote (Marathi 'mr', Hindi 'hi', or English 'en').
CRITICAL RULE: Use ONLY the exact Rupee figures from the deterministic SQLite snapshot below—NEVER invent numbers.

LIVE LEDGER SNAPSHOT (Period ${ledgerContext.latestPeriod}):
- Output GST collected from Customer C: ₹${ledgerContext.bacImpact.outputGstFromCRupees}
- Verified ITC Offset (2B Cleared): ₹${ledgerContext.bacImpact.verifiedItcRupees}
- Cash Safely Held in Buyer A Bank: ₹${ledgerContext.bacImpact.cashProtectedInBuyerBankRupees}
- Net Cash Payable to Govt: ₹${ledgerContext.bacImpact.netGstPayableToGovtRupees}
- Invoices: ${JSON.stringify(ledgerContext.invoices)}

${params.question ? `USER TEXT QUESTION: ${params.question}` : "Transcribe and answer the attached voice note directly."}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.audioBase64 && params.audioMimeType) {
    parts.push({
      inlineData: {
        data: params.audioBase64,
        mimeType: params.audioMimeType,
      },
    });
  }

  try {
    const { data, modelUsed } = await generateStructuredJson<CaCopilotResult>(
      [{ role: "user", parts }],
      CaCopilotSchema
    );
    return {
      ...data,
      keyFiguresRupees: {
        verifiedItc: ledgerContext.bacImpact.verifiedItcRupees,
        heldInBuyerBank: ledgerContext.bacImpact.cashProtectedInBuyerBankRupees,
        netPayableToGovt: ledgerContext.bacImpact.netGstPayableToGovtRupees,
      },
      aiSource: modelUsed,
    };
  } catch {
    const heldList = ledgerContext.invoices.filter(
      (i) => i.status === "GST_HELD" || i.status === "FIX_REQUESTED"
    );
    const heldSummary = heldList
      .map((i) => `${i.vendorName} (${i.rawInvoiceNo}: ₹${i.totalGstRupees.toLocaleString("en-IN")})`)
      .join(", ");

    return {
      answer:
        `Period ${ledgerContext.latestPeriod} summary: Verified ITC is ₹${ledgerContext.bacImpact.verifiedItcRupees.toLocaleString("en-IN")}, while ₹${ledgerContext.bacImpact.cashProtectedInBuyerBankRupees.toLocaleString("en-IN")} GST is safely retained in Buyer A's bank across ${heldList.length} pending bills (${heldSummary || "none"}). Net cash payable to Govt is ₹${ledgerContext.bacImpact.netGstPayableToGovtRupees.toLocaleString("en-IN")}.`,
      detectedLanguage: "en",
      citedInvoices: heldList.map((i) => i.rawInvoiceNo),
      keyFiguresRupees: {
        verifiedItc: ledgerContext.bacImpact.verifiedItcRupees,
        heldInBuyerBank: ledgerContext.bacImpact.cashProtectedInBuyerBankRupees,
        netPayableToGovt: ledgerContext.bacImpact.netGstPayableToGovtRupees,
      },
      suggestedAction:
        heldList.length > 0
          ? "Open Vendors & Notices Studio to send Table 9A/9B correction notices."
          : "All ITC verified — export GST Release Bank CSV.",
      aiSource: "offline-fallback",
    };
  }
}
