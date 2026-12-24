import { backedBy, RANGE, type Design } from '../../core/design.ts';
import { useWords } from '../words/language.tsx';
import { Choice, NumberField, Section } from './fields.tsx';

/** Which names the backing goes behind. Hidden when there is only one. */
function BehindNames({ design, onChange }: { design: Design; onChange: (backed: Set<string>) => void }) {
  const w = useWords().backing;
  const names = design.items.filter((i) => i.text.trim() !== '');
  if (names.length < 2) return null;
  const backed = backedBy(design);
  const toggle = (id: string): void => {
    const rest = names.map((i) => i.id).filter((i) => (i === id ? !backed.has(i) : backed.has(i)));
    // A backing has to be behind something, so the last one passes it on to the others.
    onChange(new Set(rest.length > 0 ? rest : names.map((i) => i.id).filter((i) => i !== id)));
  };
  return (
    <fieldset className="field choice">
      <legend>{w.behind}</legend>
      <div className="letters names">
        {names.map((i) => <button key={i.id} type="button" dir="auto" aria-pressed={backed.has(i.id)} onClick={() => toggle(i.id)}>{i.text.trim().slice(0, 16)}</button>)}
      </div>
      <p className="hint">{w.behindHint}</p>
    </fieldset>
  );
}

/** What keeps the letters in one piece, and the rim around them. */
export function BackingPanel({ design, onChange }: { design: Design; onChange: (change: (d: Design) => Design, key?: string) => void }) {
  const w = useWords().backing;
  const { backing, bridge, outline } = design;
  const backed = backedBy(design);
  const someBare = design.hold === 'backing' && design.items.some((i) => i.text.trim() !== '' && !backed.has(i.id));
  const bridgeWidth = <NumberField label={w.bridgeWidth} value={bridge.width} min={RANGE.bridgeWidth[0]} max={10} step={0.2} onChange={(width) => onChange((d) => ({ ...d, bridge: { ...d.bridge, width } }), 'bridge-width')} />;
  const setRim = (change: Partial<Design['outline']>): void => onChange((d) => ({ ...d, outline: { ...d.outline, ...change } }), `outline:${Object.keys(change).join()}`);
  return (
    <>
      <Section title={w.title}>
        <Choice quiet label={w.title} value={design.hold} options={[{ value: 'backing', label: w.backing }, { value: 'bridges', label: w.bridges }, { value: 'none', label: w.none }]} onChange={(hold) => onChange((d) => ({ ...d, hold }))} />
        {design.hold === 'backing' && (
          <>
            <BehindNames design={design} onChange={(ids) => onChange((d) => ({ ...d, items: d.items.map((i) => (i.text.trim() === '' ? i : { ...i, backed: ids.has(i.id) })) }))} />
            <NumberField label={w.margin} value={backing.margin} min={RANGE.backingMargin[0]} max={15} step={0.5} onChange={(margin) => onChange((d) => ({ ...d, backing: { ...d.backing, margin } }), 'margin')} />
            <NumberField label={w.thickness} value={backing.thickness} min={RANGE.backingThickness[0]} max={10} step={0.2} onChange={(thickness) => onChange((d) => ({ ...d, backing: { ...d.backing, thickness } }), 'thickness')} />
            {someBare && bridgeWidth}
          </>
        )}
        {design.hold === 'bridges' && (
          <>
            {bridgeWidth}
            <NumberField label={w.bridgeHeight} value={Math.round(bridge.heightRatio * 100)} min={RANGE.bridgeHeightRatio[0] * 100} max={100} step={5} unit="%" onChange={(p) => onChange((d) => ({ ...d, bridge: { ...d.bridge, heightRatio: p / 100 } }), 'bridge-height')} />
          </>
        )}
      </Section>
      <Section title={w.rim}>
        <Choice quiet label={w.rim} value={outline.show ? 'on' : 'off'} options={[{ value: 'off', label: w.off }, { value: 'on', label: w.on }]} onChange={(v) => setRim({ show: v === 'on' })} />
        {outline.show && (
          <>
            <NumberField label={w.rimWidth} value={outline.margin} min={RANGE.outlineMargin[0]} max={5} step={0.2} onChange={(margin) => setRim({ margin })} />
            <NumberField label={w.rimHeight} value={outline.height} min={RANGE.outlineHeight[0]} max={10} step={0.2} onChange={(height) => setRim({ height })} />
          </>
        )}
      </Section>
    </>
  );
}
