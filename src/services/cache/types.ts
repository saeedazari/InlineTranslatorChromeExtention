import type { LanguageCode } from '../../shared/languages';

export interface CachedTranslation {
  key: string;
  targetLanguage: LanguageCode;
  text: string;
  context: string;
  translatedText: string;
  detectedSourceLanguage?: string;
  providerId: string;
  createdAt: number;
  expiresAt: number;
}

/**
 * Cache contract. Implementations must never throw in a way that breaks
 * translation: failures degrade to a cache miss.
 */
export interface TranslationCache {
  get(key: string): Promise<CachedTranslation | null>;
  set(entry: CachedTranslation): Promise<void>;
  delete(key: string): Promise<void>;
  /** Remove expired entries. Returns the number of removed records. */
  prune(): Promise<number>;
}
