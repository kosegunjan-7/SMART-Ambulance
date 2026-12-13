import React from 'react';
import { ShieldAlert, CheckCircle2, Clock, XCircle, ShieldOff } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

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
  const { t } = useLanguage();
  const status = existingAadhaar?.verificationStatus || 'Not Verified';
  const cleanDigits = String(aadhaarNumber || '').replace(/[\s-]/g, '');
  const formatWarning =
    cleanDigits.length > 0 && (!/^\d{12}$/.test(cleanDigits) || /^[01]/.test(cleanDigits) || /^(\d)\1{11}$/.test(cleanDigits))
      ? 'Enter a valid 12-digit Indian Aadhaar number (cannot start with 0/1 or repeat identical digits).'
      : '';

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{t('aadhaar.title')}</span>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
            status === 'Verified'
              ? 'bg-emerald-100 text-emerald-800'
              : status === 'Verification Failed'
              ? 'bg-red-100 text-red-800'
              : status === 'Verification Pending'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-slate-200 text-slate-700'
          }`}
        >
          {status === 'Verified' ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : status === 'Verification Failed' ? (
            <XCircle className="w-3.5 h-3.5" />
          ) : status === 'Verification Pending' ? (
            <Clock className="w-3.5 h-3.5" />
          ) : (
            <ShieldOff className="w-3.5 h-3.5" />
          )}
          {status === 'Verified'
            ? t('aadhaar.verified')
            : status === 'Verification Failed'
            ? t('aadhaar.failed')
            : status === 'Verification Pending'
            ? t('aadhaar.pending')
            : t('aadhaar.notVerified')}
        </span>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">{t('aadhaar.privacyNotice')}</p>

      {existingAadhaar?.maskedNumber && (
        <div className="text-xs bg-white rounded-lg px-3 py-2 border border-amber-200 flex items-center justify-between">
          <span className="text-slate-600">Stored Masked Aadhaar:</span>
          <span className="font-mono font-bold text-slate-900">{existingAadhaar.maskedNumber}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {t('aadhaar.inputLabel')}
          </label>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={14}
            value={aadhaarNumber}
            onChange={(e) => setAadhaarNumber(e.target.value)}
            placeholder="12-digit Aadhaar (masked on save)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          {formatWarning && <p className="text-[11px] text-red-600 mt-1">{formatWarning}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Development Verification Mode
          </label>
          <select
            value={demoAction}
            onChange={(e) => setDemoAction(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="verify">Verified (Format + Dev Flow)</option>
            <option value="submit">Verification Pending</option>
            <option value="fail">Verification Failed (Test Case)</option>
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
        <span>{t('aadhaar.consentText')}</span>
      </label>

      {onVerifyExisting && (
        <button
          type="button"
          onClick={onVerifyExisting}
          disabled={saving}
          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving ? t('common.loading') : t('aadhaar.verifyBtn')}
        </button>
      )}
    </div>
  );
}
