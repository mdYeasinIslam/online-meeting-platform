"use client";
import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";
import { X } from "lucide-react";
import { InlineLoading } from "../shared/DashboardLoading";

type BaseProps = {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
};
function useDialog(open: boolean, onClose: () => void, busy = false) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    const previous = document.body.style.overflow;
    if (open) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);
  return {
    ref,
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
      if (busy) event.preventDefault();
      else onClose();
    },
  };
}
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  busy = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { ref, onCancel } = useDialog(open, onClose, busy);
  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      className="relative top-1/3 md:left-1/5 lg:left-1/3 w-full max-w-md rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-0 text-(--color-dashboard-text-primary) shadow-2xl backdrop:bg-black/70"
    >
      <div className="p-6" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="cursor-pointer rounded-lg p-2 hover:bg-(--color-dashboard-input) disabled:cursor-not-allowed"
          >
            <X size={19} />
          </button>
        </div>
        <div className="mt-4 text-sm text-(--color-dashboard-text-secondary)">
          {message}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-(--color-dashboard-border) px-4 py-2 hover:bg-(--color-dashboard-input) disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${danger ? "bg-red-700 hover:bg-red-600" : "bg-(--color-primary-500) hover:bg-(--color-primary-400)"}`}
          >
            {busy && (
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
            )}
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
export function DetailsModal({
  open,
  title,
  subtitle,
  children,
  footer,
  onClose,
}: BaseProps & { subtitle?: ReactNode; footer?: ReactNode }) {
  const { ref, onCancel } = useDialog(open, onClose);
  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="relative lg:left-1/7 xl:left-1/4! top-1/6 max-h-[90vh] w-full max-w-full lg:max-w-3xl overflow-hidden rounded-2xl border border-(--color-dashboard-border) bg-(--color-dashboard-card) p-0 text-(--color-dashboard-text-primary) shadow-2xl backdrop:bg-black/70"
    >
      <div
        className="flex max-h-[90vh] flex-col"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-(--color-dashboard-divider) p-5">
          <div>
            <h2 className="text-xl font-semibold">{title}</h2>
            {subtitle && (
              <p className="mt-1 text-sm text-(--color-dashboard-text-secondary)">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-2 hover:bg-(--color-dashboard-input)"
          >
            <X size={19} />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto p-5">{children}</div>
        {footer && (
          <footer className="border-t border-(--color-dashboard-divider) p-5">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
export function ModalLoading() {
  return (
    <div role="status" className="flex justify-center py-12">
      <InlineLoading />
    </div>
  );
}
