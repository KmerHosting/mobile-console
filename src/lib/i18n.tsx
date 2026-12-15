import { getLocales } from "expo-localization";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { getItem, setItem } from "@/lib/secure-storage";
import { fr } from "@/lib/i18n-fr";
import { fillTemplate } from "@/lib/text";

export type Language = "en" | "fr";
const STORAGE_KEY = "kh-language";

export function deviceLanguage(): Language {
  const code = getLocales()[0]?.languageCode?.toLowerCase();
  return code === "fr" ? "fr" : "en";
}

/**
 * Strings are written in English in the code and looked up in the French table, so a
 * missing translation shows English rather than a key. `{name}` placeholders are filled from vars.
 */
export function translate(language: Language, text: string, vars?: Record<string, string | number>) {
  return fillTemplate(language === "fr" ? fr[text] ?? text : text, vars);
}

type I18n = { language: Language; setLanguage: (language: Language) => void; t: (text: string, vars?: Record<string, string | number>) => string; locale: string };

let current: Language = deviceLanguage();
const I18nContext = createContext<I18n>({
  language: current,
  setLanguage: () => undefined,
  t: (text, vars) => translate(current, text, vars),
  locale: current === "fr" ? "fr-FR" : "en-US",
});

/** The language outside React, for messages built in libraries. */
export function currentLanguage() {
  return current;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setState] = useState<Language>(current);

  useEffect(() => {
    void getItem(STORAGE_KEY).then((saved) => {
      if (saved === "en" || saved === "fr") {
        current = saved;
        setState(saved);
      }
    });
  }, []);

  const setLanguage = useCallback((next: Language) => {
    current = next;
    setState(next);
    void setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18n>(() => ({
    language,
    setLanguage,
    t: (text, vars) => translate(language, text, vars),
    locale: language === "fr" ? "fr-FR" : "en-US",
  }), [language, setLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
