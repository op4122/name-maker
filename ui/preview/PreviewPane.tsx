import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type ReactNode, type Ref } from 'react';
import type { TextItem } from '../../core/design.ts';
import type { Preview, PreviewItem } from '../../worker/protocol.ts';
import type { State } from '../maker/useMaker.ts';
import { useWords } from '../words/language.tsx';
import { grabbed, inBox, itemAt, toBed, type Grab, type Point } from './grab.ts';
import { Stage, type DimensionLabel } from './stage.ts';

export interface PreviewHandle {
  picture: (width?: number, height?: number) => Promise<Blob>;
  /** Frames the whole model again at its next build. */
  follow: () => void;
}

interface Props {
  preview: Preview | null;
  state: State;
  highlighted: number | null;
  items: TextItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onEdit: (change: Partial<TextItem>, id: string, key: string) => void;
  /** Opens the list of checks. */
  onProblems: () => void;
  /** Buttons shown in the corner of the view. */
  children: ReactNode;
  ref: Ref<PreviewHandle>;
}

interface Drag extends Grab {
  pointer: number;
  /** The height above the bed where the pointer holds on. */
  level: number;
  screen: Point;
  key: string;
  moving: boolean;
}
/** A press that moves less than this is a click. */
const CLICK = 4;
/** How near a miss still picks a name, in pixels. */
const REACH = 9;
let drags = 0;

