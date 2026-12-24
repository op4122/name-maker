import { useId, useState, type ReactNode } from 'react';

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}

/** A slider for exploring and a box for exact values. */
export function NumberField({ label, value, min, max, step, unit = 'mm', onChange }: NumberFieldProps) {
  const id = useId();
  // While typing, the box may hold something unfinished such as "4." or nothing. It counts only
  // for the value it was typed for, so an undo or a drag on the model shows at once.
  const [draft, setDraft] = useState<{ text: string; value: number } | null>(null);
  const typed = draft?.value === value ? draft.text : null;
  const commit = (text: string): void => {
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <div className="field number">
      <label htmlFor={id}>{label}</label>
      <input type="range" aria-label={`${label} slider`} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="box">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={typed ?? value}
          onChange={(e) => {
            const text = e.target.value;
            const n = Number(text);
            const allowed = text.trim() !== '' && n >= min && n <= max;
            setDraft({ text, value: allowed ? n : value });
            if (allowed) commit(text);
          }}
          onBlur={(e) => {
            if (typed !== null) commit(e.target.value);
            setDraft(null);
          }}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
    </div>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset className="field choice">
      <legend>{label}</legend>
      <div className="segments">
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

/** Colours that filament commonly comes in. */
const FILAMENTS = [
  ['#FFFFFF', 'White'], ['#F4EFE6', 'Ivory'], ['#D9A441', 'Gold'], ['#E9722E', 'Orange'], ['#C62F3B', 'Red'], ['#E58FA6', 'Pink'],
  ['#6B4FA0', 'Purple'], ['#1F4E5F', 'Petrol'], ['#2C6FBB', 'Blue'], ['#3F8F5B', 'Green'], ['#8A9099', 'Grey'], ['#1B1B1F', 'Black'],
] as const;

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const name = useId();
  const known = FILAMENTS.some(([c]) => c === value);
  return (
    <fieldset className="field color">
      <legend>{label}</legend>
      <div className="swatches">
        {FILAMENTS.map(([color, title]) => (
          <label key={color} title={title}>
            <input type="radio" name={name} checked={value === color} onChange={() => onChange(color)} aria-label={title} />
            <span style={{ background: color }} />
          </label>
        ))}
        <label className={known ? 'custom' : 'custom chosen'} title="Another colour">
          <input type="color" aria-label={`Another ${label.toLowerCase()}`} value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} />
          <span style={known ? undefined : { background: value }} />
        </label>
      </div>
    </fieldset>
  );
}

export function Section({ title, anchor, className = '', children }: { title: string; anchor?: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section id={anchor} aria-labelledby={id} className={`section ${className}`}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
