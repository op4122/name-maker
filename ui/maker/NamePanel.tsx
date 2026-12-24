import { useImperativeHandle, useRef, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { MAX_ITEMS, MAX_TEXT, RANGE, type LayoutId, type TextItem } from '../../core/design.ts';
import type { Layout } from '../../core/layout/suggest.ts';
import { wordOrders } from '../../core/text/order.ts';
import type { Preview } from '../../worker/protocol.ts';
import { useWords } from '../words/language.tsx';
import { Choice, NumberField } from './fields.tsx';
import { LayoutPanel } from './LayoutPanel.tsx';

/** Shows the text in each order it can have. Hidden when there is only one. */
function OrderPicker({ item, onChange }: { item: TextItem; onChange: (change: Partial<TextItem>) => void }) {
  const w = useWords();
  const orders = wordOrders(item.text, item.direction, item.numbers);
  if (!orders) return null;
  return (
    <fieldset className="field choice orders">
      <legend>{w.name.order}</legend>
      <div className="segments">
        {orders.options.map(({ direction, numbers, words }, i) => (
          <label key={words.join(' ')}>
            <input type="radio" name="order" aria-label={words.join(', ')} checked={i === orders.used} onChange={() => onChange({ direction, numbers })} />
            <span dir="ltr">{words.map((word, k) => <bdi key={k}>{word}</bdi>)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Which name the settings below belong to. Hidden when there is only one. */
export function EditingChoice({ item, items, onSelect }: { item: TextItem; items: TextItem[]; onSelect: (id: string) => void }) {
  const w = useWords();
  if (items.length < 2) return null;
  return <Choice label={w.name.editing} value={item.id} options={items.map((i) => ({ value: i.id, label: i.text.trim().slice(0, 16) || w.name.empty }))} onChange={onSelect} />;
}

export function TurnField({ item, onChange }: { item: TextItem; onChange: (change: Partial<TextItem>) => void }) {
  const w = useWords();
  return <NumberField label={w.name.turn} value={item.rotation} min={RANGE.rotation[0]} max={RANGE.rotation[1]} step={1} unit="°" sideways onChange={(rotation) => onChange({ rotation })} />;
}

/** A field for every name, so all of them can be read and typed over at a glance. */
export function NamePanel({ item, items, follows, preview, onSelect, onAdd, onRemove, onText, onChange, onPlace, ref }: {
  item: TextItem;
  items: TextItem[];
  follows: LayoutId | null;
  preview: Preview | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onText: (id: string, text: string) => void;
  onChange: (change: Partial<TextItem>) => void;
  onPlace: (layout: Layout) => void;
  ref: Ref<{ focus: () => void }>;
}) {
  const w = useWords();
  const list = useRef<HTMLDivElement>(null);
  const focus = (): void => list.current?.querySelector<HTMLElement>('.chosen textarea')?.focus();
  useImperativeHandle(ref, () => ({ focus }));
  const several = items.length > 1;
  const title = (k: number): string => {
    if (!several) return w.name.one;
    // The big letter follows the name by itself, so it is plain which of the two to type in.
    if (follows === 'across' && items.length === 2) return k === 0 ? w.name.initial : w.name.one;
    return w.name.numbered(k + 1);
  };
  return (
    <>
      <div className="section" ref={list}>
        {items.map((i, k) => (
          <div key={i.id} className={i.id === item.id ? 'name-field chosen' : 'name-field'}>
            <label htmlFor={`name-${i.id}`}>{title(k)}</label>
            <textarea
              id={`name-${i.id}`}
              dir="auto"
              rows={Math.max(several ? 1 : 2, i.text.split('\n').length)}
              maxLength={MAX_TEXT}
              value={i.text}
              spellCheck={false}
              autoComplete="off"
              onFocus={() => onSelect(i.id)}
              onChange={(e) => onText(i.id, e.target.value)}
            />
            {several && (
              <button type="button" className="quiet" aria-label={w.name.remove(title(k))} title={w.name.remove(title(k))} onClick={() => onRemove(i.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          disabled={items.length >= MAX_ITEMS}
          onClick={() => {
            // Shown before the focus moves, so phones open the keyboard for the new text.
            flushSync(onAdd);
            focus();
          }}
        >
          {w.name.add}
        </button>
        <OrderPicker item={item} onChange={onChange} />
      </div>
      <LayoutPanel layouts={preview?.layouts ?? []} follows={follows} items={items} built={preview?.items ?? []} onPlace={onPlace} />
      {several && (
        <details className="section">
          <summary>{w.name.position}</summary>
          <EditingChoice item={item} items={items} onSelect={onSelect} />
          <NumberField label={w.name.across} value={item.x} min={-150} max={150} step={0.5} sideways onChange={(x) => onChange({ x })} />
          <NumberField label={w.name.up} value={item.y} min={-150} max={150} step={0.5} onChange={(y) => onChange({ y })} />
          <TurnField item={item} onChange={onChange} />
        </details>
      )}
    </>
  );
}
