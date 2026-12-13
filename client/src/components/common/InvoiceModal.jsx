import React from 'react';
import { Receipt, X } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

export default function InvoiceModal({ invoice, onClose }) {
  const { t } = useLanguage();
  if (!invoice) return null;
  const b = invoice.breakdown || {};
  return (
    <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-red-600" />
            <h3 className="font-bold text-slate-900">Invoice & Fare Breakdown</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-xs bg-slate-50 rounded-xl p-3 space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">Invoice #</span>
            <span className="font-mono font-semibold">{invoice.invoiceNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Type</span>
            <span className="font-semibold">{invoice.type}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">{t('common.statusLabel')}</span>
            <span className="font-semibold text-emerald-700">{String(invoice.status || '').replace(' (Demo)', '')}</span>
          </div>
        </div>

        <div className="space-y-2 text-sm border-t border-b border-slate-100 py-3">
          {b.baseFare > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Base Ambulance Fare</span>
              <span>₹{b.baseFare}</span>
            </div>
          )}
          {b.distanceCharge > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Distance Charge</span>
              <span>₹{b.distanceCharge}</span>
            </div>
          )}
          {b.prioritySurcharge > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Priority Surcharge</span>
              <span>₹{b.prioritySurcharge}</span>
            </div>
          )}
          {b.equipmentCharge > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">ALS Equipment Charge</span>
              <span>₹{b.equipmentCharge}</span>
            </div>
          )}
          {b.cancellationFee > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Cancellation Fee</span>
              <span>₹{b.cancellationFee}</span>
            </div>
          )}
          {b.penaltyAmount > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Approved Penalty</span>
              <span>₹{b.penaltyAmount}</span>
            </div>
          )}
        </div>

        <div className="flex justify-between items-center text-base font-bold">
          <span>Total Amount</span>
          <span className="text-red-600">₹{invoice.amount}</span>
        </div>

        {invoice.notes && <p className="text-xs text-slate-500">{invoice.notes}</p>}
      </div>
    </div>
  );
}
