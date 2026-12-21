'use client';

// Yes/no confirmation in the dashboard's style (replaces the browser's confirm()).
import { X } from "lucide-react";
import Button from "@/app/components/ui/button";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string; // "Cancel" by default
  danger?: boolean; // red confirm button (delete, remove)
  onConfirm: () => void;
}

export default function ConfirmModal({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  if (!request) return null;
  const confirm = () => {
    onClose();
    request.onConfirm();
  };
  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4 font-[Poppins]"
      onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-title"
        className="bg-white rounded-xl w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 id="confirm-title" className="text-lg font-semibold">{request.title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 hover:bg-gray-100 rounded"><X size={20} /></button>
        </div>
        <p className="px-6 py-5 text-sm text-gray-700">{request.message}</p>
        <div className="flex justify-end gap-2 px-6 pb-5">
          <Button type="button" variant="secondary" onClick={onClose}>{request.cancelLabel ?? 'Cancel'}</Button>
          <Button type="button" onClick={confirm} autoFocus
            className={request.danger ? "!bg-rose-600 hover:!bg-rose-700 !border-rose-600" : undefined}>
            {request.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
