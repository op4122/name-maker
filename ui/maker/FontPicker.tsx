import { useEffect, useMemo, useRef, useState } from 'react';
import { FONTS, fontPath, type FontEntry, type FontStyle } from '../../core/fonts/catalog.ts';
import { covers } from '../../core/fonts/coverage.ts';

const STYLES: { value: FontStyle; label: string }[] = [
  { value: 'naskh', label: 'Naskh' },
  { value: 'ruqaa', label: 'Ruqaa' },
  { value: 'kufi', label: 'Kufi' },
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'script', label: 'Script' },
  { value: 'display', label: 'Display' },
];
const ARABIC = /\p{Script=Arabic}/u;
const family = (f: FontEntry): string => `maker-${f.id}`;

const faces = FONTS.map((f) => {
  const url = new URL(import.meta.env.BASE_URL + fontPath(f), document.baseURI).href;
  return `@font-face{font-family:"${family(f)}";src:url("${url}");font-display:swap}`;
}).join('');

/** Loads its font only when it scrolls into view, so opening the page stays quick. */
function Specimen({ font, text }: { font: FontEntry; text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '150px' });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [seen]);
  const variations = Object.entries(font.variations ?? {}).map(([tag, v]) => `"${tag}" ${v}`).join(', ');
  return (
    <span
      ref={ref}
      className="specimen"
      dir="auto"
      style={seen ? { fontFamily: `"${family(font)}"`, fontVariationSettings: variations || 'normal' } : { opacity: 0 }}
    >
      {text}
    </span>
  );
}

export function FontPicker({ text, value, onChange }: { text: string; value: string; onChange: (id: string) => void }) {
  const [style, setStyle] = useState<FontStyle | null>(null);
  const arabic = ARABIC.test(text) || text.trim() === '';
  const shown = text.trim().split('\n')[0]!.slice(0, 24) || 'منصور';
  const fonts = useMemo(() => {
    const list = FONTS.filter((f) => !style || f.style === style);
    const first = arabic ? 'arabic' : 'latin';
    return [...list.filter((f) => f.script === first), ...list.filter((f) => f.script !== first)];
  }, [style, arabic]);
  const letters = useMemo(() => [...new Set(text.match(/[\p{L}\p{Mn}\p{Nd}]/gu) ?? [])].map((c) => c.codePointAt(0)!), [text]);

  return (
    <div className="fonts">
      <style>{faces}</style>
      <div className="chips" role="group" aria-label="Font style">
        <button type="button" aria-pressed={style === null} onClick={() => setStyle(null)}>All</button>
        {STYLES.map((s) => (
          <button key={s.value} type="button" aria-pressed={style === s.value} onClick={() => setStyle(s.value)}>{s.label}</button>
        ))}
      </div>
      <div className="font-list" role="radiogroup" aria-label="Font">
        {fonts.map((f) => (
          <label key={f.id} className="font">
            <input type="radio" name="font" checked={f.id === value} onChange={() => onChange(f.id)} aria-label={f.name} />
            <span className="tile">
              <Specimen font={f} text={shown} />
              <span className="font-name">
                {f.name}
                {letters.some((c) => !covers(f.id, c)) && <em>some letters missing</em>}
              </span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
