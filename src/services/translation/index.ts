import { GoogleTranslateProvider } from './googleTranslateProvider';
import { TranslationService } from './translationService';
import type { TranslationProvider } from './types';
import { IndexedDbTranslationCache } from '../cache/indexedDbCache';

export * from './types';
export { GoogleTranslateProvider, parseGoogleResponse } from './googleTranslateProvider';
export { TranslationService, buildCacheKey } from './translationService';

/**
 * Swap this factory to change the translation backend. Nothing outside the
 * provider needs to know which service is used.
 */
export function createTranslationProvider(): TranslationProvider {
  return new GoogleTranslateProvider();
}

export function createTranslationService(): TranslationService {
  const cache = new IndexedDbTranslationCache();
  const service = new TranslationService({
    provider: createTranslationProvider(),
    cache,
  });
  void cache.prune();
  return service;
}
