import { useEffect, useId, useState } from 'react';
import { family } from '../maker/fontFace.ts';
import { inkOf, isRtl } from './ink.ts';

const RIM = 2.6;
const FOOT = { depth: 38, thickness: 4.5, beyond: 5 };
/** Where the back plate and the letters begin and end, from the back, and how thick each drawn layer is. */
const DEPTH = { plate: 3.2, letters: 9, step: 0.55 };
/** The space that a name may fill. Everything here is in the millimetres of a real one. */
const SPACE = { width: 136, height: 58 };

/** What is nearer sits lower and further left, as if seen from the right and from above. */
const at = (z: number): string => `translate(${(-0.36 * z).toFixed(2)} ${(0.24 * z).toFixed(2)})`;
const point = (x: number, y: number, z: number): string => `${(x - 0.36 * z).toFixed(2)},${(y + 0.24 * z).toFixed(2)}`;

interface Ink {
  text: string;
  size: number;
  /** From the point where the text starts. */
  x: number;
  left: number;
  right: number;
  below: number;
}

/** How large the text can be, and where its ink ends up. */
function measure(text: string, fontId: string): Ink | null {
  const ink = inkOf(text, fontId);
  if (!ink) return null;
  const wide = ink.left + ink.right;
  const size = Math.min(SPACE.width / wide, SPACE.height / (ink.above + ink.below));
  return { text, size, x: (size * (ink.left - ink.right)) / 2, left: (-size * wide) / 2, right: (size * wide) / 2, below: Math.max(0, size * ink.below) };
}

/** A name as it would stand on a desk once printed. Drawn, so it follows the typing at once. */
export function Printed({ text, fontId }: { text: string; fontId: string }) {
  const id = useId();
  const [ink, setInk] = useState<Ink | null>(null);
  useEffect(() => {
    let stale = false;
    const show = (): void => {
      if (!stale) setInk(measure(text, fontId));
    };
    // Without its font the name is drawn in the browser's own.
    document.fonts.load(`100px "${family({ id: fontId })}"`, text).then(show, show);
    return () => {
      stale = true;
    };
  }, [text, fontId]);

  if (!ink) return <svg className="printed" viewBox="-94 -68 178 92" aria-hidden="true" />;
  const { size, x, left, right, below } = ink;
  const baseline = -below - RIM;
  const word = { x, y: baseline, fontSize: size, direction: isRtl(ink.text) ? 'rtl' : 'ltr', style: { fontFamily: `"${family({ id: fontId })}"` } } as const;
  const [from, to] = [left - FOOT.beyond, right + FOOT.beyond];
  const { depth, thickness } = FOOT;
  const layers = (start: number, end: number): number[] => Array.from({ length: Math.round((end - start) / DEPTH.step) }, (_, i) => start + (i + 1) * DEPTH.step);
  const plate = layers(0, DEPTH.plate);
  const letters = layers(DEPTH.plate, DEPTH.letters);
  return (
    <svg className="printed shown" viewBox="-94 -68 178 92" aria-hidden="true">
      <defs>
        <g id={`${id}-plate`} strokeWidth={2 * RIM} strokeLinejoin="round">
          <text {...word}>{ink.text}</text>
          <rect x={left + 0.04 * (right - left)} y={baseline - 1} width={0.92 * (right - left)} height={-baseline + 1} stroke="none" />
        </g>
        <text id={`${id}-letters`} {...word}>{ink.text}</text>
        <filter id={`${id}-soft`} x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      <polygon className="ground" filter={`url(#${id}-soft)`} points={[point(from + 4, thickness, 0), point(to + 10, thickness, 0), point(to + 9, thickness + 1, depth), point(from + 2, thickness + 1, depth)].join(' ')} />
      <polygon className="foot-side" points={[point(to, 0, 0), point(to, thickness, 0), point(to, thickness, depth), point(to, 0, depth)].join(' ')} />
      <polygon className="foot-top" points={[point(from, 0, 0), point(to, 0, 0), point(to, 0, depth), point(from, 0, depth)].join(' ')} />
      <polygon className="foot-front" points={[point(from, 0, depth), point(to, 0, depth), point(to, thickness, depth), point(from, thickness, depth)].join(' ')} />
      {plate.map((z, i) => <use key={z} href={`#${id}-plate`} transform={at(z)} className={i === plate.length - 1 ? 'plate face' : 'plate'} style={{ animationDelay: `${i * 45}ms` }} />)}
      {letters.map((z, i) => <use key={z} href={`#${id}-letters`} transform={at(z)} className={i === letters.length - 1 ? 'letter face' : 'letter'} style={{ animationDelay: `${(plate.length + i) * 45}ms` }} />)}
    </svg>
  );
}
