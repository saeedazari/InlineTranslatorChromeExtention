import {
  DEFAULT_TARGET_LANGUAGE,
  isLanguageCode,
  type LanguageCode,
} from '../shared/languages';
import { logger } from '../shared/logger';

const STORAGE_KEY = 'targetLanguage';

let cachedLanguage: LanguageCode = DEFAULT_TARGET_LANGUAGE;
let loadPromise: Promise<LanguageCode> | null = null;

function getSyncArea(): chrome.storage.StorageArea | null {
  try {
    return globalThis.chrome?.storage?.sync ?? null;
  } catch {
    return null;
  }
}

/** Synchronous access to the last known value (kept fresh by the watcher). */
export function getCachedTargetLanguage(): LanguageCode {
  return cachedLanguage;
}

/** Read the setting once and seed the default on first run. */
export function loadTargetLanguage(): Promise<LanguageCode> {
  if (!loadPromise) {
    loadPromise = (async () => {
      const area = getSyncArea();
      if (!area) return cachedLanguage;

      try {
        const items = await area.get(STORAGE_KEY);
        const stored = items?.[STORAGE_KEY];
        if (isLanguageCode(stored)) {
          cachedLanguage = stored;
        } else {
          await area.set({ [STORAGE_KEY]: DEFAULT_TARGET_LANGUAGE });
        }
      } catch (error) {
        logger.warn('Could not read the target language setting', error);
      }
      return cachedLanguage;
    })();
  }
  return loadPromise;
}

/** Persist the target language. Throws when Chrome storage rejects the write. */
export async function setTargetLanguage(language: LanguageCode): Promise<void> {
  cachedLanguage = language;
  const area = getSyncArea();
  if (!area) return;

  await area.set({ [STORAGE_KEY]: language });
}

/** React to changes made from the popup/options page in other tabs. */
export function watchTargetLanguage(listener: (language: LanguageCode) => void): () => void {
  try {
    const handler = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName !== 'sync') return;
      const next = changes[STORAGE_KEY]?.newValue;
      if (!isLanguageCode(next) || next === cachedLanguage) return;
      cachedLanguage = next;
      listener(next);
    };

    chrome.storage.onChanged.addListener(handler);
    return () => {
      try {
        chrome.storage.onChanged.removeListener(handler);
      } catch {
        // extension context went away
      }
    };
  } catch (error) {
    logger.warn('Could not watch the target language setting', error);
    return () => undefined;
  }
}
