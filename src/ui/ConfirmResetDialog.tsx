import { useEffect, useRef } from 'react';

interface ConfirmResetDialogProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmResetDialog({ open, onCancel, onConfirm }: ConfirmResetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      cancelBtnRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleBackdropClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby="reset-dialog-title"
      aria-describedby="reset-dialog-desc"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={handleBackdropClick}
    >
      <div className="confirm-dialog__content">
        <h2 id="reset-dialog-title" className="confirm-dialog__title">
          Wyczyścić bieżącą sesję?
        </h2>
        <p id="reset-dialog-desc" className="confirm-dialog__desc">
          Wszystkie wpisane opcje, limity, scenariusze i notatki zostaną usunięte z pamięci
          przeglądarki, a formularz wróci do pustej decyzji.
        </p>
        <div className="confirm-dialog__actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn--secondary"
            onClick={onCancel}
          >
            Anuluj
          </button>
          <button type="button" className="btn btn--danger" onClick={onConfirm}>
            Wyczyść sesję
          </button>
        </div>
      </div>
    </dialog>
  );
}
