import { RANGE, type Design, type TextItem } from '../../core/design.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';
import { useWords } from '../words/language.tsx';
import { Choice, NumberField } from './fields.tsx';
import { FontPicker } from './FontPicker.tsx';
import { EditingChoice, TurnField } from './NamePanel.tsx';

/** How one name is written: its size, its font and its spacing. */
export function FontPanel({ item, design, supports, own, onSelect, onChange, onFont, onUpload }: {
  item: TextItem;
  design: Design;
  /** True if part of the design begins in the air. */
  supports: boolean;
  /** Uploaded fonts. */
  own: UploadedFont[];
  onSelect: (id: string) => void;
  onChange: (change: Partial<TextItem>) => void;
  onFont: (id: string) => void;
  onUpload: (file: File) => void;
}) {
  const w = useWords().font;
  const { items } = design;
  // No further than resting on the highest other name, because beyond that it touches nothing.
  const base = design.hold === 'backing' ? design.backing.thickness : 0;
  const furthest = Math.max(item.start, ...items.filter((i) => i.id !== item.id && i.text.trim() !== '').map((i) => i.start + base + i.height));
  return (
    <>
      <div className="section">
        <EditingChoice item={item} items={items} onSelect={onSelect} />
        <NumberField label={w.size} value={item.size} min={RANGE.size[0]} max={200} step={1} onChange={(size) => onChange({ size })} />
        <NumberField label={w.height} value={item.height} min={RANGE.height[0]} max={30} step={0.2} onChange={(height) => onChange({ height })} />
        {furthest > 0 && (
          <>
            <NumberField label={w.begins} value={item.start} min={0} max={Math.min(RANGE.start[1], Math.round(furthest * 100) / 100)} step={0.2} onChange={(start) => onChange({ start })} />
            <p className="hint">{supports ? w.inAir : w.beginsHint}</p>
          </>
        )}
        <details>
          <summary>{w.spacing}</summary>
          <NumberField label={w.letterSpacing} value={item.letterSpacing} min={-5} max={20} step={0.5} onChange={(letterSpacing) => onChange({ letterSpacing })} />
          <p className="hint">{w.joined}</p>
          <NumberField label={w.lineSpacing} value={item.lineSpacing} min={RANGE.lineSpacing[0]} max={3} step={0.05} unit="×" onChange={(lineSpacing) => onChange({ lineSpacing })} />
          <NumberField label={w.thicken} value={item.thicken} min={0} max={2} step={0.05} onChange={(thicken) => onChange({ thicken })} />
          {items.length < 2 && <TurnField item={item} onChange={onChange} />}
          <Choice label={w.align} value={item.align} options={(['start', 'center', 'end'] as const).map((value) => ({ value, label: w[value] }))} onChange={(align) => onChange({ align })} />
          <Choice label={w.direction} value={item.direction} options={(['auto', 'rtl', 'ltr'] as const).map((value) => ({ value, label: w[value] }))} onChange={(direction) => onChange({ direction })} />
        </details>
      </div>
      <div className="section">
        <FontPicker item={item} own={own} onChange={onFont} onUpload={onUpload} />
      </div>
    </>
  );
}
