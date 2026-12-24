import { PRINT } from '../../config/print.ts';
import type { Design, TextItem } from '../../core/design.ts';
import type { Preview } from '../../worker/protocol.ts';
import { useWords } from '../words/language.tsx';
import { ColorField } from './fields.tsx';

type Edit = (change: (d: Design) => Design, key?: string) => void;

/** Every colour of the design in one place, in the order they are seen: names, rim, backing. */
export function ColorPanel({ design, preview, onChange, onItem }: {
  design: Design;
  preview: Preview | null;
  onChange: Edit;
  onItem: (change: Partial<TextItem>, id: string) => void;
}) {
  const w = useWords();
  const { items, outline, backing, hold } = design;
  const filaments = preview?.summary.colors ?? [];
  return (
    <div className="section">
      {filaments.length > 0 && (
        <p className="filaments">
          {filaments.map((c) => <span key={c.color} className="dot" style={{ background: c.color }} />)} {w.color.filaments(filaments.length)}
        </p>
      )}
      {filaments.length > PRINT.printer.amsSlots && <p className="hint">{w.color.tooMany}</p>}
      {items.map((i, k) => (
        <ColorField key={i.id} label={i.text.trim().split('\n')[0]!.slice(0, 24) || (items.length > 1 ? w.name.numbered(k + 1) : w.name.one)} value={i.color} onChange={(color) => onItem({ color }, i.id)} />
      ))}
      {outline.show && <ColorField label={w.color.rim} value={outline.color} onChange={(color) => onChange((d) => ({ ...d, outline: { ...d.outline, color } }), 'outline:color')} />}
      {hold === 'backing' && <ColorField label={w.color.backing} value={backing.color} onChange={(color) => onChange((d) => ({ ...d, backing: { ...d.backing, color } }), 'backing-color')} />}
    </div>
  );
}
