import React, { useState } from 'react';
import { X, Sparkles, FileText, Copy, Check, RefreshCw, Mail, Send } from 'lucide-react';
import { getDaysDiff, TODAY_REFERENCE_DATE } from '../utils/risk';
import { Invoice } from '../types';
import { sendGmail } from '../gmail';
import { getAccessToken } from '../firebase';

interface WeeklySummaryModalProps {
  invoices: Invoice[];
  onClose: () => void;
}

export default function WeeklySummaryModal({ invoices, onClose }: WeeklySummaryModalProps) {
  const [activeTab, setActiveTab] = useState<'standard' | 'ai'>('standard');
  const [aiSummary, setAiSummary] = useState<string>('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aiError, setAiError] = useState<string>('');

  // Gmail sending states
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('Weekly AP Digest & Supplier Audit Summary');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  const unpaid = invoices.filter((i) => i.paymentStatus !== 'Paid');
  const overdue = unpaid.filter((i) => {
    const days = getDaysDiff(i.dueDate, TODAY_REFERENCE_DATE);
    return days < 0;
  });
  
  const due3 = unpaid.filter((i) => {
    const days = getDaysDiff(i.dueDate, TODAY_REFERENCE_DATE);
    return days >= 0 && days <= 3;
  });

  const discrepancies = unpaid.filter((i) => i.matchStatus === 'Discrepancy');
  const pendingMatch = unpaid.filter((i) => i.matchStatus === 'Pending');

  // Generate standard plain-language report
  const generateStandardSummary = () => {
    let report = `### Accounts Payable Summary for Mr. Boon\n\n`;
    report += `**Reference Date:** August 8, 2026\n\n`;
    report += `Hello Mr. Boon, here is the status of our supplier payments this week. We have checked all invoices in our system to ensure we don't double-pay or make late payment mistakes.\n\n`;
    
    report += `#### 🔴 IMMEDIATE ATTENTION REQUIRED (Overdue Bills)\n`;
    if (overdue.length === 0) {
      report += `* **Zero overdue bills!** All suppliers are currently paid up to date.\n\n`;
    } else {
      report += `We have **${overdue.length} overdue invoice(s)** totaling **$${overdue.reduce((sum, i) => sum + i.amount, 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**:\n`;
      overdue.forEach((i) => {
        const days = Math.abs(getDaysDiff(i.dueDate, TODAY_REFERENCE_DATE));
        report += `  - **${i.supplierName}** (Inv #${i.invoiceId}): **$${i.amount.toLocaleString('en-SG')}**, due on ${i.dueDate} (${days} days overdue). _Madam Lim's notes: ${i.notes || 'No issues reported.'}_\n`;
      });
      report += `*Action: Please confirm approval for these so we can process them today and avoid credit term holds.*\n\n`;
    }

    report += `#### 🟡 UPCOMING PAYMENTS (Due in 3 Days)\n`;
    if (due3.length === 0) {
      report += `* No invoices are due in the next 3 days.\n\n`;
    } else {
      report += `We have **${due3.length} invoice(s)** due within 3 days, totaling **$${due3.reduce((sum, i) => sum + i.amount, 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**:\n`;
      due3.forEach((i) => {
        report += `  - **${i.supplierName}** (Inv #${i.invoiceId}): **$${i.amount.toLocaleString('en-SG')}**, due on ${i.dueDate}. _Notes: ${i.notes || 'No issues.'}_\n`;
      });
      report += `_We are preparing the checks, pending your final signature._\n\n`;
    }

    report += `#### 🔍 AUDITS & DISCREPANCIES (Invoices on Hold)\n`;
    if (discrepancies.length === 0 && pendingMatch.length === 0) {
      report += `* **All matching checks have cleared!** No supplier invoices are currently disputed or holding.\n\n`;
    } else {
      if (discrepancies.length > 0) {
        report += `* **${discrepancies.length} Invoice(s) with 3-Way Match discrepancies**:\n`;
        discrepancies.forEach((i) => {
          report += `  - **${i.supplierName}** (Inv #${i.invoiceId}): **$${i.amount.toLocaleString('en-SG')}**. Billed amount does not match receiving slips. _Detail: ${i.notes}_\n`;
        });
      }
      if (pendingMatch.length > 0) {
        report += `* **${pendingMatch.length} Invoice(s) pending receiving slips**:\n`;
        pendingMatch.forEach((i) => {
          report += `  - **${i.supplierName}** (Inv #${i.invoiceId}): **$${i.amount.toLocaleString('en-SG')}**, waiting on warehouse goods received notes.\n`;
        });
      }
      report += `_We have placed these on hold. We will not pay them until the suppliers correct the invoice or warehouse confirms delivery._\n\n`;
    }

    report += `#### 🟢 ON TRACK (Due Later)\n`;
    const later = unpaid.filter((i) => {
      const days = getDaysDiff(i.dueDate, TODAY_REFERENCE_DATE);
      return days > 3;
    });
    report += `We have **${later.length} additional invoice(s)** due later in the month. These are fully on track, totaling **$${later.reduce((sum, i) => sum + i.amount, 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}**. No immediate action is needed on these.\n\n`;
    report += `*Summary compiled by Madam Lim. Everything is paused awaiting your final approval signature.*`;
    
    return report;
  };

  const handleGenerateAiSummary = async () => {
    setIsGeneratingAi(true);
    setAiError('');
    try {
      const response = await fetch('/api/ai-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoices }),
      });
      
      if (!response.ok) {
        throw new Error('Could not contact the AP summary generator server.');
      }
      
      const data = await response.json();
      setAiSummary(data.summary);
    } catch (err: any) {
      console.error(err);
      setAiError(err.message || 'Failed to generate AI summary.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const currentSummaryText = activeTab === 'standard' ? generateStandardSummary() : aiSummary;

  const handleCopy = () => {
    navigator.clipboard.writeText(currentSummaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendGmail = async () => {
    setEmailError(null);
    setEmailSuccess(null);
    
    if (!recipientEmail.trim()) {
      setEmailError('Please enter a recipient email address.');
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setEmailError('Gmail access token not found. Please sign in again.');
      return;
    }

    setIsSendingEmail(true);
    try {
      await sendGmail(token, {
        to: recipientEmail.trim(),
        subject: emailSubject,
        body: currentSummaryText
      });
      setEmailSuccess(`Email successfully sent to ${recipientEmail}!`);
      setTimeout(() => {
        setShowEmailModal(false);
        setEmailSuccess(null);
      }, 2000);
    } catch (err: any) {
      console.error(err);
      setEmailError(err.message || 'Failed to send email via Gmail.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 flex justify-center items-center p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-200 relative">
        {/* Gmail Send Overlay Modal */}
        {showEmailModal && (
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-10 flex justify-center items-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center space-x-2">
                  <div className="p-2 bg-red-50 text-red-600 rounded-xl">
                    <Mail className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 font-display">Send Digest via Gmail</h4>
                </div>
                <button
                  onClick={() => setShowEmailModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {emailSuccess && (
                <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center">
                  <Check className="h-4 w-4 mr-2 text-emerald-600" />
                  {emailSuccess}
                </div>
              )}

              {emailError && (
                <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium">
                  {emailError}
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">To (Recipient Email)</label>
                  <input
                    type="email"
                    placeholder="e.g. boon@company.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Subject</label>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-600 outline-none"
                  />
                </div>

                <div className="pt-2 flex justify-end space-x-2">
                  <button
                    onClick={() => setShowEmailModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSendGmail}
                    disabled={isSendingEmail}
                    className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold flex items-center shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSendingEmail ? (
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
        {/* Header */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 bg-slate-900 rounded-xl flex items-center justify-center text-white border border-slate-800">
              <FileText className="h-4.5 w-4.5 text-blue-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 font-display">Weekly AP Digest for Mr. Boon</h3>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">Summary of outstanding outlays and supplier audits</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-100 bg-white">
          <button
            onClick={() => setActiveTab('standard')}
            className={`flex-1 py-3 text-center text-xs font-semibold tracking-wide border-b-2 transition-colors flex items-center justify-center space-x-2 cursor-pointer ${
              activeTab === 'standard'
                ? 'border-blue-600 text-blue-600 bg-blue-50/5'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Structured Review Report</span>
          </button>
          
          <button
            onClick={() => {
              setActiveTab('ai');
              if (!aiSummary && !isGeneratingAi) {
                handleGenerateAiSummary();
              }
            }}
            className={`flex-1 py-3 text-center text-xs font-semibold tracking-wide border-b-2 transition-colors flex items-center justify-center space-x-2 cursor-pointer ${
              activeTab === 'ai'
                ? 'border-blue-600 text-blue-600 bg-blue-50/5'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Sparkles className="h-4 w-4 text-blue-500" />
            <span>AI Conversational Digest</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/30 min-h-[300px]">
          {activeTab === 'standard' ? (
            <div className="prose prose-sm max-w-none text-slate-700 bg-white p-6 border border-slate-200/80 rounded-2xl shadow-xs font-sans space-y-4">
              <div className="whitespace-pre-line text-xs font-mono leading-relaxed text-slate-800">
                {generateStandardSummary()}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col justify-between">
              {isGeneratingAi ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12">
                  <RefreshCw className="h-8 w-8 text-blue-600 animate-spin mb-3" />
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Gemini is writing the summary...</p>
                  <p className="text-xs text-slate-500 mt-2 text-center max-w-sm">Analyzing billing risks, matching discrepancies, and outstanding ledger dates.</p>
                </div>
              ) : aiError ? (
                <div className="flex-1 text-center py-12">
                  <X className="h-10 w-10 text-rose-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">Generation Failed</p>
                  <p className="text-xs text-rose-600 mt-1 bg-rose-50 border border-rose-100 p-3 rounded-xl max-w-md mx-auto">{aiError}</p>
                  <button
                    onClick={handleGenerateAiSummary}
                    className="mt-4 inline-flex items-center text-xs font-bold text-blue-600 hover:text-blue-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-xs cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3 mr-1" /> Retry AI Summary
                  </button>
                </div>
              ) : (
                <div className="prose prose-sm max-w-none text-slate-700 bg-white p-6 border border-slate-200/80 rounded-2xl shadow-xs font-sans space-y-4">
                  <div className="whitespace-pre-line text-xs font-sans leading-relaxed text-slate-800 font-medium">
                    {aiSummary || "Click below to begin generating the summary."}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
            {activeTab === 'standard' ? "📋 Direct facts representation" : "✨ Powered by server-side Gemini"}
          </div>
          
          <div className="flex space-x-2">
            {activeTab === 'ai' && !isGeneratingAi && !aiError && (
              <button
                onClick={handleGenerateAiSummary}
                className="inline-flex items-center px-4 py-2 border border-slate-200 text-xs font-semibold rounded-xl bg-white text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5 text-slate-400" />
                Regenerate AI
              </button>
            )}
            
            <button
              onClick={handleCopy}
              disabled={isGeneratingAi || (activeTab === 'ai' && !aiSummary)}
              className="inline-flex items-center px-4 py-2 text-xs font-bold rounded-xl text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 mr-1.5 text-emerald-600" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 mr-1.5 text-slate-400" /> Copy Text
                </>
              )}
            </button>

            <button
              onClick={() => setShowEmailModal(true)}
              disabled={isGeneratingAi || (activeTab === 'ai' && !aiSummary)}
              className="inline-flex items-center px-5 py-2 text-xs font-bold rounded-xl text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <Mail className="h-4 w-4 mr-1.5" /> Email via Gmail
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
