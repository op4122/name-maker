import { useId, useState, type ReactNode } from 'react';
import { useWords } from '../words/language.tsx';
import { readNumber, stepped } from './number.ts';

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Left and right on the model. The slider then never swaps its ends, whatever the language. */
  sideways?: boolean;
  onChange: (value: number) => void;
}

/** A slider for exploring and a box for exact values. */
export function NumberField({ label, value, min, max, step, unit, sideways, onChange }: NumberFieldProps) {
  const w = useWords();
  const id = useId();
  // While typing, the box may hold something unfinished such as "4." or nothing. It counts only
  // for the value it was typed for, so an undo or a drag on the model shows at once.
  const [draft, setDraft] = useState<{ text: string; value: number } | null>(null);
  const typed = draft?.value === value ? draft.text : null;
  const commit = (text: string): void => {
    const n = readNumber(text);
    if (n !== null) onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <div className="field number">
      <label htmlFor={id}>{label}</label>
      <input type="range" dir={sideways ? 'ltr' : undefined} aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="box">
        <input
          id={id}
          // A number field refuses the digits of an Arabic keyboard, so this one reads them itself.
          type="text"
          role="spinbutton"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          dir="ltr"
          // The number pad of an iPhone has no minus.
          inputMode={min < 0 ? 'text' : 'decimal'}
          autoComplete="off"
          value={typed ?? value}
          onChange={(e) => {
            const text = e.target.value;
            const n = readNumber(text);
            const allowed = n !== null && n >= min && n <= max;
            setDraft({ text, value: allowed ? n : value });
            if (allowed) commit(text);
          }}
          onKeyDown={(e) => {
            const way = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
            if (way === 0) return;
            e.preventDefault();
            setDraft(null);
            onChange(stepped(value, way * step, [min, max]));
          }}
          onBlur={(e) => {
            if (typed !== null) commit(e.target.value);
            setDraft(null);
          }}
        />
        <span aria-hidden="true">{unit ?? w.mm}</span>
      </span>
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  /** Left and right on the model, so the options keep that order in every language. */
  sideways?: boolean;
  /** Set when the heading above already says it. Screen readers still hear the label. */
  quiet?: boolean;
  onChange: (value: T) => void;
}

export function Choice<T extends string>({ label, value, options, sideways, quiet, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="field choice">
      <legend className={quiet ? 'unseen' : undefined}>{label}</legend>
      <div className="segments" dir={sideways ? 'ltr' : undefined}>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Colours that filament commonly comes in, in the order of their names. */
const FILAMENTS = ['#FFFFFF', '#F4EFE6', '#D9A441', '#E9722E', '#C62F3B', '#E58FA6', '#6B4FA0', '#1F4E5F', '#2C6FBB', '#3F8F5B', '#8A9099', '#1B1B1F'];

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const w = useWords();
  const name = useId();
  const known = FILAMENTS.includes(value);
  return (
    <fieldset className="field color">
      <legend dir="auto">{label}</legend>
      <div className="swatches">
        {FILAMENTS.map((color, i) => (
          <label key={color} title={w.color.names[i]}>
            <input type="radio" name={name} checked={value === color} onChange={() => onChange(color)} aria-label={w.color.names[i]} />
            <span style={{ background: color }} />
          </label>
        ))}
        <label className={known ? 'custom' : 'custom chosen'} title={w.color.otherTitle}>
          <input type="color" aria-label={w.color.other(label)} value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} />
          <span style={known ? undefined : { background: value }} />
        </label>
      </div>
    </fieldset>
  );
}

export function Section({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`section ${className}`}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
