import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  getAccessToken 
} from './firebase';
import { 
  findInvoiceTrackerSheet, 
  createAndSeedSheet, 
  readInvoicesFromSheet, 
  updateInvoiceInSheet,
  appendInvoiceToSheet,
  deleteInvoiceFromSheet,
  clearAllInvoicesFromSheet,
  readReminderLogsFromSheet,
  deleteReminderLogsForInvoiceFromSheet,
  clearAllReminderLogsFromSheet
} from './sheets';
import { Invoice, InvoiceGroup, ReminderLog } from './types';
import { groupAndSortInvoices, TODAY_REFERENCE_DATE } from './utils/risk';
import { processAutomatedReminders } from './utils/reminders';

// Subcomponents
import SignInView from './components/SignInView';
import Dashboard from './components/Dashboard';
import InvoiceTable from './components/InvoiceTable';
import InvoiceDetailView from './components/InvoiceDetailView';
import WeeklySummaryModal from './components/WeeklySummaryModal';
import AddInvoiceModal from './components/AddInvoiceModal';
import ReminderLogsModal from './components/ReminderLogsModal';
import ImportExcelModal from './components/ImportExcelModal';

// Lucide Icons
import { 
  Layers, 
  LogOut, 
  RefreshCw, 
  FileSpreadsheet, 
  Plus, 
  CheckSquare, 
  HelpCircle,
  FileText,
  User as UserIcon,
  Search,
  ExternalLink,
  Lock,
  ArrowRight,
  Mail,
  Trash2
} from 'lucide-react';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // App state
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [activeGroup, setActiveGroup] = useState<'all' | 'overdue' | 'due3' | 'due7' | 'onTrack'>('all');
  
  // Modals / Overlays
  const [showWeeklySummary, setShowWeeklySummary] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [showReminderLogs, setShowReminderLogs] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [showImportExcel, setShowImportExcel] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);

  // Automated Gmail Reminder states
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([]);
  const [isProcessingReminders, setIsProcessingReminders] = useState(false);
  const [autoReminderNotice, setAutoReminderNotice] = useState<string | null>(null);

  // Loading & Sync states
  const [isInitializingSheet, setIsInitializingSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUpdatingInvoice, setIsUpdatingInvoice] = useState(false);
  const [isSavingNewInvoice, setIsSavingNewInvoice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Initial Auth hook
  useEffect(() => {
    // Attempt listener. If token is cached in-memory, onSuccess fires
    const unsubscribe = initAuth(
      (currentUser, token) => {
        setUser(currentUser);
        setAccessToken(token);
        setNeedsAuth(false);
        initSheetsFlow(token);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  /**
   * Initializes sheet connection and loads data.
   */
  const initSheetsFlow = async (token: string) => {
    setIsInitializingSheet(true);
    setErrorMsg('');
    try {
      // 1. Search Google Drive for 'Invoice Tracker'
      let id = await findInvoiceTrackerSheet(token);
      
      // 2. Create and seed if missing
      if (!id) {
        console.log('Invoice Tracker sheet not found. Creating and seeding...');
        id = await createAndSeedSheet(token);
      }
      
      setSpreadsheetId(id);
      
      // 3. Load actual rows
      await loadInvoices(id, token);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to initialize Google Sheets connection. Please try reconnecting.');
    } finally {
      setIsInitializingSheet(false);
    }
  };

  /**
   * Automatically processes Amber & Red invoice reminders via Gmail and logs them to Google Sheets
   */
  const runAutoReminders = async (invoiceList: Invoice[], sheetId: string, token: string) => {
    setIsProcessingReminders(true);
    try {
      const result = await processAutomatedReminders(invoiceList, sheetId, token, new Date());
      if (result.sentLogs.length > 0) {
        setAutoReminderNotice(
          `Dispatched ${result.sentLogs.length} automated payment reminder email(s) to Madam Lim (dxcx86905@gmail.com) & logged to Google Sheet.`
        );
      }
      const logs = await readReminderLogsFromSheet(sheetId, token);
      setReminderLogs(logs);
    } catch (err) {
      console.error('Error running automated reminders:', err);
    } finally {
      setIsProcessingReminders(false);
    }
  };

  /**
   * Reads invoices from sheet and updates component state.
   */
  const loadInvoices = async (sheetId: string, token: string) => {
    setIsSyncing(true);
    try {
      const data = await readInvoicesFromSheet(sheetId, token);
      setInvoices(data);
      
      // Keep selected invoice reference fresh if it's already open
      if (selectedInvoice) {
        const refreshed = data.find((inv) => inv.invoiceId === selectedInvoice.invoiceId);
        if (refreshed) {
          setSelectedInvoice(refreshed);
        } else {
          setSelectedInvoice(null);
        }
      }

      // Automatically dispatch Gmail payment reminders for Amber & Red invoices
      await runAutoReminders(data, sheetId, token);
    } catch (err: any) {
      console.error(err);
      setErrorMsg('Failed to sync latest rows. Please check sheet permissions.');
    } finally {
      setIsSyncing(false);
    }
  };

  /**
   * Handles user trigger to authenticate
   */
  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setErrorMsg('');
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAccessToken(result.accessToken);
        setNeedsAuth(false);
        await initSheetsFlow(result.accessToken);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg('Sign in failed or was cancelled. Please authorize scopes to continue.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  /**
   * Signs out of current session
   */
  const handleSignOut = async () => {
    const confirmLogout = window.confirm('Are you sure you want to sign out of Boon Huat Payment Tracker?');
    if (!confirmLogout) return;
    
    await logout();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setSpreadsheetId(null);
    setInvoices([]);
    setSelectedInvoice(null);
    setActiveGroup('all');
  };

  /**
   * Marks an invoice status and syncs back to sheets (Hold, Approve/Paid, Unpaid)
   */
  const handleUpdateStatus = async (
    invoiceId: string, 
    newStatus: 'Paid' | 'Approved' | 'On Hold' | 'Unpaid', 
    notes: string
  ) => {
    const isApprovedOrPaid = newStatus === 'Paid' || newStatus === 'Approved';

    // 1. Instantly update React state so the UI reacts immediately (removing hold, marking on hold, approving)
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.invoiceId === invoiceId
          ? {
              ...inv,
              paymentStatus: newStatus,
              paymentApproved: isApprovedOrPaid ? 'Yes' : 'No',
              notes,
            }
          : inv
      )
    );

    setSelectedInvoice((prev) =>
      prev && prev.invoiceId === invoiceId
        ? {
            ...prev,
            paymentStatus: newStatus,
            paymentApproved: isApprovedOrPaid ? 'Yes' : 'No',
            notes,
          }
        : prev
    );

    if (!spreadsheetId || !accessToken) return;

    setIsUpdatingInvoice(true);
    try {
      const original = invoices.find((inv) => inv.invoiceId === invoiceId);
      if (!original) throw new Error('Invoice not found in local memory.');

      const updated: Invoice = {
        ...original,
        paymentStatus: newStatus,
        paymentApproved: isApprovedOrPaid ? 'Yes' : 'No',
        notes,
      };

      // Write to Google Sheet
      await updateInvoiceInSheet(spreadsheetId, updated, accessToken);
      
      // Refresh list
      await loadInvoices(spreadsheetId, accessToken);
    } catch (err: any) {
      console.error(err);
      alert(`Status update failed: ${err.message || 'Unknown network error'}`);
    } finally {
      setIsUpdatingInvoice(false);
    }
  };

  /**
   * Adds a brand new invoice row to Google Sheet
   */
  const handleSaveNewInvoice = async (newInvoice: Invoice) => {
    if (!spreadsheetId || !accessToken) return;
    setIsSavingNewInvoice(true);
    try {
      await appendInvoiceToSheet(spreadsheetId, newInvoice, accessToken);
      await loadInvoices(spreadsheetId, accessToken);
      
      // Select the newly added invoice to let Madam Lim audit it immediately!
      setSelectedInvoice(newInvoice);
    } catch (err: any) {
      console.error(err);
      throw err;
    } finally {
      setIsSavingNewInvoice(false);
    }
  };

  /**
   * Deletes a single invoice permanently from Google Sheets and local state, along with its reminder logs
   */
  const handleDeleteInvoice = async (invoiceId: string) => {
    const normId = invoiceId.trim().toUpperCase();
    console.log('[handleDeleteInvoice] Initiated for invoiceId:', invoiceId, '(normId:', normId, ')');

    // Remove from local state immediately for instant feedback
    setInvoices((prev) => prev.filter((i) => i.invoiceId.trim().toUpperCase() !== normId));
    setReminderLogs((prev) => prev.filter((l) => l.invoiceNumber.trim().toUpperCase() !== normId));
    if (selectedInvoice && selectedInvoice.invoiceId.trim().toUpperCase() === normId) {
      setSelectedInvoice(null);
    }

    // Clean up persistent localStorage map for this invoice
    try {
      const localMap: Record<string, string[]> = JSON.parse(
        localStorage.getItem('sent_milestones_map') || '{}'
      );
      if (localMap[normId]) {
        delete localMap[normId];
        localStorage.setItem('sent_milestones_map', JSON.stringify(localMap));
      }
    } catch (e) {
      console.error('Error updating localStorage on delete:', e);
    }

    if (spreadsheetId && accessToken) {
      setIsUpdatingInvoice(true);
      try {
        console.log('[handleDeleteInvoice] Deleting invoice and reminder logs from Google Sheet...');
        await deleteInvoiceFromSheet(spreadsheetId, invoiceId, accessToken);
        await deleteReminderLogsForInvoiceFromSheet(spreadsheetId, invoiceId, accessToken);
        console.log('[handleDeleteInvoice] Sheet deletion complete.');
      } catch (err: any) {
        console.error('[handleDeleteInvoice] Failed to delete invoice/reminder logs from sheet:', err);
      } finally {
        setIsUpdatingInvoice(false);
      }
    }

    console.log('[handleDeleteInvoice] Local state updated, invoice removed.');
  };

  /**
   * Clears all invoices permanently from Google Sheets and local state, along with all reminder logs
   */
  const handleClearAllInvoices = async () => {
    if (spreadsheetId && accessToken) {
      setIsSyncing(true);
      try {
        await clearAllInvoicesFromSheet(spreadsheetId, accessToken);
        await clearAllReminderLogsFromSheet(spreadsheetId, accessToken);
      } catch (err: any) {
        console.error('Failed to clear invoices from sheet:', err);
      } finally {
        setIsSyncing(false);
      }
    }

    setReminderLogs([]);
    localStorage.removeItem('sent_milestones_map');
    setInvoices([]);
    setSelectedInvoice(null);
    setActiveGroup('all');
    setShowClearConfirmModal(false);
  };

  /**
   * Imports multiple invoice rows parsed from Excel
   */
  const handleImportExcelInvoices = async (newInvoices: Invoice[]) => {
    if (newInvoices.length === 0) return;

    if (!spreadsheetId || !accessToken) {
      // Offline / Local state update
      setInvoices((prev) => [...prev, ...newInvoices]);
      if (newInvoices[0]) {
        setSelectedInvoice(newInvoices[0]);
      }
      return;
    }

    setIsImportingExcel(true);
    try {
      for (const inv of newInvoices) {
        await appendInvoiceToSheet(spreadsheetId, inv, accessToken);
      }
      await loadInvoices(spreadsheetId, accessToken);
      if (newInvoices[0]) {
        setSelectedInvoice(newInvoices[0]);
      }
    } catch (err: any) {
      console.error('Error importing Excel invoices:', err);
      setInvoices((prev) => [...prev, ...newInvoices]);
      if (newInvoices[0]) {
        setSelectedInvoice(newInvoices[0]);
      }
    } finally {
      setIsImportingExcel(false);
    }
  };

  // Process and partition invoices by due date range
  const groups = groupAndSortInvoices(invoices, new Date());

  // Filter invoices for display based on activeGroup card select
  const getDisplayInvoices = () => {
    if (activeGroup === 'all') return invoices;
    if (activeGroup === 'overdue') return groups.overdue.map((i) => i.invoice);
    if (activeGroup === 'due3') return groups.due3.map((i) => i.invoice);
    if (activeGroup === 'due7') return groups.due7.map((i) => i.invoice);
    if (activeGroup === 'onTrack') return groups.onTrack.map((i) => i.invoice);
    return invoices;
  };

  // If user requires auth, show login screen
  if (needsAuth) {
    return <SignInView onSignIn={handleSignIn} isLoading={isLoggingIn} />;
  }

  const sheetUrl = spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}` : '#';

  return (
    <div className="min-h-screen bg-slate-50/50 text-slate-800 flex flex-col font-sans">
      {/* Primary Navigation Rail */}
      <header className="bg-white border-b border-slate-100 px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        {/* Brand */}
        <div className="flex items-center space-x-3.5">
          <div className="h-10 w-10 bg-slate-900 rounded-xl flex items-center justify-center text-white border border-slate-800 shadow-xs">
            <Layers className="h-5.5 w-5.5 text-blue-400" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
              Boon Huat Payment Tracker
              <span className="text-[10px] bg-slate-100 border border-slate-200/60 text-slate-500 px-2 py-0.5 rounded-lg font-bold font-mono tracking-wide uppercase">
                Active Audit
              </span>
            </h1>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Accounts Payable Gatekeeper • SME Hardware Solutions</p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center flex-wrap gap-2">
          {spreadsheetId && (
            <a
              id="google-sheet-link"
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl shadow-xs transition-colors"
              title="Open Google Sheet directly in new tab"
            >
              <FileSpreadsheet className="h-4 w-4 mr-1.5 text-slate-400" />
              <span>Open Invoice Tracker Sheet</span>
              <ExternalLink className="h-3 w-3 ml-1 text-slate-400" />
            </a>
          )}

          <button
            id="manual-sync-btn"
            onClick={() => spreadsheetId && accessToken && loadInvoices(spreadsheetId, accessToken)}
            disabled={isSyncing || isInitializingSheet}
            className="p-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            title="Refresh from Google Sheet"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>

          {/* User badge */}
          <div className="flex items-center space-x-2.5 border-l border-slate-100 pl-3.5">
            <div className="flex items-center space-x-2">
              {user?.photoURL ? (
                <img referrerPolicy="no-referrer" src={user.photoURL} alt="User Avatar" className="h-7 w-7 rounded-full border border-slate-250" />
              ) : (
                <div className="h-7 w-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
                  <UserIcon className="h-4 w-4" />
                </div>
              )}
              <div className="hidden md:block">
                <div className="text-xs font-bold text-slate-900 leading-none">Madam Lim</div>
                <div className="text-[10px] text-slate-400 mt-0.5 font-medium">Accounts Executive</div>
              </div>
            </div>

            <button
              id="signout-btn"
              onClick={handleSignOut}
              className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Frame */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Connection Loading overlays */}
        {isInitializingSheet && (
          <div className="bg-white border border-slate-100 shadow-sm p-6 rounded-2xl flex items-center justify-center space-x-4">
            <RefreshCw className="h-6 w-6 text-blue-600 animate-spin" />
            <div>
              <h4 className="text-sm font-bold text-slate-900 font-display">Configuring Spreadsheet Workspace...</h4>
              <p className="text-xs text-slate-400 mt-0.5">Searching for "Invoice Tracker" in Google Drive or creating seeding mock scenarios if not found.</p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-rose-50 border border-rose-100 p-5 rounded-2xl text-rose-800 text-xs font-semibold flex items-start gap-3">
            <span className="text-sm">⚠️</span>
            <div>
              <p className="font-bold font-display text-sm text-rose-900">Sync Error Occurred</p>
              <p className="text-rose-700 mt-1 leading-relaxed">{errorMsg}</p>
              <button
                onClick={() => accessToken && initSheetsFlow(accessToken)}
                className="mt-3 text-blue-600 underline font-bold uppercase tracking-wider text-[10px] cursor-pointer"
              >
                Retry Sheet Handshake
              </button>
            </div>
          </div>
        )}

        {!isInitializingSheet && !errorMsg && (
          <>
            {autoReminderNotice && (
              <div className="bg-amber-50 border border-amber-200/80 p-3.5 rounded-2xl text-amber-900 text-xs font-semibold flex items-center justify-between shadow-xs">
                <div className="flex items-center space-x-2">
                  <Mail className="h-4 w-4 text-red-600 flex-shrink-0" />
                  <span>{autoReminderNotice}</span>
                </div>
                <button
                  onClick={() => setShowReminderLogs(true)}
                  className="text-blue-700 font-bold underline cursor-pointer hover:text-blue-900 ml-3 whitespace-nowrap"
                >
                  View Gmail Log
                </button>
              </div>
            )}

            {/* Quick action strip */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white border border-slate-200/60 rounded-2xl p-4.5 shadow-xs">
              <div className="flex items-center space-x-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Reference Date:</span>
                <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-xl bg-slate-50 text-slate-700 border border-slate-200/60">
                  {new Date().toISOString().split('T')[0]} (Live System Date)
                </span>
              </div>
              
              <div className="flex flex-wrap gap-2">
                {/* Gmail Reminders Log button */}
                <button
                  id="reminder-logs-btn"
                  onClick={() => setShowReminderLogs(true)}
                  className="inline-flex items-center px-4 py-2 border border-slate-200 text-xs font-semibold rounded-xl bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-xs cursor-pointer"
                  title="View history of automated reminder emails sent to Madam Lim"
                >
                  <Mail className="h-4 w-4 mr-1.5 text-red-600" />
                  <span>Gmail Reminders Log ({reminderLogs.length})</span>
                </button>

                {/* Clear All Invoices button */}
                <button
                  id="clear-all-invoices-btn"
                  onClick={() => setShowClearConfirmModal(true)}
                  className="inline-flex items-center px-4 py-2 border border-rose-200 text-xs font-semibold rounded-xl bg-white text-rose-600 hover:bg-rose-50 hover:border-rose-300 transition-all shadow-xs cursor-pointer"
                  title="Clear all invoices"
                >
                  <Trash2 className="h-4 w-4 mr-1.5 text-rose-500" />
                  <span>Clear All Invoices</span>
                </button>

                {/* Import from Excel button */}
                <button
                  id="import-excel-btn"
                  onClick={() => setShowImportExcel(true)}
                  className="inline-flex items-center px-4 py-2 border border-emerald-300 text-xs font-bold rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80 hover:border-emerald-400 transition-all shadow-xs cursor-pointer"
                  title="Import tabular invoice data directly from Excel"
                >
                  <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
                  <span>Import from Excel</span>
                </button>

                {/* Record Incoming invoice button */}
                <button
                  id="add-invoice-btn"
                  onClick={() => setShowAddInvoice(true)}
                  className="inline-flex items-center px-5 py-2 border border-blue-600 text-xs font-bold rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  <span>Add Incoming Invoice</span>
                </button>
              </div>
            </div>

            {/* Dashboard Statistics Widget */}
            <Dashboard 
              invoices={invoices} 
              groups={groups} 
              onGroupClick={setActiveGroup} 
              activeGroup={activeGroup} 
            />

            {/* Main Data Section (2-Column Grid: Left Invoices, Right Audit Details) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Invoices List Table */}
              <div className="lg:col-span-2">
                <InvoiceTable 
                  invoices={getDisplayInvoices()} 
                  allInvoices={invoices}
                  onSelectInvoice={setSelectedInvoice}
                  selectedInvoice={selectedInvoice}
                  onDeleteInvoice={handleDeleteInvoice}
                  reminderLogs={reminderLogs}
                />
              </div>

              {/* Audit Details Panel */}
              <div className="lg:col-span-1 h-full min-h-[450px]">
                <InvoiceDetailView 
                  invoice={selectedInvoice} 
                  allInvoices={invoices}
                  onUpdateStatus={handleUpdateStatus}
                  isUpdating={isUpdatingInvoice}
                  onDeleteInvoice={handleDeleteInvoice}
                  reminderLogs={reminderLogs}
                />
              </div>
            </div>
          </>
        )}
      </main>

      {/* Weekly Digest Modal */}
      {showWeeklySummary && (
        <WeeklySummaryModal 
          invoices={invoices} 
          onClose={() => setShowWeeklySummary(false)} 
        />
      )}

      {/* Add Invoice Modal */}
      {showAddInvoice && (
        <AddInvoiceModal 
          onClose={() => setShowAddInvoice(false)} 
          onSave={handleSaveNewInvoice}
          isSaving={isSavingNewInvoice}
          existingInvoices={invoices}
        />
      )}

      {/* Reminder Logs Modal */}
      {showReminderLogs && (
        <ReminderLogsModal
          logs={reminderLogs}
          isProcessing={isProcessingReminders}
          onRefresh={() => {
            if (spreadsheetId && accessToken) {
              runAutoReminders(invoices, spreadsheetId, accessToken);
            }
          }}
          onClose={() => setShowReminderLogs(false)}
          sheetUrl={spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit` : undefined}
        />
      )}

      {/* Clear All Invoices Confirmation Modal */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 flex justify-center items-center p-4 font-sans">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl">
                <Trash2 className="h-5 w-5 text-rose-600" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 font-display">Confirm Clear All Invoices</h3>
            </div>
            
            <p className="text-xs text-slate-600 mb-6 leading-relaxed font-medium">
              Are you sure you want to clear all invoices? This cannot be undone.
            </p>

            <div className="flex justify-end space-x-2">
              <button
                id="cancel-clear-invoices-btn"
                onClick={() => setShowClearConfirmModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="confirm-clear-invoices-btn"
                onClick={handleClearAllInvoices}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Excel Modal */}
      {showImportExcel && (
        <ImportExcelModal
          onClose={() => setShowImportExcel(false)}
          onImport={handleImportExcelInvoices}
          existingInvoices={invoices}
          isImporting={isImportingExcel}
        />
      )}

      {/* Humble Footer */}
      <footer className="bg-white border-t border-slate-100 py-6 mt-12 text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest">
        <p>Boon Huat Payment Tracker © 2026 • Designed for Accounts Department (Madam Lim) • Google Drive Storage Synchronization</p>
      </footer>
    </div>
  );
}
