import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';

const STEPS = [
  'Request Accepted',
  'On the Way',
  'Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
];

export default function StatusTimeline({ currentStatus, logs = [] }) {
  if (currentStatus === 'Cancelled') {
    return (
      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
        Trip Status: Cancelled
      </div>
    );
  }

  const currentIdx = STEPS.indexOf(currentStatus);
  const logMap = new Map(logs.map((l) => [l.status, l]));

  return (
    <div className="space-y-2.5">
      {STEPS.map((step, idx) => {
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
                <p className={`text-sm font-semibold ${done ? 'text-slate-900' : 'text-slate-400'}`}>{step}</p>
                {log?.timestamp && (
                  <span className="text-[11px] text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
              {log?.note && <p className="text-xs text-slate-500">{log.note}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