export function PreviewPane({ preview, state, highlighted, items, selectedId, onSelect, onEdit, onProblems, children, ref }: Props) {
  const w = useWords();
  const host = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const drag = useRef<Drag | null>(null);
  const [labels, setLabels] = useState<DimensionLabel[]>([]);
  const [unsupported, setUnsupported] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  /** A single name shows its handles only after a click, so they never clutter the picture. */
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    try {
      stage.current = new Stage(host.current!);
      stage.current.onLabels = setLabels;
    } catch (e) {
      console.error(e);
      setUnsupported(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);
  useEffect(() => {
    if (preview) stage.current?.show(preview);
  }, [preview]);
  useEffect(() => stage.current?.highlight(highlighted), [highlighted, preview]);
  useImperativeHandle(ref, () => ({
    picture: (width, height) => (stage.current ? stage.current.picture(width, height) : Promise.reject(new Error('No 3D view'))),
    follow: () => stage.current?.follow(),
  }));

  const built = preview?.items ?? [];
  const several = items.length > 1;

  const onBed = (e: PointerEvent, z: number): Point | null => {
    const box = area.current!.getBoundingClientRect();
    return stage.current?.toLevel(e.clientX - box.left, e.clientY - box.top, z) ?? null;
  };
  const under = (e: PointerEvent): string | null => {
    const [a, b] = [stage.current?.toScreen(0, 0, 0), stage.current?.toScreen(10, 0, 0)];
    if (!a || !b) return null;
    const mmPerPixel = 10 / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const hit = itemAt(built, items, (z) => onBed(e, z), REACH * mmPerPixel);
    if (hit) return hit;
    // The space between the letters of the chosen name also holds it.
    const b0 = several ? built.find((p) => p.id === selectedId) : undefined;
    const item = items.find((i) => i.id === selectedId);
    const p = b0 && onBed(e, b0.top);
    return b0 && item && p && inBox(b0, item, p) ? selectedId : null;
  };

  const take = (e: PointerEvent, kind: Grab['kind'], id: string): void => {
    const start = items.find((i) => i.id === id);
    const level = built.find((b) => b.id === id)?.top;
    const from = level === undefined ? null : onBed(e, level);
    if (!start || level === undefined || !from) return;
    drag.current = { kind, start, from, level, pointer: e.pointerId, screen: { x: e.clientX, y: e.clientY }, key: `hold:${++drags}`, moving: false };
    area.current!.setPointerCapture(e.pointerId);
  };
  const press = (e: PointerEvent): void => {
    if (drag.current) return e.stopPropagation();
    if (e.button !== 0) return;
    const id = under(e);
    setPicked(id !== null);
    if (!id) return;
    onSelect(id);
    // A single name stays where it is, so dragging it turns the view as usual.
    if (!several) return;
    e.stopPropagation();
    take(e, 'move', id);
  };
  const move = (e: PointerEvent): void => {
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'mouse' && e.buttons === 0) setOver(under(e) !== null);
      return;
    }
    if (e.pointerId !== d.pointer) return;
    if (!d.moving && Math.hypot(e.clientX - d.screen.x, e.clientY - d.screen.y) < CLICK) return;
    if (!d.moving) {
      d.moving = true;
      stage.current?.hold();
      setDragging(true);
    }
    const to = onBed(e, d.level);
    if (to) onEdit(grabbed(d, to), d.start.id, d.key);
  };
  const release = (e: PointerEvent): void => {
    if (drag.current?.pointer !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const chosen = several || picked ? built.find((b) => b.id === selectedId) : undefined;
  const chosenItem = items.find((i) => i.id === selectedId);
  const size = preview?.summary.size;
  const problems = preview?.warnings.length ?? 0;
  const serious = preview?.warnings.some((x) => x.level === 'error') ?? false;
  const empty = preview !== null && preview.parts.length === 0;
  return (
    <section className="stage" aria-label={w.stage.title} data-state={state} aria-busy={state !== 'ready'}>
      <div
        ref={area}
        className={`canvas ${over ? (several ? 'can-move' : 'can-pick') : ''}`}
        onPointerDownCapture={(e) => {
          if (host.current!.contains(e.target as Node)) press(e);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="canvas" ref={host} />
        {stage.current && chosen && chosenItem && !empty && (
          <Handles stage={stage.current} built={chosen} item={chosenItem} onTake={(e, kind) => take(e, kind, chosen.id)} />
        )}
      </div>
      <div className="dimensions" aria-hidden="true">
        {!empty && !dragging && labels.map((l, i) => <span key={i} style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, ${l.side === 'above' ? '-110%' : '10%'})` }}>{`${l.length.toFixed(1)} ${w.mm}`}</span>)}
      </div>
      {state === 'loading' && <p className="stage-note">{w.stage.loading}</p>}
      {empty && state !== 'loading' && <p className="stage-note">{w.stage.empty}</p>}
      {unsupported && <p className="stage-note">{w.stage.unsupported}</p>}
      {!empty && size && (
        <p className="size" data-testid="size">{`${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} ${w.mm}`}</p>
      )}
      {problems > 0 && (
        <button type="button" className={serious ? 'problems serious' : 'problems'} onClick={onProblems}>{w.stage.problems(problems)}</button>
      )}
      <div className="corner">{children}</div>
      <div className="views">
        {preview?.floor != null && <button type="button" onClick={() => stage.current?.fit('standing')}>{w.stage.views.standing}</button>}
        <button type="button" onClick={() => stage.current?.fit('angle')}>{w.stage.views.angle}</button>
        <button type="button" onClick={() => stage.current?.fit('top')}>{w.stage.views.top}</button>
      </div>
    </section>
  );
}

/**
 * The frame around the chosen name, with a handle to turn it and one to resize it. The number
 * fields do the same for keyboards. After a change the outline shows at once, until the solid catches up.
 */
function Handles({ stage, built, item, onTake }: {
  stage: Stage;
  built: PreviewItem;
  item: TextItem;
  onTake: (e: PointerEvent, kind: Grab['kind']) => void;
}) {
  const ahead = built.x !== item.x || built.y !== item.y || built.rotation !== item.rotation || built.size !== item.size;
  const onScreen = (p: Point): Point => {
    const { x, y } = toBed(p, item, built.size);
    return stage.toScreen(x, y, built.top);
  };
  const { minX, maxX, minY, maxY } = built.box;
  const air = (1.5 * built.size) / item.size;
  const [left, right, bottom, top] = [minX - air, maxX + air, minY - air, maxY + air];
  const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }].map(onScreen);
  const edge = onScreen({ x: (left + right) / 2, y: top });
  const middle = onScreen({ x: (left + right) / 2, y: (top + bottom) / 2 });
  const length = Math.max(1, Math.hypot(edge.x - middle.x, edge.y - middle.y));
  const turn = { x: edge.x + ((edge.x - middle.x) / length) * 28, y: edge.y + ((edge.y - middle.y) / length) * 28 };
  const at = (p: Point): string => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const handle = (kind: 'turn' | 'size', p: Point) => (
    <span
      className={`handle handle-${kind}`}
      data-testid={`handle-${kind}`}
      style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
      onPointerDown={(e) => {
        if (e.button === 0) onTake(e, kind);
      }}
    />
  );
  return (
    <div className="handles" aria-hidden="true">
      <svg>
        {ahead && <path className="ghost" fill={item.color} d={built.paths.map((path) => `M${path.map((p) => at(onScreen(p))).join('L')}Z`).join('')} />}
        <line x1={edge.x} y1={edge.y} x2={turn.x} y2={turn.y} />
        <polygon data-testid="selection" points={corners.map(at).join(' ')} />
      </svg>
      {handle('turn', turn)}
      {handle('size', corners[2]!)}
    </div>
  );
}
