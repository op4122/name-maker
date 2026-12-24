import { RANGE, type Design, type Product } from '../../core/design.ts';
import { fontById } from '../../core/fonts/catalog.ts';
import { startOf, startProduct, STARTS, type StartId } from '../../core/products/start.ts';
import type { PreviewItem } from '../../worker/protocol.ts';
import { boxOf, pathOf, shapesOf, type Shape } from './draw.tsx';
import { fontStyle } from './fontFace.ts';
import { Choice, NumberField, Section } from './fields.tsx';
import { useWords } from '../words/language.tsx';

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Outlines scaled to fill an area, on a rim in the colour of the backing. */
function Fitted({ shapes, area, rim }: { shapes: Shape[]; area: Area; rim?: string }) {
  const box = boxOf(shapes);
  if (!box) return null;
  const k = Math.min(area.w / (box.right - box.left), area.h / (box.high - box.low));
  const x = area.x + area.w / 2 - (k * (box.left + box.right)) / 2;
  const y = area.y + area.h / 2 + (k * (box.low + box.high)) / 2;
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})`}>
      {rim && shapes.map((s) => <path key={`${s.id}-rim`} d={pathOf(s)} fill={rim} stroke={rim} strokeWidth={5 / k} strokeLinejoin="round" />)}
      {shapes.map((s) => <path key={s.id} d={pathOf(s)} fill={s.color} fillRule="evenodd" />)}
    </g>
  );
}

const W = 120;
const H = 80;

/** What the names on screen would look like as each product. */
function Tile({ id, design, built }: { id: StartId; design: Design; built: PreviewItem[] }) {
  const start = startProduct(design, id).design;
  const rim = design.backing.color;
  const foot = <rect x="12" y="68" width="96" height="6" rx="1.5" fill={rim} />;
  // Drawn from outlines that are already built. What is new has no outline yet, so it is typed.
  const known = shapesOf(start.items, built, () => ({ x: 0, y: 0, rotation: 0 }));
  const word = (index: number, area: Area, other: string) => {
    const item = start.items[index]!;
    const shape = known.find((s) => s.id === item.id);
    const isInitial = id === 'initial' && index === 0;
    if (shape && !isInitial) return <Fitted shapes={[{ ...shape, color: item.color }]} area={area} rim={rim} />;
    const font = fontById(item.fontId);
    return (
      <text x={area.x + area.w / 2} y={area.y + area.h * 0.8} textAnchor="middle" fontSize={area.h * (isInitial ? 1 : 0.9)} fill={item.color} stroke={rim} strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" style={font && fontStyle(font)}>
        {item.text.trim() || other}
      </text>
    );
  };
  const all = shapesOf(start.items, built);
  switch (id) {
    case 'stand':
      return <>{foot}<Fitted shapes={all} area={{ x: 14, y: 14, w: 92, h: 52 }} rim={rim} /></>;
    case 'two-names':
      return <>{foot}{word(0, { x: 12, y: 7, w: 96, h: 46 }, 'لين')}{word(1, { x: 24, y: 42, w: 72, h: 24 }, 'Leen')}</>;
    case 'initial':
      return <>{foot}{word(0, { x: 20, y: -2, w: 80, h: 78 }, 'A')}{word(1, { x: 22, y: 30, w: 76, h: 26 }, 'Ahmed')}</>;
    case 'keychain':
      return (
        <>
          <circle cx="60" cy="14" r="7.5" fill="none" stroke={rim} strokeWidth="4" />
          <Fitted shapes={all} area={{ x: 16, y: 26, w: 88, h: 44 }} rim={rim} />
        </>
      );
    case 'plain':
      return <Fitted shapes={all} area={{ x: 14, y: 16, w: 92, h: 48 }} rim={rim} />;
  }
}

/** Products to start from. Each one only fills in settings, so everything can still be changed. */
export function ProductPicker({ design, built, onStart }: { design: Design; built: PreviewItem[]; onStart: (id: StartId) => void }) {
  const w = useWords();
  const current = startOf(design);
  return (
    <div className="section">
      <div className="layouts products">
        {STARTS.map((id) => (
          <button key={id} type="button" aria-pressed={id === current} onClick={() => onStart(id)}>
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><Tile id={id} design={design} built={built} /></svg>
            <span>{w.products[id]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Settings of the ring or the foot. Nothing for a plain name. */
export function ProductPanel({ design, onChange }: { design: Design; onChange: (change: (d: Design) => Design, key?: string) => void }) {
  const w = useWords();
  const { kind, ring, foot } = design.product;
  const setRing = (change: Partial<Product['ring']>): void =>
    onChange((d) => ({ ...d, product: { ...d.product, ring: { ...d.product.ring, ...change } } }), `ring:${Object.keys(change).join()}`);
  const setFoot = (change: Partial<Product['foot']>): void =>
    onChange((d) => ({ ...d, product: { ...d.product, foot: { ...d.product.foot, ...change } } }), `foot:${Object.keys(change).join()}`);
  if (kind === 'keychain') {
    return (
      <Section title={w.ring.title}>
        <Choice label={w.ring.from} value={ring.place} sideways options={(['left', 'top', 'right'] as const).map((value) => ({ value, label: w.ring[value] }))} onChange={(place) => setRing({ place })} />
        <NumberField label={w.ring.hole} value={ring.hole} min={RANGE.ringHole[0]} max={12} step={0.5} onChange={(hole) => setRing({ hole })} />
        <NumberField label={w.ring.wall} value={ring.wall} min={RANGE.ringWall[0]} max={6} step={0.2} onChange={(wall) => setRing({ wall })} />
        <p className="hint">{w.ring.hint}</p>
      </Section>
    );
  }
  if (kind === 'stand') {
    return (
      <Section title={w.stand.title}>
        <Choice label={w.stand.on} value={foot.style} options={[{ value: 'plate', label: w.stand.plate }, { value: 'flat', label: w.stand.flat }]} onChange={(style) => setFoot({ style })} />
        {foot.style === 'plate' && (
          <>
            <NumberField label={w.stand.depth} value={foot.depth} min={RANGE.footDepth[0]} max={RANGE.footDepth[1]} step={1} onChange={(depth) => setFoot({ depth })} />
            <NumberField label={w.stand.height} value={foot.thickness} min={RANGE.footThickness[0]} max={10} step={0.5} onChange={(thickness) => setFoot({ thickness })} />
          </>
        )}
        <p className="hint">{w.stand.hint}</p>
      </Section>
    );
  }
  return null;
}
