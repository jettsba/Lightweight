import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';

export function ConfirmDialog({
  open, onOpenChange, title, description, extra, children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Block content between the description and the actions — the description is a <p>. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dlg-backdrop" />
        <Dialog.Popup className="dlg">
          <Dialog.Title className="disp">{title}</Dialog.Title>
          {description && <Dialog.Description>{description}</Dialog.Description>}
          {extra}
          <div className="dlg-actions">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
