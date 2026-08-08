export interface Invoice {
  invoiceId: string;
  supplierName: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
  amount: number;
  matchStatus: 'Matched' | 'Discrepancy' | 'Pending';
  paymentStatus: 'Unpaid' | 'Scheduled' | 'Paid' | 'Approved' | 'On Hold';
  notes: string;
  pastIssues: string; // "Past Issues" column in sheet, e.g., "Frequent Late Deliveries", "Prior Discrepancy", or "None"
  poReference?: string;
  paymentApproved?: 'Yes' | 'No' | string;
}

export interface RiskAnalysis {
  isFlagged: boolean;
  reasons: string[];
  explanation: string;
}

export interface InvoiceGroup {
  id: 'overdue' | 'due3' | 'due7' | 'onTrack';
  title: string;
  invoices: {
    invoice: Invoice;
    risk: RiskAnalysis;
  }[];
}

export interface ReminderLog {
  timestamp: string;
  dateStr: string;
  invoiceNumber: string;
  supplierName: string;
  recipient: string;
  daysUntilDue: number;
  statusCategory: '14-day' | '7-day' | '3-day' | 'overdue' | 'Red' | 'Amber' | string;
  reason: string;
  milestone?: '14-day' | '7-day' | '3-day' | 'overdue' | string;
}
