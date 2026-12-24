import { useImperativeHandle, useRef, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { PRINT } from '../../config/print.ts';
import { MAX_ITEMS, MAX_TEXT, RANGE, type Design, type LayoutId, type TextItem } from '../../core/design.ts';
import { applyFix } from '../../core/fixes.ts';
import { FONTS } from '../../core/fonts/catalog.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';
import type { Layout } from '../../core/layout/suggest.ts';
import { wordOrders } from '../../core/text/order.ts';
import type { Preview } from '../../worker/protocol.ts';
import { Choice, ColorField, NumberField, Section } from './fields.tsx';
import { FontPicker } from './FontPicker.tsx';
import { LayoutPanel } from './LayoutPanel.tsx';
import type { State } from './useMaker.ts';
import { fixText, warningText } from './words.ts';

/** Shows the text in each order it can have. Hidden when there is only one. */
function OrderPicker({ item, onChange }: { item: TextItem; onChange: (change: Partial<TextItem>) => void }) {
  const orders = wordOrders(item.text, item.direction, item.numbers);
  if (!orders) return null;
  return (
    <fieldset className="field choice orders">
      <legend>Word order</legend>
      <div className="segments">
        {orders.options.map(({ direction, numbers, words }, i) => (
          <label key={words.join(' ')}>
            <input type="radio" name="order" aria-label={words.join(', ')} checked={i === orders.used} onChange={() => onChange({ direction, numbers })} />
            <span dir="ltr">{words.map((w, k) => <bdi key={k}>{w}</bdi>)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function TextPanel({ item, items, follows, fonts, preview, onSelect, onAdd, onRemove, onText, onChange, onFont, onUpload, onPlace, ref }: {
  item: TextItem;
  items: TextItem[];
  follows: LayoutId | null;
  /** Uploaded fonts. */
  fonts: UploadedFont[];
  preview: Preview | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: () => void;
  onText: (text: string) => void;
  onChange: (change: Partial<TextItem>) => void;
  onFont: (id: string) => void;
  onUpload: (file: File) => void;
  onPlace: (layout: Layout) => void;
  ref: Ref<{ focus: () => void }>;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => ({ focus: () => box.current?.focus() }));
  const several = items.length > 1;
  const turn = <NumberField label="Turn" value={item.rotation} min={RANGE.rotation[0]} max={RANGE.rotation[1]} step={1} unit="°" onChange={(rotation) => onChange({ rotation })} />;
  return (
    <>
      <Section title="Text">
        {several && (
          <Choice label="Editing" value={item.id} options={items.map((i) => ({ value: i.id, label: i.text.trim().slice(0, 16) || 'Empty' }))} onChange={onSelect} />
        )}
        <textarea ref={box} aria-label="Text" dir="auto" rows={2} maxLength={MAX_TEXT} value={item.text} onChange={(e) => onText(e.target.value)} />
        <div className="pair">
          <button
            type="button"
            disabled={items.length >= MAX_ITEMS}
            onClick={() => {
              // Shown before the focus moves, so phones open the keyboard for the new text.
              flushSync(onAdd);
              box.current?.focus();
            }}
          >
            Add text
          </button>
          {several && <button type="button" onClick={onRemove}>Remove this text</button>}
        </div>
        <OrderPicker item={item} onChange={onChange} />
        <NumberField label="Font size" value={item.size} min={RANGE.size[0]} max={200} step={1} onChange={(size) => onChange({ size })} />
        <NumberField label="Height" value={item.height} min={RANGE.height[0]} max={30} step={0.2} onChange={(height) => onChange({ height })} />
        <ColorField label="Letter colour" value={item.color} onChange={(color) => onChange({ color })} />
      </Section>
      <LayoutPanel layouts={preview?.layouts ?? []} follows={follows} items={items} built={preview?.items ?? []} onPlace={onPlace} />
      {several && (
        <Section title="Position">
          <NumberField label="Across" value={item.x} min={-150} max={150} step={0.5} onChange={(x) => onChange({ x })} />
          <NumberField label="Up" value={item.y} min={-150} max={150} step={0.5} onChange={(y) => onChange({ y })} />
          {turn}
        </Section>
      )}
      <Section title="Font">
        <FontPicker item={item} own={fonts} onChange={onFont} onUpload={onUpload} />
      </Section>
      <details className="section">
        <summary>Spacing and direction</summary>
        <NumberField label="Letter spacing" value={item.letterSpacing} min={-5} max={20} step={0.5} onChange={(letterSpacing) => onChange({ letterSpacing })} />
        <p className="hint">Arabic letters that join stay joined.</p>
        <NumberField label="Line spacing" value={item.lineSpacing} min={RANGE.lineSpacing[0]} max={3} step={0.05} unit="×" onChange={(lineSpacing) => onChange({ lineSpacing })} />
        <NumberField label="Extra thickness" value={item.thicken} min={0} max={2} step={0.05} onChange={(thicken) => onChange({ thicken })} />
        {!several && turn}
        <Choice label="Line up" value={item.align} options={[{ value: 'start', label: 'Start' }, { value: 'center', label: 'Centre' }, { value: 'end', label: 'End' }]} onChange={(align) => onChange({ align })} />
        <Choice label="Direction" value={item.direction} options={[{ value: 'auto', label: 'Automatic' }, { value: 'rtl', label: 'Right to left' }, { value: 'ltr', label: 'Left to right' }]} onChange={(direction) => onChange({ direction })} />
      </details>
    </>
  );
}

export function ChecksPanel({ design, preview, state, onFix, onPoint }: {
  design: Design;
  preview: Preview | null;
  state: State;
  onFix: (change: (d: Design) => Design) => void;
  onPoint: (index: number | null) => void;
}) {
  const warnings = preview?.warnings ?? [];
  const empty = !preview || preview.parts.length === 0;
  return (
    <Section title="Checks" anchor="checks">
      <div aria-live="polite">
        {warnings.length === 0 && <p className="hint">{empty ? 'Problems will show here.' : 'No problems found. Not yet proven on a real print.'}</p>}
        <ul className="warnings">
          {warnings.map((w, i) => {
            const item = design.items.find((x) => x.id === w.itemId);
            const { title, detail } = warningText(w, [...FONTS, ...design.fonts].find((f) => f.id === item?.fontId)?.name ?? 'This font', item?.text.trim().split('\n')[0]!.slice(0, 20) ?? '');
            return (
              <li key={`${w.kind}-${w.itemId}-${i}`} className={w.level} onPointerEnter={() => onPoint(i)} onPointerLeave={() => onPoint(null)}>
                <strong>{title}</strong>
                <p>{detail}</p>
                {w.fixes.map((fix) => (
                  <button key={fixText(fix)} type="button" disabled={state === 'working'} onClick={() => { onPoint(null); onFix((d) => applyFix(d, fix)); }}>
                    {fixText(fix)}
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      </div>
    </Section>
  );
}

export function OutlinePanel({ design, onChange }: { design: Design; onChange: (change: (d: Design) => Design, key?: string) => void }) {
  const { outline } = design;
  const set = (change: Partial<Design['outline']>): void => onChange((d) => ({ ...d, outline: { ...d.outline, ...change } }), `outline:${Object.keys(change).join()}`);
  return (
    <Section title="Outline">
      <Choice label="Rim around the letters" value={outline.show ? 'on' : 'off'} options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]} onChange={(v) => set({ show: v === 'on' })} />
      {outline.show && (
        <>
          <NumberField label="Rim width" value={outline.margin} min={RANGE.outlineMargin[0]} max={5} step={0.2} onChange={(margin) => set({ margin })} />
          <NumberField label="Rim height" value={outline.height} min={RANGE.outlineHeight[0]} max={10} step={0.2} onChange={(height) => set({ height })} />
          <ColorField label="Rim colour" value={outline.color} onChange={(color) => set({ color })} />
        </>
      )}
    </Section>
  );
}

export function HoldPanel({ design, onChange }: { design: Design; onChange: (change: (d: Design) => Design, key?: string) => void }) {
  const { backing, bridge } = design;
  return (
    <Section title="Hold letters together">
      <Choice
        label="With"
        value={design.hold}
        options={[{ value: 'backing', label: 'Backing' }, { value: 'bridges', label: 'Bridges' }, { value: 'none', label: 'Nothing' }]}
        onChange={(hold) => onChange((d) => ({ ...d, hold }))}
      />
      {design.hold === 'backing' && (
        <>
          <NumberField label="Edge" value={backing.margin} min={RANGE.backingMargin[0]} max={15} step={0.5} onChange={(margin) => onChange((d) => ({ ...d, backing: { ...d.backing, margin } }), 'margin')} />
          <NumberField label="Thickness" value={backing.thickness} min={RANGE.backingThickness[0]} max={10} step={0.2} onChange={(thickness) => onChange((d) => ({ ...d, backing: { ...d.backing, thickness } }), 'thickness')} />
          <ColorField label="Backing colour" value={backing.color} onChange={(color) => onChange((d) => ({ ...d, backing: { ...d.backing, color } }), 'backing-color')} />
        </>
      )}
      {design.hold === 'bridges' && (
        <>
          <NumberField label="Bridge width" value={bridge.width} min={RANGE.bridgeWidth[0]} max={10} step={0.2} onChange={(width) => onChange((d) => ({ ...d, bridge: { ...d.bridge, width } }), 'bridge-width')} />
          <NumberField label="Bridge height" value={Math.round(bridge.heightRatio * 100)} min={RANGE.bridgeHeightRatio[0] * 100} max={100} step={5} unit="%" onChange={(p) => onChange((d) => ({ ...d, bridge: { ...d.bridge, heightRatio: p / 100 } }), 'bridge-height')} />
        </>
      )}
    </Section>
  );
}

export function SummaryPanel({ preview }: { preview: Preview | null }) {
  if (!preview || preview.parts.length === 0) return null;
  const { volumeCm3, colors, changeAt, checkNozzles, settings } = preview.summary;
  return (
    <Section title="Print summary">
      <dl className="summary">
        <dt>Volume</dt>
        <dd>{volumeCm3.toFixed(1)} cm³</dd>
        <dt>Colours</dt>
        <dd>{colors.map((c) => <span key={c.color} className="dot" style={{ background: c.color }} title={c.name} />)} {colors.length}</dd>
        <dt>Layers</dt>
        <dd>{settings.layerHeight} mm with a {settings.nozzle} mm nozzle</dd>
        <dt>Walls and fill</dt>
        <dd>{settings.walls} walls, {settings.infill}% fill</dd>
        <dt>Supports</dt>
        <dd>None needed</dd>
      </dl>
      {checkNozzles && (
        <p className="hint">
          Too wide for both nozzles: the second one cannot reach the left {PRINT.printer.bothNozzles.fromX} mm of the bed. Check which nozzle prints each colour in Bambu Studio.
        </p>
      )}
      {changeAt !== null && <p className="hint">One filament change at {changeAt} mm gives both colours.</p>}
      <p className="hint">Suggested starting points for the {PRINT.printer.name}. Test them on your printer.</p>
    </Section>
  );
}
