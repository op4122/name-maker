import type { TextItem } from '../../core/design.ts';
import type { Layout } from '../../core/layout/suggest.ts';
import type { PreviewItem } from '../../worker/protocol.ts';
import { toBed } from '../preview/grab.ts';
import { Section } from './fields.tsx';
import { LAYOUT_NAME } from './words.ts';

/** A small drawing of the names as a layout would place them. */
function Drawing({ layout, items, built }: { layout: Layout; items: TextItem[]; built: PreviewItem[] }) {
  const shapes = layout.placements.flatMap((to) => {
    const item = items.find((i) => i.id === to.itemId);
    const b = built.find((p) => p.id === to.itemId);
    if (!item || !b) return [];
    return [{ id: to.itemId, color: item.color, paths: b.paths.map((path) => path.map((p) => toBed(p, { ...to, size: item.size }, b.size))) }];
  });
  const all = shapes.flatMap((s) => s.paths.flat());
  if (all.length === 0) return null;
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of all) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return (
    <svg viewBox={`${left} ${-high} ${right - left} ${high - low}`} aria-hidden="true">
      {shapes.map((s) => (
        <path key={s.id} fill={s.color} fillRule="evenodd" d={s.paths.map((path) => `M${path.map((p) => `${p.x.toFixed(1)} ${(-p.y).toFixed(1)}`).join('L')}Z`).join('')} />
      ))}
    </svg>
  );
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;

export function LayoutPanel({ layouts, items, built, onPlace }: {
  layouts: Layout[];
  items: TextItem[];
  built: PreviewItem[];
  onPlace: (layout: Layout) => void;
}) {
  if (items.length < 2 || layouts.length === 0) return null;
  const inUse = (layout: Layout): boolean =>
    layout.placements.every((p) => {
      const i = items.find((x) => x.id === p.itemId);
      return i && near(i.x, p.x) && near(i.y, p.y) && near(i.rotation, p.rotation) && near(i.height, p.height);
    });
  return (
    <Section title="Layout">
      <div className="layouts">
        {layouts.map((layout) => (
          <button key={layout.id} type="button" aria-pressed={inUse(layout)} onClick={() => onPlace(layout)}>
            <Drawing layout={layout} items={items} built={built} />
            <span>{LAYOUT_NAME[layout.id]}</span>
          </button>
        ))}
      </div>
      <p className="hint">Start from one of these, then drag, turn or resize a name on the model.</p>
    </Section>
  );
}
