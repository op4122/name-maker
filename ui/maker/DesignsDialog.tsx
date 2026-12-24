import { useEffect, useRef, useState } from 'react';
import type { SavedDesign } from './library.ts';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Picture({ of }: { of: Blob | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!of) return;
    const made = URL.createObjectURL(of);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [of]);
  return <span className="picture">{of && url && <img src={url} alt="" />}</span>;
}

/** The designs saved in this browser. */
export function DesignsDialog({ designs, onOpen, onDelete, onBringBack, onClose }: {
  designs: SavedDesign[];
  onOpen: (design: SavedDesign) => void;
  onDelete: (id: string) => Promise<void>;
  onBringBack: (design: SavedDesign) => Promise<unknown>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [deleted, setDeleted] = useState<SavedDesign | null>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="designs"
      aria-label="My designs"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="designs-body">
        <div className="designs-head">
          <h2>My designs</h2>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        {deleted && (
          <p className="deleted" role="status">
            <span>Deleted <bdi>{deleted.name}</bdi>.</span>
            <button type="button" onClick={() => void onBringBack(deleted).then(() => setDeleted(null))}>Bring back</button>
          </p>
        )}
        {designs.length === 0 && <p className="hint">Nothing saved yet. Press Save to keep the design on screen.</p>}
        <ul>
          {designs.map((d) => (
            <li key={d.id}>
              <button type="button" className="design" aria-label={`Open ${d.name}`} onClick={() => onOpen(d)}>
                <Picture of={d.picture} />
                <strong dir="auto">{d.name}</strong>
                <small>{when.format(d.savedAt)}</small>
              </button>
              <button type="button" className="delete" aria-label={`Delete ${d.name}`} onClick={() => void onDelete(d.id).then(() => setDeleted(d))}>Delete</button>
            </li>
          ))}
        </ul>
        <p className="hint">Saved in this browser only. Clearing its data deletes them, so download the design file of anything you want to keep for sure.</p>
      </div>
    </dialog>
  );
}
