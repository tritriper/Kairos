import { useEffect, useState, type ReactNode } from 'react';

/** What a button of the bar opens, over the page: the map keeps its room. */
export function Drop({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== 'Escape') return;
      onClose();
      if (opener instanceof HTMLElement) opener.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, opener]);
  return (
    <div className="drop">
      {/* A touch beside it closes it, and nothing else. */}
      <div className="beside" onClick={onClose} />
      <div className="dropped">{children}</div>
    </div>
  );
}
