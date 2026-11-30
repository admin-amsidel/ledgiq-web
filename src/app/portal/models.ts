/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
/** The shapes ledgiq-backend sends and takes (see its dto package). Amounts arrive as numbers. */

export type Role = 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'BILLING' | 'VIEWER';
export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner', ADMIN: 'Admin', ACCOUNTANT: 'Accountant', BILLING: 'Billing staff', VIEWER: 'Viewer',
};

export interface User {
  id: number; userId: string; name: string; email?: string; phone?: string; role: Role;
  brandId?: number; brandCode?: string; brandName?: string; active: boolean; mustChangePin: boolean;
}

export interface LoginResponse { token: string; tokenType: string; expiresAt: string; user: User; }

export interface MenuNode {
  code: string; name: string; description: string; checkpoint: number; path?: string; icon: string;
  shortcut?: string; children: MenuNode[];
}

export interface Access { all: boolean; codes: string[]; menus: MenuNode[]; }

export interface Brand {
  id: number; code: string; name: string; legalName?: string; active: boolean; address?: string; stateCode: string;
  gstNumber?: string; pan?: string; contactNumber?: string; email?: string; bankName?: string; bankAccountNumber?: string;
  ifscCode?: string; upiId?: string; colorPalette?: string; fyStartMonth: number; booksFrom?: string;
  /** Printed invoices and quotations: dark and accent colours (#rrggbb); none = black and gold. */
  docColorDark?: string | null; docColorAccent?: string | null;
  inventoryEnabled: boolean; gstEnabled: boolean; roundOffEnabled: boolean; negativeStockAllowed: boolean;
  /** When the logo last changed; absent = no logo (the logo itself: GET /api/brands/{id}/logo). */
  logoUpdatedAt?: string | null;
}

export type Nature = 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE';
export interface Group {
  id: number; name: string; parentId?: number; parentName?: string; nature: Nature; primaryGroup: boolean;
  systemGroup: boolean; primaryName: string;
}

export type LedgerKind = 'GENERAL' | 'PARTY' | 'CASH' | 'BANK' | 'SALES' | 'PURCHASE' | 'OUTPUT_CGST' | 'OUTPUT_SGST'
  | 'OUTPUT_IGST' | 'INPUT_CGST' | 'INPUT_SGST' | 'INPUT_IGST' | 'ROUND_OFF';
export type GstRegType = 'REGULAR' | 'COMPOSITION' | 'UNREGISTERED' | 'CONSUMER';

export interface Ledger {
  id: number; name: string; alias?: string; groupId: number; groupName: string; primaryName: string; nature: Nature;
  kind: LedgerKind; openingBalance: number; gstRegType?: GstRegType; gstin?: string; stateCode?: string; pan?: string;
  phone?: string; email?: string; address?: string; creditDays?: number; creditLimit?: number; active: boolean;
  systemLedger: boolean;
}

export interface Unit { id: number; symbol: string; name: string; decimals: number; }

export interface Item {
  id: number; name: string; sku?: string; hsnSac?: string; unitId: number; unit: string; unitDecimals: number;
  gstRate: number; salePrice: number; purchasePrice: number; openingQty: number; openingRate: number;
  reorderLevel?: number; service: boolean; active: boolean; inStock?: number;
}

export type VoucherClass = 'SALES' | 'PURCHASE' | 'RECEIPT' | 'PAYMENT' | 'JOURNAL' | 'CONTRA' | 'CREDIT_NOTE' | 'DEBIT_NOTE' | 'QUOTATION';
export type DrCr = 'DR' | 'CR';

