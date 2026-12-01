/**
 * Supported target languages.
 *
 * This list is the single source of truth for the UI, validation and the
 * translation service. Adding a language here is enough to expose it
 * everywhere (the translation endpoint accepts any ISO-639-1 code).
 */
export const LANGUAGES = [
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', dir: 'rtl' },
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', dir: 'ltr' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', dir: 'rtl' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', dir: 'ltr' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', dir: 'ltr' },
  { code: 'zh', name: 'Chinese', nativeName: '中文', dir: 'ltr' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', dir: 'ltr' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', dir: 'ltr' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', dir: 'ltr' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', dir: 'ltr' },
] as const;

export type Language = (typeof LANGUAGES)[number];
export type LanguageCode = Language['code'];
export type TextDirection = 'ltr' | 'rtl';

export const DEFAULT_TARGET_LANGUAGE: LanguageCode = 'fa';

const LANGUAGE_BY_CODE = new Map<string, Language>(
  LANGUAGES.map((language) => [language.code, language]),
);

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && LANGUAGE_BY_CODE.has(value);
}

export function getLanguage(code: string): Language | undefined {
  return LANGUAGE_BY_CODE.get(code);
}

export function getLanguageName(code: string | undefined): string {
  if (!code) return 'Unknown';
  return getLanguage(code)?.name ?? code.toUpperCase();
}

export function getLanguageDirection(code: LanguageCode): TextDirection {
  return getLanguage(code)?.dir ?? 'ltr';
}
