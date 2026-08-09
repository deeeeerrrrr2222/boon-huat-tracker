import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertTriangle, HelpCircle, CheckCircle, PauseCircle, Play, FileText, Lock, MessageSquare, ClipboardCheck, Mail, Send, X, Check, RefreshCw, Trash2, Clock, Save } from 'lucide-react';
import { Invoice, ReminderLog } from '../types';
import { analyzeInvoiceRisk } from '../utils/risk';
import { sendGmail } from '../gmail';
import { getAccessToken } from '../firebase';
import { getInvoiceReminderStatus } from '../utils/reminders';

interface InvoiceDetailViewProps {
  invoice: Invoice | null;
  allInvoices: Invoice[];
  onUpdateStatus: (invoiceId: string, newStatus: 'Paid' | 'Approved' | 'On Hold' | 'Unpaid', notes: string) => Promise<void>;
  isUpdating: boolean;
  onDeleteInvoice?: (invoiceId: string) => void;
  reminderLogs?: ReminderLog[];
}

export default function InvoiceDetailView({
  invoice,
  allInvoices,
  onUpdateStatus,
  isUpdating,
  onDeleteInvoice,
  reminderLogs = []
}: InvoiceDetailViewProps) {
  const [comment, setComment] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  // Hold Modal state
  const [showHoldModal, setShowHoldModal] = useState(false);
  const [holdReason, setHoldReason] = useState('');

  // Payment Approval Modal state
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [ackRiskWarning, setAckRiskWarning] = useState(false);

  // Email modal state
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [vendorEmail, setVendorEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  // Initialize comment and prefill email with existing notes
  useEffect(() => {
    if (invoice) {
      let cleanNotes = (invoice.notes || '').trim();
      if (
        /\[.*by Madam Lim\]/i.test(cleanNotes) ||
        /imported|ledger|excel|system|auto/i.test(cleanNotes) ||
        cleanNotes.toLowerCase() === 'in review' ||
        cleanNotes.toLowerCase() === 'none'
      ) {
        cleanNotes = '';
      }
      setComment(cleanNotes);
      setEmailSubject(`Payment Update: Invoice #${invoice.invoiceId} (${invoice.supplierName})`);
      setEmailBody(
        `Dear ${invoice.supplierName},\n\n` +
        `This is regarding Invoice #${invoice.invoiceId} (PO Ref: ${invoice.poReference || 'N/A'}) for $${invoice.amount.toFixed(2)} due on ${invoice.dueDate}.\n\n` +
        `Current Status: ${invoice.paymentStatus}\n\n` +
        `If you have any questions regarding this payment advice, please reply directly to this email.\n\n` +
        `Best regards,\nAccounts Payable Team`
      );
    }
  }, [invoice]);

  if (!invoice) {
    return (
      <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center flex flex-col items-center justify-center h-full min-h-[400px]">
        <FileText className="h-10 w-10 text-slate-400 mb-3" />
        <p className="text-slate-600 font-medium">No Invoice Selected</p>
        <p className="text-slate-400 text-xs mt-1 max-w-[220px]">
          Click on any invoice in the table to start the smart audit and AP review.
        </p>
      </div>
    );
  }

  const risk = analyzeInvoiceRisk(invoice, allInvoices);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(value);
  };

  const handleConfirmHold = async () => {
    if (!holdReason.trim()) return;
    setShowHoldModal(false);
    setHoldReason('');
    await onUpdateStatus(invoice.invoiceId, 'On Hold', comment);
  };

  const handleRemoveHold = async () => {
    const confirmed = window.confirm(`Remove hold on Invoice #${invoice.invoiceId} (${invoice.supplierName}) and restore to active processing?`);
    if (!confirmed) return;

    await onUpdateStatus(invoice.invoiceId, 'Unpaid', comment);
  };

  const handleConfirmApproval = async () => {
    setShowApproveModal(false);
    setAckRiskWarning(false);
    await onUpdateStatus(invoice.invoiceId, 'Paid', comment);
  };

  const handleSendVendorEmail = async () => {
    setEmailError(null);
    setEmailSuccess(null);

    if (!vendorEmail.trim()) {
      setEmailError('Please enter recipient email address.');
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setEmailError('Gmail access token not found. Please sign in again.');
      return;
    }

    setIsSending(true);
    try {
      await sendGmail(token, {
        to: vendorEmail.trim(),
        subject: emailSubject,
        body: emailBody
      });
      setEmailSuccess(`Email successfully sent to ${vendorEmail}!`);
      setTimeout(() => {
        setShowEmailModal(false);
        setEmailSuccess(null);
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setEmailError(err.message || 'Failed to send email via Gmail.');
    } finally {
      setIsSending(false);
    }
  };

  const isFlaggedOrHold = risk.isFlagged || invoice.paymentStatus === 'On Hold';

  return (
    <div className="bg-white border border-slate-200/80 shadow-xs rounded-2xl overflow-hidden h-full flex flex-col font-sans relative">
      {/* Mark on Hold Reason Modal */}
      {showHoldModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-30 flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                  <PauseCircle className="h-4 w-4" />
                </div>
                <h4 className="text-sm font-bold text-slate-900 font-display">Mark Invoice On Hold</h4>
              </div>
              <button
                onClick={() => setShowHoldModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <p className="text-xs text-slate-600 mb-2">
                Placing <strong className="text-slate-900">Invoice #{invoice.invoiceId}</strong> on hold will pause automated email reminders and prevent accidental payment approval.
              </p>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Reason for Hold (Plain-text)
              </label>
              <textarea
                rows={3}
                placeholder="e.g., Price mismatch with purchase order, supplier requested revised invoice..."
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-amber-500 outline-none font-sans"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowHoldModal(false)}
                className="px-3.5 py-1.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmHold}
                disabled={!holdReason.trim() || isUpdating}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isUpdating ? <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                Confirm Hold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approve Payment Confirmation Modal */}
      {showApproveModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-30 flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                  <CheckCircle className="h-4 w-4" />
                </div>
                <h4 className="text-sm font-bold text-slate-900 font-display">Confirm Payment Approval</h4>
              </div>
              <button
                onClick={() => setShowApproveModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Invoice ID:</span>
                <span className="font-mono font-bold text-slate-900">{invoice.invoiceId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Supplier:</span>
                <span className="font-semibold text-slate-900">{invoice.supplierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Amount:</span>
                <span className="font-mono font-bold text-blue-600">{formatCurrency(invoice.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Due Date:</span>
                <span className="font-mono font-semibold text-slate-800">{invoice.dueDate}</span>
              </div>
            </div>

            {/* Clear Warning & Acknowledgement if Flagged or On Hold */}
            {isFlaggedOrHold ? (
              <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-start text-amber-950 font-bold text-xs">
                  <AlertTriangle className="h-4 w-4 text-amber-600 mr-2 flex-shrink-0 mt-0.5" />
                  <span>Unresolved Audit Flag / Hold Active</span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed font-medium">
                  {invoice.paymentStatus === 'On Hold' ? '• This invoice is currently placed ON HOLD. ' : ''}
                  {risk.isFlagged ? `• Active risk triggers: ${risk.reasons.join(', ')}.` : ''}
                </p>
                <p className="text-[11px] text-amber-800 italic leading-snug">
                  If you have already verified or resolved this issue (e.g. by phone or email with supplier), check below to authorize payment.
                </p>
                <label className="flex items-start space-x-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ackRiskWarning}
                    onChange={(e) => setAckRiskWarning(e.target.checked)}
                    className="mt-0.5 h-4 w-4 text-emerald-600 rounded border-amber-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-amber-950">
                    I have verified this invoice and acknowledge the warning flags.
                  </span>
                </label>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Approving this payment will mark the row as <strong className="text-slate-900">"Paid"</strong> in the tracker and stop automated reminder emails.
              </p>
            )}

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowApproveModal(false)}
                className="px-3.5 py-1.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmApproval}
                disabled={(isFlaggedOrHold && !ackRiskWarning) || isUpdating}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isUpdating ? <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                Confirm & Mark Paid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gmail Email Vendor Modal */}
      {showEmailModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-20 flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 bg-red-50 text-red-600 rounded-lg">
                  <Mail className="h-4 w-4" />
                </div>
                <h4 className="text-xs font-bold text-slate-900 font-display">Email Supplier via Gmail</h4>
              </div>
              <button
                onClick={() => setShowEmailModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {emailSuccess && (
              <div className="mb-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center">
                <Check className="h-4 w-4 mr-1.5 text-emerald-600" />
                {emailSuccess}
              </div>
            )}

            {emailError && (
              <div className="mb-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium">
                {emailError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">To (Supplier / Vendor Email)</label>
                <input
                  type="email"
                  placeholder="e.g. accounts@apexabrasives.sg"
                  value={vendorEmail}
                  onChange={(e) => setVendorEmail(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">Message Body</label>
                <textarea
                  rows={5}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none font-sans leading-relaxed"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  onClick={() => setShowEmailModal(false)}
                  className="px-3.5 py-1.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendVendorEmail}
                  disabled={isSending}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSending ? (
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Send Email
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Panel Header */}
      <div className="p-6 border-b border-slate-100 bg-slate-50/40">
        <div className="flex justify-between items-start">
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Invoice Review & Audit</div>
            <h3 id="detail-invoice-title" className="text-xl font-bold tracking-tight mt-1 font-display text-slate-900">{invoice.invoiceId}</h3>
          </div>
          <div className="flex items-center space-x-3">
            <div className="text-right">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Amount Due</div>
              <div className="text-xl font-bold font-display text-blue-600 mt-0.5">{formatCurrency(invoice.amount)}</div>
            </div>
            {onDeleteInvoice && (
              isConfirmingDelete ? (
                <div className="flex items-center space-x-1.5 bg-rose-50 px-2.5 py-1 rounded-xl border border-rose-200">
                  <span className="text-xs font-bold text-rose-700">Delete?</span>
                  <button
                    type="button"
                    id={`detail-confirm-delete-${invoice.invoiceId}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      console.log(`Delete clicked for invoice ${invoice.invoiceId}`);
                      setIsConfirmingDelete(false);
                      onDeleteInvoice(invoice.invoiceId);
                    }}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer shadow-sm transition-colors"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsConfirmingDelete(false);
                    }}
                    className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  id={`detail-delete-invoice-${invoice.invoiceId}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    console.log(`Delete clicked for invoice ${invoice.invoiceId}`);
                    setIsConfirmingDelete(true);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  title="Delete Invoice"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              )
            )}
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-xs text-slate-500 uppercase tracking-wider font-bold">{invoice.supplierName}</span>
          <span className={`text-xs font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
            invoice.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-900' :
            invoice.paymentStatus === 'On Hold' ? 'bg-amber-100 text-amber-950' :
            invoice.paymentStatus === 'Approved' ? 'bg-blue-100 text-blue-900' : 'bg-slate-100 text-slate-700'
          }`}>
            {invoice.paymentStatus}
          </span>
        </div>
      </div>

      {/* Panel Content (Scrollable) */}
      <div className="p-6 space-y-6 flex-1 overflow-y-auto">
        {/* Risk Audit Assessment */}
        <div className="space-y-3">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center">
            <ClipboardCheck className="h-4 w-4 mr-1.5 text-slate-400" />
            System Risk Assessment
          </h4>
          
          {risk.isFlagged ? (
            <div className="rounded-xl bg-rose-50/55 border border-rose-100 p-4 space-y-3">
              <div className="flex items-start">
                <AlertTriangle className="h-5 w-5 text-rose-600 flex-shrink-0 mr-2.5 mt-0.5" />
                <div>
                  <h5 className="text-xs font-bold text-rose-950 uppercase tracking-wider">Flagged Risk Triggers</h5>
                  <p id="risk-explanation-text" className="text-xs text-rose-850 mt-1 leading-relaxed font-medium">
                    {risk.explanation}
                  </p>
                </div>
              </div>

              {/* Specific Trigger breakdown for Mr. Boon to easily see "why" */}
              <div className="border-t border-rose-100/70 pt-3 space-y-2">
                <div className="text-[9px] font-bold text-rose-800 uppercase tracking-wider">Audit Investigation Path:</div>
                <ul className="space-y-1.5 pl-1">
                  {risk.reasons.map((reason, idx) => {
                    let desc = '';
                    if (reason.includes('Overdue')) {
                      desc = 'Due date has passed. Outstanding to supplier.';
                    } else if (reason.includes('Due Soon')) {
                      desc = 'Payment is due within 3 days. Risk of late delivery penalty or cashflow strain.';
                    } else if (reason.includes('3-Way Match')) {
                      desc = 'Quantity or pricing mismatch. Do not pay before supplier crosscheck.';
                    } else if (reason.includes('Duplicate')) {
                      desc = 'Potential duplicate billing. Identical invoice amount from this supplier within the last fortnight.';
                    } else if (reason.includes('Supplier History')) {
                      desc = 'Known history of billing errors or discrepancies with this vendor.';
                    }
                    return (
                      <li key={idx} className="text-xs text-rose-900 leading-relaxed flex items-start">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400 mr-2 mt-1.5 flex-shrink-0" />
                        <span>
                          <strong className="font-semibold text-rose-950">{reason}:</strong> {desc}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-4 flex items-start">
              <CheckCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mr-2.5 mt-0.5" />
              <div>
                <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">All Checks Cleared</h5>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  No overlapping amounts, no pending discrepancies, and due date is on track. Safe for regular batch scheduling.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Invoice Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-b border-slate-100 py-4">
          <div>
            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Invoiced Date</div>
            <div className="text-xs font-semibold text-slate-800 mt-1 font-mono">{invoice.invoiceDate}</div>
          </div>
          <div>
            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Due Date</div>
            <div className="text-xs font-bold text-slate-900 mt-1 font-mono">{invoice.dueDate}</div>
          </div>
          <div>
            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">PO Reference</div>
            <div className="text-xs font-semibold text-slate-800 mt-1 font-mono">{invoice.poReference || 'N/A'}</div>
          </div>
          <div>
            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Payment Approved</div>
            <div className={`text-xs font-bold mt-1 uppercase ${invoice.paymentApproved === 'Yes' ? 'text-emerald-600' : 'text-amber-600'}`}>
              {invoice.paymentApproved || 'No'}
            </div>
          </div>
        </div>

        {/* Supplier Profile / Past Issues Section */}
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Supplier Profile Warning Log</h4>
          <div className="bg-slate-50 border border-slate-200/50 rounded-xl p-3">
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Documented Issues Column in Sheet:</div>
            <div className="text-xs font-semibold text-slate-800 mt-1.5">
              {invoice.pastIssues && invoice.pastIssues.toLowerCase() !== 'none' ? (
                <span className="text-rose-700 flex items-center font-medium">
                  <AlertTriangle className="h-3.5 w-3.5 mr-1.5 text-rose-600" />
                  "{invoice.pastIssues}"
                </span>
              ) : (
                <span className="text-slate-500">✓ No documented past payment issues for this supplier.</span>
              )}
            </div>
          </div>
        </div>

        {/* Automated Email Reminder Status & History */}
        <div className="space-y-2">
          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
            <span className="flex items-center">
              <Mail className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
              Automated Email Reminder History
            </span>
            <span className="text-[10px] font-bold text-blue-600">
              {getInvoiceReminderStatus(invoice, reminderLogs).text}
            </span>
          </h4>
          <div className="bg-slate-50 border border-slate-200/50 rounded-xl p-3 space-y-2">
            {(() => {
              const invLogs = reminderLogs.filter(
                (l) => l.invoiceNumber.trim().toUpperCase() === invoice.invoiceId.trim().toUpperCase()
              );
              if (invLogs.length === 0) {
                return (
                  <p className="text-xs text-slate-500 italic">
                    {invoice.paymentStatus === 'On Hold' ? 'Invoices on hold stop receiving reminder emails.' :
                     invoice.paymentStatus === 'Paid' ? 'Paid invoices stop receiving reminder emails.' :
                     'No automated reminder emails sent yet for this invoice.'}
                  </p>
                );
              }
              return (
                <div className="space-y-2">
                  {invLogs.map((log, i) => (
                    <div key={i} className="text-xs bg-white p-2.5 rounded-lg border border-slate-200/70 flex justify-between items-start">
                      <div>
                        <div className="font-bold text-slate-800 flex items-center">
                          <Check className="h-3.5 w-3.5 text-emerald-600 mr-1" />
                          {log.reason || `${log.statusCategory} reminder sent`}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Sent to: {log.recipient}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">{log.timestamp}</span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Human Verification Form */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center">
              <MessageSquare className="h-4 w-4 mr-1.5 text-slate-400" />
              Executive Comments & Audit Log (Madam Lim's Notes)
            </h4>
            <button
              type="button"
              id="save-executive-notes-btn"
              onClick={async () => {
                const safeStatus = (['Paid', 'Approved', 'On Hold', 'Unpaid'].includes(invoice.paymentStatus) ? invoice.paymentStatus : 'Unpaid') as 'Paid' | 'Approved' | 'On Hold' | 'Unpaid';
                await onUpdateStatus(invoice.invoiceId, safeStatus, comment);
              }}
              disabled={isUpdating}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-bold rounded-lg transition-colors cursor-pointer flex items-center space-x-1"
              title="Save Madam Lim's notes for this invoice"
            >
              <Save className="h-3 w-3" />
              <span>Save Notes</span>
            </button>
          </div>
          <textarea
            id="executive-notes-textarea"
            rows={4}
            placeholder="Type discrepancy investigation details, correspondence reference, or hold reasons..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full text-xs p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-none placeholder-slate-400 bg-white transition-shadow font-mono"
          />
        </div>
      </div>

      {/* Action Buttons Footer */}
      <div className="p-5 border-t border-slate-100 bg-slate-50/50 space-y-3.5">
        <div className="flex gap-2">
          {/* Email Supplier Button */}
          <button
            onClick={() => setShowEmailModal(true)}
            className="px-3 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center cursor-pointer"
            title="Send payment advice or inquiry email to supplier"
          >
            <Mail className="h-4 w-4 mr-1.5 text-red-600" />
            <span>Email Supplier</span>
          </button>

          {/* Put on Hold or Take off Hold Button */}
          {invoice.paymentStatus === 'On Hold' ? (
            <button
              id="remove-hold-btn"
              onClick={handleRemoveHold}
              disabled={isUpdating}
              className="flex-1 flex justify-center items-center px-3 py-2.5 bg-amber-500 hover:bg-amber-600 text-white border border-amber-600 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              title="Take invoice off hold and resume processing"
            >
              <Play className="h-3.5 w-3.5 mr-1.5 fill-white" />
              Remove Hold
            </button>
          ) : (
            <button
              id="hold-payment-btn"
              onClick={() => {
                setHoldReason('');
                setShowHoldModal(true);
              }}
              disabled={isUpdating}
              className="flex-1 flex justify-center items-center px-3 py-2.5 bg-white text-amber-800 border border-amber-300 hover:bg-amber-50 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
              title="Put invoice on hold with plain-text reason"
            >
              <PauseCircle className="h-4 w-4 mr-1.5 text-amber-600" />
              Mark on Hold
            </button>
          )}

          {/* Approve Payment Button */}
          <button
            id="approve-payment-btn"
            onClick={() => {
              setAckRiskWarning(false);
              setShowApproveModal(true);
            }}
            disabled={isUpdating}
            className={`flex-1 flex justify-center items-center px-3 py-2.5 rounded-xl text-xs font-bold shadow-xs transition-all text-white cursor-pointer ${
              invoice.paymentStatus === 'Paid' || invoice.paymentStatus === 'Approved'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800'
            }`}
          >
            <CheckCircle className="h-4 w-4 mr-1.5" />
            {invoice.paymentStatus === 'Paid' ? 'Paid (Approve Again)' : 'Approve Payment'}
          </button>
        </div>

        {/* Security Warning Label */}
        <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3 text-[10px] text-slate-500 flex items-start">
          <Lock className="h-4 w-4 mr-2 text-slate-400 flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed">
            <strong className="text-slate-700 font-semibold">Human Gatekeeper Mandate:</strong> Approving marks the row as "Paid" in Google Sheets and logs timestamp & Madam Lim's approval. No automatic wire transfer occurs without manual bank dispatch.
          </span>
        </div>
      </div>
    </div>
  );
}
