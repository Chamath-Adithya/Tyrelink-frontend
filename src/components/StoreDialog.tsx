import React, { useLayoutEffect, useRef } from 'react';

interface Props {
  titleId: string;
  onDismiss: () => void;
  children: React.ReactNode;
}

// Native modal dialogs make the background inert and contain keyboard focus.
export default function StoreDialog({ titleId, onDismiss, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    document.body.classList.add('cart-drawer-open');
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove('cart-drawer-open');
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className="store-dialog" aria-modal="true" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onDismiss(); }}>{children}</dialog>;
}
