import type { LanguageCode } from '../../shared/languages';

/** A translation request as sent from the content script to the worker. */
export interface TranslationRequest {
  /** The word or phrase to translate. */
  text: string;
  /** Surrounding sentence, used by providers that can disambiguate meaning. */
  context: string;
  targetLanguage: LanguageCode;
}

/** Successful translation returned to the UI. */
export interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage?: string;
  targetLanguage: LanguageCode;
  providerId: string;
  /** True when the result came from the IndexedDB cache. */
  cached: boolean;
}

export interface ProviderTranslateInput {
  text: string;
  context: string;
  targetLanguage: LanguageCode;
}

export interface ProviderTranslateOutput {
  translatedText: string;
  detectedSourceLanguage?: string;
}

/**
 * Contract every translation backend implements. Replacing Google with a
 * different service only requires a new implementation of this interface.
 */
export interface TranslationProvider {
  readonly id: string;
  readonly label: string;
  translate(input: ProviderTranslateInput, signal?: AbortSignal): Promise<ProviderTranslateOutput>;
}
