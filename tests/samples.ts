import { newDesign, newItem, type Design } from '../core/design.ts';

/** The texts the maker asked every feature to be tested with. */
export const SAMPLE_TEXTS = {
  mansoor: 'منصور',
  ahlam: 'أحلام',
  ahmed: 'Ahmed',
  sentence: 'السعادة رحلة جميلة نصنعها كل يوم\nمع من نحب في بيت مليء بالدفء',
  mixed: 'Ahmed أحمد 2027',
  tashkeel: 'مُحَمَّدٌ رَسُولٌ كَرِيمٌ',
} as const;

export function single(text: string, fontId = 'cairo', size = 40): Design {
  return { ...newDesign(), items: [{ ...newItem('a'), text, fontId, size }] };
}

/** منصور and أحلام crossing each other, at two heights. */
export function pair(fontId = 'cairo', size = 40): Design {
  return {
    ...newDesign(),
    items: [
      { ...newItem('a'), text: SAMPLE_TEXTS.mansoor, fontId, size, height: 4, color: '#1F4E5F' },
      { ...newItem('b'), text: SAMPLE_TEXTS.ahlam, fontId, size, height: 5.2, color: '#D9A441', y: -14, x: 6 },
    ],
  };
}

/** Every sample as a design: six single texts and the pair. */
export function allSamples(fontId = 'cairo', size = 40): [string, Design][] {
  return [
    ...Object.entries(SAMPLE_TEXTS).map(([name, text]): [string, Design] => [name, single(text, fontId, size)]),
    ['pair', pair(fontId, size)],
  ];
}
