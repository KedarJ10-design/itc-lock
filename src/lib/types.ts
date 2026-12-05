export type InvoiceStatus =
  | "UNVERIFIED"
  | "GST_HELD"
  | "FIX_REQUESTED"
  | "CLEARED_TO_RELEASE"
  | "SETTLED";

export type ImsAction = "ACCEPT" | "REJECT" | "KEEP_PENDING" | "NONE";

export type NoticeLang = "mr" | "hi" | "en";

export interface MismatchImsAnalysis {
  mismatchCategory:
    | "EXACT_MATCH"
    | "FORMAT_DRIFT"
    | "UNFILED_VENDOR"
    | "TAX_HEAD_SWAP"
    | "B2C_OR_WRONG_GSTIN"
    | "AMOUNT_MISMATCH";
  rootCauseSummary: string;
  buyerCashImpactExplanation: string;
  imsRecommendedAction: "ACCEPT" | "REJECT" | "KEEP_PENDING";
  imsRationale: string;
  recommendedNextStep: string;
  aiSource?: string;
}

export interface BillExtractionResult {
  supplierName: string;
  supplierGstin: string;
  buyerGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  placeOfSupplyStateCode: string;
  hsnCodes: string[];
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalAmount: number;
  taxSlabAnomalyFlag: boolean;
  taxSlabAnomalyReason: string;
  extractionConfidence: number;
  rawLineItems: Array<{
    description: string;
    hsn: string;
    qty?: number;
    rate?: number;
    gstPercent?: number;
    taxableAmount: number;
  }>;
  aiSource?: string;
}

export interface MultilingualNotice {
  language: NoticeLang;
  subject: string;
  whatsappMessage: string;
  formalEmailBody: string;
  requiredVendorActionChecklist: string[];
  legalReference: string;
  paymentHoldNoticeLine: string;
  aiSource?: string;
}

export interface CaCopilotResult {
  answer: string;
  detectedLanguage: NoticeLang;
  citedInvoices: string[];
  keyFiguresRupees: {
    verifiedItc: number;
    heldInBuyerBank: number;
    netPayableToGovt: number;
  };
  suggestedAction: string;
  aiSource?: string;
}
