export type FontScript = 'arabic' | 'latin';
export type FontStyle = 'naskh' | 'ruqaa' | 'kufi' | 'display' | 'script' | 'serif' | 'sans';

export interface FontEntry {
  id: string;
  name: string;
  script: FontScript;
  style: FontStyle;
  /** File name inside public/fonts/<id>/ */
  file: string;
  /** File name in the google/fonts repository, used only when fetching. */
  source: string;
  /** Position on the font's design axes, for variable fonts. */
  variations?: Record<string, number>;
}

function font(
  id: string,
  name: string,
  script: FontScript,
  style: FontStyle,
  source: string,
  variations?: Record<string, number>,
): FontEntry {
  const file = source.replace(/\[.*\]/, '-Variable');
  return variations ? { id, name, script, style, file, source, variations } : { id, name, script, style, file, source };
}

/** Bold weights are preferred: thin strokes do not survive a 0.4 mm nozzle. */
export const FONTS: FontEntry[] = [
  font('amiri', 'Amiri', 'arabic', 'naskh', 'Amiri-Bold.ttf'),
  font('notonaskharabic', 'Noto Naskh', 'arabic', 'naskh', 'NotoNaskhArabic[wght].ttf', { wght: 700 }),
  font('scheherazadenew', 'Scheherazade', 'arabic', 'naskh', 'ScheherazadeNew-Bold.ttf'),
  font('markazitext', 'Markazi', 'arabic', 'naskh', 'MarkaziText[wght].ttf', { wght: 700 }),
  font('arefruqaa', 'Aref Ruqaa', 'arabic', 'ruqaa', 'ArefRuqaa-Bold.ttf'),
  font('rakkas', 'Rakkas', 'arabic', 'ruqaa', 'Rakkas-Regular.ttf'),
  font('gulzar', 'Gulzar', 'arabic', 'script', 'Gulzar-Regular.ttf'),
  font('alkalami', 'Alkalami', 'arabic', 'script', 'Alkalami-Regular.ttf'),
  font('reemkufi', 'Reem Kufi', 'arabic', 'kufi', 'ReemKufi[wght].ttf', { wght: 700 }),
  font('notokufiarabic', 'Noto Kufi', 'arabic', 'kufi', 'NotoKufiArabic[wght].ttf', { wght: 700 }),
  font('kufam', 'Kufam', 'arabic', 'kufi', 'Kufam[wght].ttf', { wght: 700 }),
  font('qahiri', 'Qahiri', 'arabic', 'kufi', 'Qahiri-Regular.ttf'),
  font('lalezar', 'Lalezar', 'arabic', 'display', 'Lalezar-Regular.ttf'),
  font('jomhuria', 'Jomhuria', 'arabic', 'display', 'Jomhuria-Regular.ttf'),
  font('lemonada', 'Lemonada', 'arabic', 'display', 'Lemonada[wght].ttf', { wght: 700 }),
  font('marhey', 'Marhey', 'arabic', 'display', 'Marhey[wght].ttf', { wght: 700 }),
  font('cairo', 'Cairo', 'arabic', 'sans', 'Cairo[slnt,wght].ttf', { wght: 800, slnt: 0 }),
  font('tajawal', 'Tajawal', 'arabic', 'sans', 'Tajawal-Bold.ttf'),
  font('elmessiri', 'El Messiri', 'arabic', 'sans', 'ElMessiri[wght].ttf', { wght: 700 }),
  font('changa', 'Changa', 'arabic', 'sans', 'Changa[wght].ttf', { wght: 700 }),

  font('playfairdisplay', 'Playfair Display', 'latin', 'serif', 'PlayfairDisplay[wght].ttf', { wght: 800 }),
  font('lora', 'Lora', 'latin', 'serif', 'Lora[wght].ttf', { wght: 700 }),
  font('abrilfatface', 'Abril Fatface', 'latin', 'serif', 'AbrilFatface-Regular.ttf'),
  font('cinzel', 'Cinzel', 'latin', 'serif', 'Cinzel[wght].ttf', { wght: 800 }),
  font('dmserifdisplay', 'DM Serif Display', 'latin', 'serif', 'DMSerifDisplay-Regular.ttf'),
  font('montserrat', 'Montserrat', 'latin', 'sans', 'Montserrat[wght].ttf', { wght: 800 }),
  font('poppins', 'Poppins', 'latin', 'sans', 'Poppins-Bold.ttf'),
  font('nunito', 'Nunito', 'latin', 'sans', 'Nunito[wght].ttf', { wght: 900 }),
  font('oswald', 'Oswald', 'latin', 'sans', 'Oswald[wght].ttf', { wght: 700 }),
  font('bebasneue', 'Bebas Neue', 'latin', 'sans', 'BebasNeue-Regular.ttf'),
  font('fredoka', 'Fredoka', 'latin', 'sans', 'Fredoka[wdth,wght].ttf', { wght: 700, wdth: 100 }),
  font('pacifico', 'Pacifico', 'latin', 'script', 'Pacifico-Regular.ttf'),
  font('lobster', 'Lobster', 'latin', 'script', 'Lobster-Regular.ttf'),
  font('dancingscript', 'Dancing Script', 'latin', 'script', 'DancingScript[wght].ttf', { wght: 700 }),
  font('greatvibes', 'Great Vibes', 'latin', 'script', 'GreatVibes-Regular.ttf'),
  font('kaushanscript', 'Kaushan Script', 'latin', 'script', 'KaushanScript-Regular.ttf'),
  font('righteous', 'Righteous', 'latin', 'display', 'Righteous-Regular.ttf'),
  font('bungee', 'Bungee', 'latin', 'display', 'Bungee-Regular.ttf'),
  font('titanone', 'Titan One', 'latin', 'display', 'TitanOne-Regular.ttf'),
];

const BY_ID = new Map(FONTS.map((f) => [f.id, f]));

export function fontById(id: string): FontEntry | undefined {
  return BY_ID.get(id);
}

/** Path of a font file under the site root. */
export function fontPath(entry: FontEntry): string {
  return `fonts/${entry.id}/${entry.file}`;
}
