import { Modal } from './Modal';
import { Spinner } from './Spinner';

/**
 * A yes/no gate for anything a person would not want to do by accident.
 *
 * Used for signing out and for taking someone's post down. Both are cheap to
 * undo, but both are startling if they happen from a stray click.
 */
export function Confirm({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger,
  pending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <button className="btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            className={danger ? 'btn-danger' : 'btn-primary'}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? <Spinner className="h-4 w-4" /> : confirmLabel}
          </button>
        </>
      }
    >
      {body && <div className="text-[13px] leading-relaxed text-chalk-quiet">{body}</div>}
    </Modal>
  );
}
