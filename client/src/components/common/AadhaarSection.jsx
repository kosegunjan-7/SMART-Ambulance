import React from 'react';
import { ShieldAlert, CheckCircle2, Clock, XCircle } from 'lucide-react';

export default function AadhaarSection({
  aadhaarNumber,
  setAadhaarNumber,
  consentGiven,
  setConsentGiven,
  demoAction,
  setDemoAction,
  existingAadhaar,
  onVerifyExisting,
  saving,
}) {
  const status = existingAadhaar?.verificationStatus;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Aadhaar Verification (Demo Only)</span>
        </div>
        {status && (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              status === 'Verified (Demo)'
                ? 'bg-emerald-100 text-emerald-800'
                : status === 'Rejected'
                ? 'bg-red-100 text-red-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {status === 'Verified (Demo)' ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : status === 'Rejected' ? (
              <XCircle className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            {status}
          </span>
        )}
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        <strong>Privacy Notice:</strong> The full 12-digit Aadhaar number is <strong>never stored</strong>. Only the masked format (
        <code>XXXX-XXXX-1234</code>) and mock verification status are saved. This is a simulated college demonstration process and is{' '}
        <strong>not official UIDAI verification</strong>.
      </p>

      {existingAadhaar?.maskedNumber && (
        <div className="text-xs bg-white rounded-lg px-3 py-2 border border-amber-200 flex items-center justify-between">
          <span className="text-slate-600">Stored Masked Aadhaar:</span>
          <span className="font-mono font-bold text-slate-900">{existingAadhaar.maskedNumber}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            12-Digit Aadhaar Number (Demo Input)
          </label>
          <input
            type="text"
            maxLength={14}
            value={aadhaarNumber}
            onChange={(e) => setAadhaarNumber(e.target.value)}
            placeholder="e.g. 1234 5678 9012"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Mock Demo Verification Outcome
          </label>
          <select
            value={demoAction}
            onChange={(e) => setDemoAction(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="verify">Verified (Demo)</option>
            <option value="pending">Pending</option>
            <option value="reject">Rejected (Test Case)</option>
          </select>
        </div>
      </div>

      <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={(e) => setConsentGiven(e.target.checked)}
          className="mt-0.5 rounded border-slate-300"
        />
        <span>
          I consent to store only the masked last 4 digits of my Aadhaar for this Smart Ambulance System mock verification demo.
        </span>
      </label>

      {onVerifyExisting && (
        <button
          type="button"
          onClick={onVerifyExisting}
          disabled={saving}
          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Updating...' : 'Run Mock Aadhaar Verification'}
        </button>
      )}
    </div>
  );
}
