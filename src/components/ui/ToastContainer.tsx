import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)] no-print"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />,
          error: <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-[#1E3A8A] shrink-0 mt-0.5" />,
        };
        return (
          <div
            key={toast.id}
            className="bg-white border border-slate-200 rounded-[6px] shadow-lg px-3.5 py-2.5 flex items-start gap-2.5"
          >
            {iconMap[toast.variant]}
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-[#0F172A] leading-snug">{toast.title}</p>
              {toast.detail && (
                <p className="text-[12px] text-slate-600 mt-0.5 leading-snug">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
