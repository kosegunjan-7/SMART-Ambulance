import React from 'react';
import { CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export const NINE_TIMELINE_STEPS = [
  'Request Submitted',
  'Finding Available Ambulance',
  'Ambulance Assigned',
  'Driver Accepted',
  'Ambulance On the Way',
  'Driver Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
];

export default function StatusTimeline({ currentStatus, logs = [], loading = false }) {
  const { t } = useLanguage();

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 py-4">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  if (currentStatus === 'Cancelled') {
    return (
      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
        {t('timeline.Cancelled')}
      </div>
    );
  }

  const logMap = new Map(logs.map((l) => [l.status, l]));
  // Compute highest completed index from either currentStatus or recorded logs
  let currentIdx = NINE_TIMELINE_STEPS.indexOf(currentStatus);
  for (const log of logs) {
    const idx = NINE_TIMELINE_STEPS.indexOf(log.status);
    if (idx > currentIdx) currentIdx = idx;
  }

  return (
    <div className="space-y-2.5">
      {NINE_TIMELINE_STEPS.map((step, idx) => {
        const done = idx <= currentIdx;
        const isCurrent = idx === currentIdx;
        const log = logMap.get(step);
        return (
          <div key={step} className="flex items-start gap-3">
            <div className="mt-0.5">
              {done ? (
                <CheckCircle2 className={`w-5 h-5 ${isCurrent ? 'text-blue-600' : 'text-emerald-600'}`} />
              ) : (
                <Circle className="w-5 h-5 text-slate-300" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className={`text-xs sm:text-sm font-semibold ${done ? 'text-slate-900' : 'text-slate-400'}`}>
                  {t(`timeline.${step}`)}
                </p>
                {log?.timestamp && (
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
              {log?.note && <p className="text-[11px] text-slate-500">{log.note}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
