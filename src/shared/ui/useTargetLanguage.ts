import { useCallback, useEffect, useState } from 'react';
import type { LanguageCode } from '../languages';
import {
  getCachedTargetLanguage,
  loadTargetLanguage,
  setTargetLanguage,
  watchTargetLanguage,
} from '../../storage/settings';

/**
 * Shared state for the popup and options page. Exactly one user setting is
 * exposed by ClickTranslate: the target language.
 */
export function useTargetLanguage(): {
  language: LanguageCode;
  ready: boolean;
  error: string | null;
  change: (language: LanguageCode) => void;
} {
  const [language, setLanguage] = useState<LanguageCode>(() => getCachedTargetLanguage());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void loadTargetLanguage().then((value) => {
      if (cancelled) return;
      setLanguage(value);
      setReady(true);
    });

    const unwatch = watchTargetLanguage((value) => {
      if (!cancelled) setLanguage(value);
    });

    return () => {
      cancelled = true;
      unwatch();
    };
  }, []);

  const change = useCallback((next: LanguageCode) => {
    setError(null);
    setLanguage(next);
    void setTargetLanguage(next).catch(() => {
      setError('Could not save the setting. Please try again.');
    });
  }, []);

  return { language, ready, error, change };
}
