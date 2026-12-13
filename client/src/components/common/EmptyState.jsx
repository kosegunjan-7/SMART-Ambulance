import React from 'react';
import { Inbox } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export default function EmptyState({ icon: Icon = Inbox, title, subtitle = '' }) {
  const { t } = useLanguage();
  const displayTitle = title || t('common.noData');
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
      <div className="p-3 rounded-full bg-white shadow-xs border border-slate-100 mb-3 text-slate-400">
        <Icon className="w-6 h-6" />
      </div>
      <p className="text-sm font-semibold text-slate-700">{displayTitle}</p>
      {subtitle && <p className="text-xs text-slate-500 mt-1 max-w-sm">{subtitle}</p>}
    </div>
  );
}