/** How each voucher type is shown: plain words first, the accounting name beside them. */
export const VOUCHER_LOOK: Record<VoucherClass, { title: string; formal: string; menu: string; trade: boolean; icon: string }> = {
  SALES: { title: 'Sales invoice', formal: 'Sales', menu: 'VCH_SALES', trade: true, icon: 'pi-shopping-cart' },
  PURCHASE: { title: 'Purchase bill', formal: 'Purchase', menu: 'VCH_PURCHASE', trade: true, icon: 'pi-shopping-bag' },
  RECEIPT: { title: 'Money received', formal: 'Receipt', menu: 'VCH_RECEIPT', trade: false, icon: 'pi-download' },
  PAYMENT: { title: 'Money paid', formal: 'Payment', menu: 'VCH_PAYMENT', trade: false, icon: 'pi-upload' },
  JOURNAL: { title: 'Journal', formal: 'Journal', menu: 'VCH_JOURNAL', trade: false, icon: 'pi-sync' },
  CONTRA: { title: 'Cash & bank transfer', formal: 'Contra', menu: 'VCH_CONTRA', trade: false, icon: 'pi-arrow-right-arrow-left' },
  CREDIT_NOTE: { title: 'Sales return', formal: 'Credit Note', menu: 'VCH_CREDIT_NOTE', trade: true, icon: 'pi-replay' },
  DEBIT_NOTE: { title: 'Purchase return', formal: 'Debit Note', menu: 'VCH_DEBIT_NOTE', trade: true, icon: 'pi-reply' },
  QUOTATION: { title: 'Quotation', formal: 'Quotation (posts nothing)', menu: 'VCH_QUOTATION', trade: true, icon: 'pi-file-edit' },
};

/** How an invoice or quotation is printed: as before, as a bordered table, or with door / window drawings. */
export type PrintStyle = 'CLASSIC' | 'TABLE' | 'DESIGN';

export interface LineRequest {
  itemId?: number | null; ledgerId?: number | null; description?: string | null; qty?: number | null; rate?: number | null;
  discountPct?: number | null; amount?: number | null; drCr?: DrCr | null;
  /** Item lines: a door / window drawing as JSON (drawings/design.ts). */
  design?: string | null;
  /** A quotation line for an item not in the masters (itemId empty): its name, HSN / SAC, unit and GST rate as typed. */
  itemName?: string | null; hsnSac?: string | null; unit?: string | null; gstRate?: number | null;
  /** Quotation lines billed by area: the number of pieces (qty is the area). costing: the internal costing as JSON. */
  pieces?: number | null; costing?: string | null;
}

export interface VoucherRequest {
  voucherClass: VoucherClass; voucherDate: string; partyLedgerId?: number | null; accountLedgerId?: number | null;
  placeOfSupply?: string | null; reference?: string | null; narration?: string | null; lines: LineRequest[]; version?: number | null;
  terms?: string | null;
  /** Text printed before the items (a covering note, scope of work...); paragraphs and line breaks kept. */
  intro?: string | null;
  /** A quotation to someone who is not a customer ledger (partyLedgerId empty): their details as typed. */
  partyName?: string | null; partyAddress?: string | null; partyGstin?: string | null; partyPhone?: string | null;
  /** A discount on the total (quotations and sales invoices): PCT or AMT and its value. Quotations: one GST rate for all lines. */
  billDiscountType?: 'PCT' | 'AMT' | null; billDiscountValue?: number | null; billGstRate?: number | null;
}

export interface LineView {
  lineNo: number; itemId?: number; itemName?: string; hsnSac?: string; unit?: string; ledgerId?: number; ledgerName?: string;
  description?: string; qty?: number; rate?: number; discountPct?: number; amount: number; gstRate: number; cgst: number;
  sgst: number; igst: number; drCr?: DrCr; design?: string | null; pieces?: number | null; costing?: string | null;
}

export interface Voucher {
  id?: number; voucherClass: VoucherClass; voucherNumber: string; voucherDate: string; partyLedgerId?: number; partyName?: string;
  partyGstin?: string; partyAddress?: string; partyPhone?: string; accountLedgerId?: number; placeOfSupply?: string; interState: boolean;
  reference?: string; narration?: string; terms?: string; intro?: string | null; status: 'POSTED' | 'CANCELLED';
  billDiscountType?: 'PCT' | 'AMT' | null; billDiscountValue?: number | null; billDiscount: number; billGstRate?: number | null; taxableTotal: number; cgstTotal: number;
  sgstTotal: number; igstTotal: number; taxTotal: number; roundOff: number; grandTotal: number; amountInWords: string;
  lines: LineView[]; postings: { ledgerId: number; ledgerName: string; debit?: number; credit?: number }[];
  createdBy?: string; createdAt?: string; updatedAt?: string; version?: number;
}

