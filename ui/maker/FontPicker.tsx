import { useEffect, useMemo, useRef, useState } from 'react';
import { FONTS, type FontStyle } from '../../core/fonts/catalog.ts';
import { covers } from '../../core/fonts/coverage.ts';
import type { TextItem } from '../../core/design.ts';
import type { UploadedFont } from '../../core/fonts/own.ts';
import { isRtl } from '../../core/text/bidi.ts';
import { arrange } from '../../core/text/order.ts';
import { useWords } from '../words/language.tsx';
import { family, fontStyle, giveToBrowser, type Shown } from './fontFace.ts';

const STYLES: FontStyle[] = ['naskh', 'ruqaa', 'kufi', 'sans', 'serif', 'script', 'display'];
const ARABIC = /\p{Script=Arabic}/u;
const LARGEST = 25;
const SMALLEST = 10;

/** Loads its font only when it scrolls into view, so opening the page stays quick. */
function Specimen({ font, text, dir }: { font: Shown; text: string; dir: 'rtl' | 'ltr' }) {
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const [size, setSize] = useState(LARGEST);
  useEffect(() => {
    if (seen || !box.current) return;
    const watcher = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: '150px' });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [seen]);

  // Shrinks long text until all of it shows. Widths are only right once the font has loaded.
  useEffect(() => {
    if (!seen) return;
    let current = true;
    const fit = (): void => {
      const words = box.current?.firstElementChild;
      if (!current || !box.current || !(words instanceof HTMLElement)) return;
      const natural = (words.offsetWidth / parseFloat(getComputedStyle(words).fontSize)) * LARGEST;
      setSize(Math.max(SMALLEST, Math.min(LARGEST, (LARGEST * box.current.clientWidth) / Math.max(1, natural))));
    };
    document.fonts.load(`${LARGEST}px "${family(font)}"`, text).then(fit, fit);
    return () => {
      current = false;
    };
  }, [seen, text, font]);

  return (
    <span ref={box} className="specimen" dir={dir}>
      <span style={seen ? { ...fontStyle(font), fontSize: size } : { opacity: 0 }}>{text}</span>
    </span>
  );
}

export function FontPicker({ item, own, onChange, onUpload }: {
  item: TextItem;
  /** Fonts that the maker uploaded. */
  own: UploadedFont[];
  onChange: (id: string) => void;
  onUpload: (file: File) => void;
}) {
  const w = useWords().font;
  const { text, fontId } = item;
  const [style, setStyle] = useState<FontStyle | 'own' | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  own.forEach(giveToBrowser);
  const arabic = ARABIC.test(text) || text.trim() === '';
  const line = text.trim().split('\n')[0]!.slice(0, 24) || 'منصور';
  const dir = isRtl(line, item.direction) ? 'rtl' : 'ltr';
  const shown = arrange(line, item.direction, item.numbers);
  const fonts = useMemo((): Shown[] => {
    if (style === 'own') return own;
    const list = FONTS.filter((f) => !style || f.style === style);
    const first = arabic ? 'arabic' : 'latin';
    return [...(style ? [] : own), ...list.filter((f) => f.script === first), ...list.filter((f) => f.script !== first)];
  }, [style, arabic, own]);
  const letters = useMemo(() => [...new Set(text.match(/[\p{L}\p{Mn}\p{Nd}]/gu) ?? [])].map((c) => c.codePointAt(0)!), [text]);

  return (
    <div className="fonts">
      <div className="chips" role="group" aria-label={w.style}>
        <button type="button" aria-pressed={style === null} onClick={() => setStyle(null)}>{w.all}</button>
        {STYLES.map((s) => (
          <button key={s} type="button" aria-pressed={style === s} onClick={() => setStyle(s)}>{w.styles[s]}</button>
        ))}
        {own.length > 0 && <button type="button" aria-pressed={style === 'own'} onClick={() => setStyle('own')}>{w.uploaded}</button>}
      </div>
      <div className="font-list" role="radiogroup" aria-label={w.title}>
        {fonts.map((f) => (
          <label key={f.id} className="font">
            <input type="radio" name="font" checked={f.id === fontId} onChange={() => onChange(f.id)} aria-label={f.name} />
            <span className="tile">
              <Specimen font={f} text={shown} dir={dir} />
              <span className="font-name">
                {f.name}
                {!own.some((o) => o.id === f.id) && letters.some((c) => !covers(f.id, c)) && <em>{w.missing}</em>}
              </span>
            </span>
          </label>
        ))}
      </div>
      <button type="button" onClick={() => upload.current?.click()}>{w.upload}</button>
      <input
        ref={upload}
        type="file"
        hidden
        aria-label={w.uploadFile}
        accept=".ttf,.otf"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onUpload(file);
        }}
      />
      <p className="hint">{w.licence}</p>
    </div>
  );
}
