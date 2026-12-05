import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';

interface AdminConfirmModalProps {
  isOpen: boolean;
  mode: 'status' | 'delete-course' | 'delete-user';
  title: string;
  message: string;
  checkboxLabel: string;
  confirmLabel: string;
  isDanger?: boolean;
  onNotifyUser?: () => Promise<void>;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export const AdminConfirmModal: React.FC<AdminConfirmModalProps> = ({
  isOpen,
  mode,
  title,
  message,
  checkboxLabel,
  confirmLabel,
  isDanger = false,
  onNotifyUser,
  onConfirm,
  onClose,
}) => {
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState<'notify' | 'confirm'>(mode === 'delete-user' ? 'notify' : 'confirm');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setChecked(false);
      setStep(mode === 'delete-user' ? 'notify' : 'confirm');
      setBusy(false);
    }
  }, [isOpen, mode]);

  if (!isOpen) return null;

  const handleNotify = async () => {
    setBusy(true);
    try {
      if (onNotifyUser) await onNotifyUser();
      setStep('confirm');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!checked || busy) return;
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'notify' ? (
          <>
            <p className="text-xs text-slate-600">
              Send a notice to this user before deleting their account.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNotify}
                disabled={busy}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Send Notification</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-600">{message}</p>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{checkboxLabel}</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!checked || busy}
                className={`px-3.5 py-1.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  isDanger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{confirmLabel}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
