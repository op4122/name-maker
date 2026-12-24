import { RANGE, type Design } from '../../core/design.ts';
import { useWords } from '../words/language.tsx';
import { Choice, NumberField, Section } from './fields.tsx';

/** What keeps the letters in one piece, and the rim around them. */
export function BackingPanel({ design, onChange }: { design: Design; onChange: (change: (d: Design) => Design, key?: string) => void }) {
  const w = useWords().backing;
  const { backing, bridge, outline } = design;
  const setRim = (change: Partial<Design['outline']>): void => onChange((d) => ({ ...d, outline: { ...d.outline, ...change } }), `outline:${Object.keys(change).join()}`);
  return (
    <>
      <Section title={w.title}>
        <Choice quiet label={w.title} value={design.hold} options={[{ value: 'backing', label: w.backing }, { value: 'bridges', label: w.bridges }, { value: 'none', label: w.none }]} onChange={(hold) => onChange((d) => ({ ...d, hold }))} />
        {design.hold === 'backing' && (
          <>
            <NumberField label={w.margin} value={backing.margin} min={RANGE.backingMargin[0]} max={15} step={0.5} onChange={(margin) => onChange((d) => ({ ...d, backing: { ...d.backing, margin } }), 'margin')} />
            <NumberField label={w.thickness} value={backing.thickness} min={RANGE.backingThickness[0]} max={10} step={0.2} onChange={(thickness) => onChange((d) => ({ ...d, backing: { ...d.backing, thickness } }), 'thickness')} />
          </>
        )}
        {design.hold === 'bridges' && (
          <>
            <NumberField label={w.bridgeWidth} value={bridge.width} min={RANGE.bridgeWidth[0]} max={10} step={0.2} onChange={(width) => onChange((d) => ({ ...d, bridge: { ...d.bridge, width } }), 'bridge-width')} />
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
