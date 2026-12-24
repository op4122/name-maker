import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../words/language.tsx';
import type { SavedDesign } from './library.ts';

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
  const { words: w, locale } = useLanguage();
  const when = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }), [locale]);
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
      aria-label={w.header.designs}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="designs-body">
        <div className="designs-head">
          <h2>{w.header.designs}</h2>
          <button type="button" onClick={onClose}>{w.close}</button>
        </div>
        {deleted && (
          <p className="deleted" role="status">
            <span>{w.designs.deleted} <bdi>{deleted.name}</bdi></span>
            <button type="button" onClick={() => void onBringBack(deleted).then(() => setDeleted(null))}>{w.designs.bringBack}</button>
          </p>
        )}
        {designs.length === 0 && <p className="hint">{w.designs.empty}</p>}
        <ul>
          {designs.map((d) => (
            <li key={d.id}>
              <button type="button" className="design" aria-label={w.designs.open(d.name)} onClick={() => onOpen(d)}>
                <Picture of={d.picture} />
                <strong dir="auto">{d.name}</strong>
                <small>{when.format(d.savedAt)}</small>
              </button>
              <button type="button" className="delete" aria-label={w.designs.remove(d.name)} onClick={() => void onDelete(d.id).then(() => setDeleted(d))}>{w.designs.delete}</button>
            </li>
          ))}
        </ul>
        <p className="hint">{w.designs.where}</p>
      </div>
    </dialog>
  );
}
