import { createContext, useCallback, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { ar } from './ar.ts';
import { en, type Words } from './en.ts';

export type { About, Words } from './en.ts';
export type Language = 'en' | 'ar';

const WORDS: Record<Language, Words> = { en, ar };
/** Each language in its own words, so that it is found by whoever needs it. */
export const LANGUAGE_NAME: Record<Language, string> = { en: 'English', ar: 'العربية' };
/** Dates with the digits and calendar that the rest of the screen uses. */
const LOCALE: Record<Language, string> = { en: 'en-GB', ar: 'ar-u-ca-gregory-nu-latn' };

// Other sites on the same github.io address share this storage, so the name says whose it is.
const KEY = 'name-maker-language';

/** The language chosen before, or else the first one the browser asks for that the app speaks. */
function firstLanguage(): Language {
  try {
    const chosen = localStorage.getItem(KEY);
    if (chosen === 'en' || chosen === 'ar') return chosen;
  } catch {
    // Storage can be switched off. The browser's own language still counts.
  }
  const wanted = (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2).toLowerCase());
  return wanted.find((l): l is Language => l === 'en' || l === 'ar') ?? 'en';
}

interface Spoken {
  language: Language;
  words: Words;
  locale: string;
  speak: (language: Language) => void;
}
const Context = createContext<Spoken | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(firstLanguage);
  const speak = useCallback((next: Language) => {
    setLanguage(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Without storage the choice lasts until the page is closed.
    }
  }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.title = WORDS[language].app;
  }, [language]);
  return <Context value={{ language, words: WORDS[language], locale: LOCALE[language], speak }}>{children}</Context>;
}

export function useLanguage(): Spoken {
  const spoken = useContext(Context);
  if (!spoken) throw new Error('No language');
  return spoken;
}
export const useWords = (): Words => useLanguage().words;
