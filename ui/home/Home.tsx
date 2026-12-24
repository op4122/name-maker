import { useEffect, useState, type FormEvent } from 'react';
import { isSample, newDesign, newItem, titleOf, type Design } from '../../core/design.ts';
import { startProduct, STARTS, type StartId } from '../../core/products/start.ts';
import type { Stored } from '../maker/library.ts';
import { Picture } from '../maker/Picture.tsx';
import type { Order } from '../order.ts';
import { SiteName } from '../SiteName.tsx';
import { LANGUAGE_NAME, useLanguage } from '../words/language.tsx';
import './home.css';
import { fitted } from './ink.ts';
import { Printed } from './Printed.tsx';

const LONGEST = 40;
const isArabic = (text: string): boolean => /\p{Script=Arabic}/u.test(text);
/** Bold faces that look the part in 3D. Both are quick to load. */
const faceFor = (text: string): string => (isArabic(text) ? 'lalezar' : 'titanone');

function begun(name: string, id: StartId): Order {
  const item = { ...newItem('t1'), text: name };
  // Two languages have fonts of their own that flow together.
  const design: Design = { ...newDesign(), items: [name && id !== 'two-names' ? { ...item, fontId: faceFor(name) } : item] };
  const { typeInto, design: made } = startProduct(design, id);
  return { design: fitted(made), typeInto: typeInto ?? (name ? null : item.id), fresh: true };
}

/** The first page: what this is, a name to try, and the way back to earlier designs. */
export function Home({ stored, making, onStart, onNear }: {
  stored: Stored | null;
  /** What the maker screen has open behind this page, if anything. */
  making: Design | null;
  /** Null goes back to the design that was being made. */
  onStart: (order: Order | null) => void;
  /** Someone is about to start, so the maker screen can load already. */
  onNear: () => void;
}) {
  const { language, words, speak } = useLanguage();
  const w = words.home;
  const other = language === 'en' ? 'ar' : 'en';
  const [text, setText] = useState('');
  const name = text.trim();
  const shown = name || w.sample;
  // Another tab may have stored a later draft, but going on leads to the one that is open here.
  const draft = making ?? stored?.draft?.design;
  const going = draft && !isSample(draft) ? titleOf(draft) : '';
  const saved = stored?.saved ?? [];

  // Once this page is there, the next one loads quietly behind it.
  useEffect(() => {
    const later = setTimeout(onNear, 2500);
    return () => clearTimeout(later);
  }, [onNear]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    onStart(begun(name, 'stand'));
  };
  return (
    <div className="home">
      <header className="bar">
        <SiteName />
        <button type="button" className="tongue" lang={other} onClick={() => speak(other)}>{LANGUAGE_NAME[other]}</button>
      </header>
      <main>
        <section className="hero">
          <div className="hero-words">
            <h1>{w.headline}</h1>
            <p>{w.intro}</p>
          </div>
          <Printed text={shown} fontId={faceFor(shown)} />
          <form className="hero-form" onSubmit={submit}>
            <label htmlFor="try">{w.tryIt}</label>
            <div>
              <input id="try" type="text" dir="auto" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" maxLength={LONGEST} placeholder={w.sample} value={text} onFocus={onNear} onChange={(e) => setText(e.target.value)} />
              <button type="submit" className="primary">{w.start}</button>
            </div>
            {going && <button type="button" className="going" onClick={() => onStart(null)}>{w.goOn} <bdi>{going}</bdi></button>}
          </form>
        </section>

        {saved.length > 0 && (
          <section className="mine" aria-labelledby="mine">
            <h2 id="mine">{words.header.designs}</h2>
            <ul>
              {saved.map((d) => (
                <li key={d.id}>
                  <button type="button" aria-label={words.designs.open(d.name)} onClick={() => onStart({ design: d.design, id: d.id, fresh: false })}>
                    <Picture of={d.picture} name={d.name} />
                    <span dir="auto">{d.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="wares" aria-labelledby="wares">
          <h2 id="wares">{w.products}</h2>
          <p>{w.productsHint}</p>
          <ul>
            {STARTS.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => onStart(begun(name, id))}>
                  <img src={`${import.meta.env.BASE_URL}home/${id}.webp`} alt="" width="640" height="480" loading="lazy" decoding="async" />
                  <span>{words.products[id]}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="how" aria-labelledby="how">
          <h2 id="how">{w.how}</h2>
          <ol>
            {w.steps.map(({ title, text }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <footer>{w.private}</footer>
    </div>
  );
}
