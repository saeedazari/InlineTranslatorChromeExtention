import { GOOGLE_TRANSLATE_ENDPOINT, REQUEST_TIMEOUT_MS } from '../../shared/constants';
import { TranslationError } from '../../shared/errors';
import { logger } from '../../shared/logger';
import { normalizeWhitespace } from '../../shared/utils';
import type {
  ProviderTranslateInput,
  ProviderTranslateOutput,
  TranslationProvider,
} from './types';

export interface GoogleTranslateProviderOptions {
  endpoint?: string;
  timeoutMs?: number;
}

/**
 * Default provider: Google's unofficial `translate_a/single` endpoint.
 *
 * It needs no API key and no backend, but it is not a supported public API.
 * Everything provider-specific is confined to this file so it can be swapped
 * for a different implementation of `TranslationProvider`.
 */
export class GoogleTranslateProvider implements TranslationProvider {
  readonly id = 'google-gtx';
  readonly label = 'Google Translate';

  private readonly endpoint: string;
  private readonly timeoutMs: number;

  constructor(options: GoogleTranslateProviderOptions = {}) {
    this.endpoint = options.endpoint ?? GOOGLE_TRANSLATE_ENDPOINT;
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  }

  async translate(
    input: ProviderTranslateInput,
    signal?: AbortSignal,
  ): Promise<ProviderTranslateOutput> {
    const text = input.text.trim();
    if (!text) throw new TranslationError('EMPTY_SELECTION');
    if (signal?.aborted) throw new TranslationError('CANCELLED');

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new TranslationError('NETWORK');
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    const forwardAbort = (): void => controller.abort();
    signal?.addEventListener('abort', forwardAbort, { once: true });

    try {
      const params = new URLSearchParams();
      params.set('client', 'gtx');
      params.set('sl', 'auto');
      params.set('tl', input.targetLanguage);
      params.set('dt', 't');
      params.set('q', text);

      const response = await fetch(`${this.endpoint}?${params.toString()}`, {
        method: 'GET',
        signal: controller.signal,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      });

      if (!response.ok) throw mapHttpStatus(response.status);

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new TranslationError('BAD_RESPONSE');
      }

      return parseGoogleResponse(data);
    } catch (error) {
      if (error instanceof TranslationError) throw error;
      if (timedOut) throw new TranslationError('TIMEOUT');
      if (signal?.aborted) throw new TranslationError('CANCELLED');
      if (isAbortError(error)) throw new TranslationError('TIMEOUT');
      logger.warn('Translation request failed', error);
      throw new TranslationError('NETWORK');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', forwardAbort);
    }
  }
}

/**
 * Google returns a nested array:
 *   [[["translation", "source", null, null, 10], ...], null, "en", ...]
 * Each item in the first array is a translated sentence fragment.
 */
export function parseGoogleResponse(data: unknown): ProviderTranslateOutput {
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new TranslationError('BAD_RESPONSE');
  }

  const parts: string[] = [];
  for (const segment of data[0] as unknown[]) {
    if (Array.isArray(segment) && typeof segment[0] === 'string') {
      parts.push(segment[0]);
    }
  }

  const translatedText = normalizeWhitespace(parts.join(''));
  if (!translatedText) throw new TranslationError('BAD_RESPONSE');

  const detectedSourceLanguage =
    typeof data[2] === 'string' && data[2].trim().length > 0 ? data[2] : undefined;

  return { translatedText, detectedSourceLanguage };
}

function mapHttpStatus(status: number): TranslationError {
  if (status === 429) return new TranslationError('RATE_LIMITED');
  if (status === 413) return new TranslationError('TOO_LONG');
  if (status === 400) return new TranslationError('BAD_RESPONSE');
  return new TranslationError('UNAVAILABLE');
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}
