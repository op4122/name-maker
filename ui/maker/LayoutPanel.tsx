import type { LayoutId, TextItem } from '../../core/design.ts';
import type { Layout } from '../../core/layout/suggest.ts';
import type { PreviewItem } from '../../worker/protocol.ts';
import { boxOf, pathOf, shapesOf } from './draw.tsx';
import { Section } from './fields.tsx';
import { LAYOUT_NAME } from './words.ts';

/** A small drawing of the names as a layout would place them. */
function Drawing({ layout, items, built }: { layout: Layout; items: TextItem[]; built: PreviewItem[] }) {
  const shapes = shapesOf(items, built, (i) => layout.placements.find((p) => p.itemId === i.id));
  const box = boxOf(shapes);
  if (!box) return null;
  return (
    <svg viewBox={`${box.left} ${-box.high} ${box.right - box.left} ${box.high - box.low}`} aria-hidden="true">
      {shapes.map((s) => <path key={s.id} fill={s.color} fillRule="evenodd" d={pathOf(s)} />)}
    </svg>
  );
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;

export function LayoutPanel({ layouts, follows, items, built, onPlace }: {
  layouts: Layout[];
  /** The layout that the design keeps following. */
  follows: LayoutId | null;
  items: TextItem[];
  built: PreviewItem[];
  onPlace: (layout: Layout) => void;
}) {
  if (items.length < 2 || layouts.length === 0) return null;
  const inUse = (layout: Layout): boolean =>
    follows ? layout.id === follows : layout.placements.every((p) => {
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
      <p className="hint">Start from one of these, then drag, turn or resize a name on the model. Until you do, new names are arranged the same way.</p>
    </Section>
  );
}
