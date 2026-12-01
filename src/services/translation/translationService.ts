import { CACHE_TTL_MS, MAX_CONTEXT_LENGTH, MAX_SELECTION_LENGTH } from '../../shared/constants';
import { TranslationError } from '../../shared/errors';
import { isLanguageCode } from '../../shared/languages';
import { logger } from '../../shared/logger';
import { hashString, normalizeWhitespace, truncate } from '../../shared/utils';
import type { CachedTranslation, TranslationCache } from '../cache/types';
import type {
  ProviderTranslateInput,
  TranslationProvider,
  TranslationRequest,
  TranslationResult,
} from './types';

export interface TranslationServiceOptions {
  provider: TranslationProvider;
  cache: TranslationCache;
  /** Cache lifetime in milliseconds (defaults to the cache's own value). */
  ttlMs?: number;
  now?: () => number;
}

/**
 * Orchestrates validation, cache lookups, request de-duplication and the
 * provider call. It is completely independent of Chrome APIs and of the UI.
 */
export class TranslationService {
  private readonly provider: TranslationProvider;
  private readonly cache: TranslationCache;
  private readonly ttlMs: number;
  private readonly now: () => number;

  /** Identical in-flight requests share one promise (and one network call). */
  private readonly inflight = new Map<string, Promise<TranslationResult>>();

  constructor(options: TranslationServiceOptions) {
    this.provider = options.provider;
    this.cache = options.cache;
    this.ttlMs = options.ttlMs ?? CACHE_TTL_MS;
    this.now = options.now ?? Date.now;
  }

  get pendingRequestCount(): number {
    return this.inflight.size;
  }

  translate(request: TranslationRequest): Promise<TranslationResult> {
    const text = normalizeWhitespace(request?.text ?? '');
    if (!text) return Promise.reject(new TranslationError('EMPTY_SELECTION'));
    if (text.length > MAX_SELECTION_LENGTH) {
      return Promise.reject(new TranslationError('TOO_LONG'));
    }
    if (!isLanguageCode(request?.targetLanguage)) {
      return Promise.reject(new TranslationError('INVALID_REQUEST'));
    }

    const targetLanguage = request.targetLanguage;
    const context = truncate(normalizeWhitespace(request.context ?? ''), MAX_CONTEXT_LENGTH);
    const input: ProviderTranslateInput = { text, context, targetLanguage };
    const key = buildCacheKey(this.provider.id, targetLanguage, text, context);

    const existing = this.inflight.get(key);
    if (existing) return existing;

    const promise = this.resolve(key, input).finally(() => {
      if (this.inflight.get(key) === promise) this.inflight.delete(key);
    });

    this.inflight.set(key, promise);
    return promise;
  }

  private async resolve(key: string, input: ProviderTranslateInput): Promise<TranslationResult> {
    const cached = await this.readCache(key);
    if (cached) {
      return {
        translatedText: cached.translatedText,
        detectedSourceLanguage: cached.detectedSourceLanguage,
        targetLanguage: input.targetLanguage,
        providerId: cached.providerId,
        cached: true,
      };
    }

    const output = await this.provider.translate(input);
    const translatedText = normalizeWhitespace(output.translatedText);
    if (!translatedText) throw new TranslationError('BAD_RESPONSE');

    const result: TranslationResult = {
      translatedText,
      detectedSourceLanguage: output.detectedSourceLanguage,
      targetLanguage: input.targetLanguage,
      providerId: this.provider.id,
      cached: false,
    };

    void this.writeCache({
      key,
      targetLanguage: input.targetLanguage,
      text: input.text,
      context: input.context,
      translatedText,
      detectedSourceLanguage: output.detectedSourceLanguage,
      providerId: this.provider.id,
      createdAt: this.now(),
      expiresAt: this.now() + this.ttlMs,
    });

    return result;
  }

  private async readCache(key: string): Promise<CachedTranslation | null> {
    try {
      return await this.cache.get(key);
    } catch (error) {
      logger.warn('Cache read failed; continuing without cache', error);
      return null;
    }
  }

  private async writeCache(entry: CachedTranslation): Promise<void> {
    try {
      await this.cache.set(entry);
    } catch (error) {
      logger.warn('Cache write failed; translation still returned', error);
    }
  }
}

/**
 * Cache identity includes provider, target language, original text and the
 * surrounding context, so the same word in different sentences can hold
 * different meanings.
 */
export function buildCacheKey(
  providerId: string,
  targetLanguage: string,
  text: string,
  context: string,
): string {
  const textHash = hashString(text);
  const contextHash = hashString(context);
  return `v1:${providerId}:${targetLanguage}:${text.length}:${textHash}:${contextHash}`;
}
