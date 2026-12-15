import { createSignal } from "solid-js";

import { fr } from "./i18n-fr.ts";
import { fillTemplate } from "./text.ts";

export type Language = "en" | "fr";
const STORAGE_KEY = "kh-language";

function deviceLanguage(): Language {
  return (navigator.language || "en").toLowerCase().startsWith("fr") ? "fr" : "en";
}

function saved(): Language | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "en" || value === "fr" ? value : null;
  } catch {
    return null;
  }
}

const [language, setLanguageSignal] = createSignal<Language>(saved() ?? deviceLanguage());

export { language };

export function setLanguage(next: Language) {
  setLanguageSignal(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private storage may be unavailable; the choice still holds for this run.
  }
  document.documentElement.lang = next;
}

document.documentElement.lang = language();

/**
 * Strings are written in English in the code and looked up in the French table, so a missing
 * translation shows English rather than a key. `{name}` placeholders are filled from vars.
 */
export function t(text: string, vars?: Record<string, string | number>) {
  return fillTemplate(language() === "fr" ? fr[text] ?? text : text, vars);
}

/** The locale for dates and amounts. */
export function locale() {
  return language() === "fr" ? "fr-FR" : "en-US";
}

/** An error's message, translated when the app knows it. */
export function errorText(error: unknown) {
  return t(error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "Something went wrong.");
}
