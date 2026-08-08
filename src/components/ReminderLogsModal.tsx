import React, { useState } from 'react';
import { X, Mail, CheckCircle2, Clock, ShieldAlert, RefreshCw, ExternalLink } from 'lucide-react';
import { ReminderLog } from '../types';

interface ReminderLogsModalProps {
  logs: ReminderLog[];
  isProcessing: boolean;
  onRefresh: () => void;
  onClose: () => void;
  sheetUrl?: string;
}

export default function ReminderLogsModal({
  logs,
  isProcessing,
  onRefresh,
  onClose,
  sheetUrl
}: ReminderLogsModalProps) {
  const [filter, setFilter] = useState<'ALL' | '14-day' | '7-day' | '3-day' | 'overdue'>('ALL');

  const filtered = logs.filter((log) => filter === 'ALL' || log.milestone === filter || log.statusCategory === filter);

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 flex justify-center items-center p-4 font-sans">
      <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-red-50 border border-red-100 text-red-600 rounded-xl">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-display flex items-center gap-2">
                Automated Gmail Reminders Log
                <span className="text-[10px] bg-red-100 border border-red-200 text-red-800 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider font-mono">
                  Madam Lim
                </span>
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Internal payment due reminder notifications automatically dispatched to dxcx86905@gmail.com and logged in Google Sheets.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar Filter */}
        <div className="px-6 py-3 border-b border-slate-100 flex justify-between items-center bg-white text-xs">
          <div className="flex items-center space-x-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Filter Milestone:</span>
            {(['ALL', '14-day', '7-day', '3-day', 'overdue'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  filter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/60'
                }`}
              >
                {cat === 'ALL' ? 'All Milestones' : cat === 'overdue' ? 'Overdue Reminder' : `${cat} Reminder`}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2">
            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center"
              >
                <span>View Log Tab in Sheet</span>
                <ExternalLink className="h-3 w-3 ml-1" />
              </a>
            )}
            <button
              onClick={onRefresh}
              disabled={isProcessing}
              className="p-1.5 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 cursor-pointer disabled:opacity-50"
              title="Refresh logs & run reminder check"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Log Entries Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3 bg-slate-50/30">
          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <Clock className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-700">No reminder emails logged for this filter.</p>
              <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                Reminders run automatically whenever invoices enter Red or Amber status. Daily deduplication prevents duplicate emails.
              </p>
            </div>
          ) : (
            filtered.map((log, index) => (
              <div
                key={index}
                className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs hover:border-slate-300 transition-colors"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide font-mono ${
                        log.milestone === 'overdue' || log.statusCategory === 'overdue'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-blue-100 text-blue-800 border border-blue-200'
                      }`}
                    >
                      {log.milestone || log.statusCategory}
                    </span>
                    <span className="text-xs font-bold text-slate-900 font-mono">#{log.invoiceNumber}</span>
                    <span className="text-xs font-semibold text-slate-700">{log.supplierName}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">{log.timestamp}</span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div>
                    <span className="text-slate-400 font-medium">Recipient:</span>{' '}
                    <span className="text-slate-800 font-semibold">{log.recipient}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium">Reason:</span>{' '}
                    <span className="text-slate-800 font-semibold">{log.reason}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium">Status in Sheet:</span>{' '}
                    <span className="text-emerald-700 font-bold flex items-center inline-flex">
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Logged to Sheet
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-white flex justify-between items-center text-xs">
          <div className="text-[11px] text-slate-500 flex items-center">
            <ShieldAlert className="h-3.5 w-3.5 text-slate-400 mr-1.5" />
            <span>Reminders are strictly internal and sent to Madam Lim (dxcx86905@gmail.com).</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
          >
            Close Window
          </button>
        </div>
      </div>
    </div>
  );
}