export interface VoucherSummary {
  id: number; voucherClass: VoucherClass; voucherNumber: string; voucherDate: string; partyName?: string; narration?: string;
  grandTotal: number; status: 'POSTED' | 'CANCELLED';
}

export interface AmountLine { ledgerId: number; name: string; amount: number; }
export interface Section { name: string; total: number; lines: AmountLine[]; }

export interface TrialBalance {
  asOf: string; rows: { ledgerId: number | null; ledgerName: string; groupName: string; primaryName: string; nature: Nature; debit?: number; credit?: number }[];
  totalDebit: number; totalCredit: number; difference: number;
}
export interface ProfitLoss {
  from: string; to: string; openingStock: number; closingStock: number; tradingDebit: Section[]; tradingCredit: Section[];
  grossProfit: number; indirectExpenses: Section[]; indirectIncomes: Section[]; netProfit: number; totalIncome: number; totalExpense: number;
}
export interface BalanceSheet {
  asOf: string; liabilities: Section[]; assets: Section[]; profit: number; closingStock: number; totalLiabilities: number;
  totalAssets: number; openingDifference: number;
}
export interface LedgerStatement {
  ledgerId: number; ledgerName: string; groupName: string; from: string; to: string; opening: number;
  rows: { date: string; voucherId: number; voucherClass: VoucherClass; voucherNumber: string; particulars: string; narration?: string; debit?: number; credit?: number; balance: number }[];
  totalDebit: number; totalCredit: number; closing: number;
}
export interface StockSummary {
  from: string; to: string; openingValue: number; closingValue: number;
  rows: { itemId: number; name: string; unit: string; openingQty: number; openingValue: number; inQty: number; inValue: number; outQty: number; closingQty: number; rate: number; closingValue: number; belowReorder: boolean }[];
}
export interface PartyBalance {
  ledgerId: number; name: string; phone?: string; email?: string; gstin?: string; balance: number; creditDays?: number;
  lastEntry?: string; creditLimit?: number; overLimit: boolean;
}
export interface Outstanding { asOf: string; receivables: PartyBalance[]; totalReceivable: number; payables: PartyBalance[]; totalPayable: number; }
export interface GstHead { taxable: number; cgst: number; sgst: number; igst: number; total: number; }
export interface GstSummary {
  from: string; to: string; outward: GstHead; inward: GstHead; payable: GstHead;
  hsn: { hsnSac: string; description: string; unit?: string; gstRate: number; qty: number; taxable: number; cgst: number; sgst: number; igst: number }[];
}
export interface Dashboard {
  fyFrom: string; today: string; salesThisYear: number; purchasesThisYear: number; salesThisMonth: number; receivables: number;
  payables: number; cashInHand: number; bankBalance: number; stockValue: number; gstPayableThisMonth: number;
  netProfitThisYear: number; trend: { month: string; sales: number; purchases: number }[];
  topItems: { itemId: number; name: string; qty: number; value: number }[]; recent: VoucherSummary[]; lowStockItems: number;
}
export interface AuditEntry { id: number; userId: string; entity: string; entityId?: number; action: string; detail?: string; at: string; }
export interface MenuDef { code: string; name: string; description: string; checkpoint: number; parent?: string; path?: string; icon: string; shortcut?: string; }

/** GST state codes, for place of supply and company / party state. */
export const STATES: { code: string; name: string }[] = [
  ['01', 'Jammu & Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
  ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
  ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
  ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
  ['24', 'Gujarat'], ['26', 'Dadra & Nagar Haveli and Daman & Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman & Nicobar Islands'],
  ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'],
].map(([code, name]) => ({ code, name: `${code} · ${name}` }));
