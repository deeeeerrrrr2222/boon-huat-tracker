import React from 'react';
import { ShieldCheck, Layers, FileSpreadsheet } from 'lucide-react';

interface SignInViewProps {
  onSignIn: () => void;
  isLoading: boolean;
}

export default function SignInView({ onSignIn, isLoading }: SignInViewProps) {
  return (
    <div id="signin-container" className="min-h-screen bg-[#F8F9FA] flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-14 w-14 bg-slate-900 rounded-xl flex items-center justify-center shadow-sm border border-slate-800">
            <Layers className="h-7 w-7 text-white" />
          </div>
        </div>
        <h2 id="signin-title" className="mt-6 text-center text-3xl font-bold tracking-tight text-slate-900 font-display">
          Boon Huat <span className="text-blue-600">Tracker</span>
        </h2>
        <p className="mt-1.5 text-center text-xs text-slate-400 uppercase tracking-widest">
          Hardware & Supplies Accounts
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-200/80 rounded-2xl sm:px-10">
          <div className="space-y-6">
            <div className="text-center text-slate-600 text-sm leading-relaxed">
              <p>
                Welcome, Madam Lim. Please sign in with your Google Workspace account to securely sync with the{' '}
                <strong className="text-slate-900 font-semibold">"Invoice Tracker"</strong> spreadsheet on your Google Drive.
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-4 text-xs text-slate-600 space-y-3">
              <div className="flex items-start">
                <ShieldCheck className="h-4 w-4 mr-2.5 text-blue-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800 font-semibold">Strict Safeguard:</strong> This system does NOT make automatic payments. All financial decisions remain under manual human approval.
                </span>
              </div>
              <div className="flex items-start border-t border-slate-100 pt-3">
                <FileSpreadsheet className="h-4 w-4 mr-2.5 text-blue-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong className="text-slate-800 font-semibold">Automatic Setup:</strong> If the "Invoice Tracker" Google Sheet is missing, the tracker automatically seeds it with a realistic AP demo scenario.
                </span>
              </div>
            </div>

            <div className="mt-6">
              <button
                id="google-signin-btn"
                onClick={onSignIn}
                disabled={isLoading}
                className="w-full flex justify-center items-center px-4 py-3 border border-slate-200 rounded-xl shadow-xs bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isLoading ? (
                  <div className="flex items-center">
                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-blue-600" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Connecting to Google Account...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center">
                    <svg className="h-5 w-5 mr-3" viewBox="0 0 48 48">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span className="font-semibold text-slate-800">Sign in with Google</span>
                  </div>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
