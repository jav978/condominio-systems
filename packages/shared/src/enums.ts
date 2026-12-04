export const CondominiumType = {
  RESIDENTIAL: 'RESIDENTIAL',
  OFFICE: 'OFFICE',
  COMMERCIAL: 'COMMERCIAL',
  MIXED: 'MIXED',
} as const;
export type CondominiumType = (typeof CondominiumType)[keyof typeof CondominiumType];

export const MembershipRole = {
  ADMIN: 'ADMIN',
  BOARD: 'BOARD',
  STAFF: 'STAFF',
  OWNER: 'OWNER',
  RESIDENT: 'RESIDENT',
} as const;
export type MembershipRole = (typeof MembershipRole)[keyof typeof MembershipRole];

export const UnitType = {
  APARTMENT: 'APARTMENT',
  OFFICE: 'OFFICE',
  COMMERCIAL_UNIT: 'COMMERCIAL_UNIT',
  PARKING: 'PARKING',
  STORAGE: 'STORAGE',
  OTHER: 'OTHER',
} as const;
export type UnitType = (typeof UnitType)[keyof typeof UnitType];

export const PersonKind = {
  NATURAL: 'NATURAL',
  LEGAL: 'LEGAL',
} as const;
export type PersonKind = (typeof PersonKind)[keyof typeof PersonKind];

export const UnitMembershipRole = {
  OWNER: 'OWNER',
  CO_OWNER: 'CO_OWNER',
  TENANT: 'TENANT',
  AUTHORIZED: 'AUTHORIZED',
} as const;
export type UnitMembershipRole = (typeof UnitMembershipRole)[keyof typeof UnitMembershipRole];

export const InboundDocumentStatus = {
  PENDING_PARSE: 'PENDING_PARSE',
  PARSED: 'PARSED',
  PENDING_REVIEW: 'PENDING_REVIEW',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  FAILED: 'FAILED',
  QUARANTINED: 'QUARANTINED',
} as const;
export type InboundDocumentStatus = (typeof InboundDocumentStatus)[keyof typeof InboundDocumentStatus];

export const ExpenseStatus = {
  DRAFT: 'DRAFT',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  APPROVED: 'APPROVED',
  BILLED: 'BILLED',
  VOID: 'VOID',
} as const;
export type ExpenseStatus = (typeof ExpenseStatus)[keyof typeof ExpenseStatus];

export const DistributionMethod = {
  ALIQUOT: 'ALIQUOT',
  EQUAL: 'EQUAL',
  FIXED: 'FIXED',
  NONE: 'NONE',
} as const;
export type DistributionMethod = (typeof DistributionMethod)[keyof typeof DistributionMethod];

export const BillingPeriodStatus = {
  OPEN: 'OPEN',
  PREVIEWED: 'PREVIEWED',
  ISSUED: 'ISSUED',
  CLOSED: 'CLOSED',
} as const;
export type BillingPeriodStatus = (typeof BillingPeriodStatus)[keyof typeof BillingPeriodStatus];

export const ChargeStatus = {
  PENDING: 'PENDING',
  PARTIAL: 'PARTIAL',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
  VOID: 'VOID',
} as const;
export type ChargeStatus = (typeof ChargeStatus)[keyof typeof ChargeStatus];

export const PaymentMethod = {
  TRANSFER: 'TRANSFER',
  DEPOSIT: 'DEPOSIT',
  CASH: 'CASH',
  CARD: 'CARD',
  MOBILE_PAYMENT: 'MOBILE_PAYMENT',
  CHECK: 'CHECK',
  OTHER: 'OTHER',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  REPORTED: 'REPORTED',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
  VOID: 'VOID',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const ReportType = {
  ACCOUNT_STATEMENT: 'ACCOUNT_STATEMENT',
  EXPENSE_LIST: 'EXPENSE_LIST',
  DELINQUENCY: 'DELINQUENCY',
  COLLECTION: 'COLLECTION',
  PERIOD_CLOSE: 'PERIOD_CLOSE',
} as const;
export type ReportType = (typeof ReportType)[keyof typeof ReportType];

export const ReportFormat = {
  PDF: 'PDF',
  XLSX: 'XLSX',
} as const;
export type ReportFormat = (typeof ReportFormat)[keyof typeof ReportFormat];

export const AgingBucket = {
  CURRENT: 'CURRENT',
  DAYS_1_30: '1_30',
  DAYS_31_60: '31_60',
  DAYS_61_90: '61_90',
  DAYS_90_PLUS: '90_PLUS',
} as const;
export type AgingBucket = (typeof AgingBucket)[keyof typeof AgingBucket];

export const DelinquencyEventType = {
  ENTERED_DELINQUENCY: 'ENTERED_DELINQUENCY',
  REMINDER_SENT: 'REMINDER_SENT',
  PAYMENT_PROMISE: 'PAYMENT_PROMISE',
  PARTIAL_PAYMENT: 'PARTIAL_PAYMENT',
  REGULARIZED: 'REGULARIZED',
  NOTE: 'NOTE',
} as const;
export type DelinquencyEventType = (typeof DelinquencyEventType)[keyof typeof DelinquencyEventType];

export const EmailTemplateType = {
  RECEIPT: 'RECEIPT',
  ACCOUNT_STATEMENT: 'ACCOUNT_STATEMENT',
  DELINQUENCY_NOTICE: 'DELINQUENCY_NOTICE',
  OWNER_INVITE: 'OWNER_INVITE',
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;
export type EmailTemplateType = (typeof EmailTemplateType)[keyof typeof EmailTemplateType];

export const EmailDispatchStatus = {
  QUEUED: 'QUEUED',
  SENT: 'SENT',
  FAILED: 'FAILED',
} as const;
export type EmailDispatchStatus = (typeof EmailDispatchStatus)[keyof typeof EmailDispatchStatus];
