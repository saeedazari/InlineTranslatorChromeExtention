/**
 * Error model shared by the translation provider, the service worker and the
 * content script. Codes are stable; user-facing text is generated from them so
 * the tooltip never has to interpret arbitrary error messages.
 */
export type TranslationErrorCode =
  | 'EMPTY_SELECTION'
  | 'TOO_LONG'
  | 'INVALID_REQUEST'
  | 'NETWORK'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'BAD_RESPONSE'
  | 'UNAVAILABLE'
  | 'UNSUPPORTED'
  | 'CONTEXT_INVALIDATED'
  | 'CANCELLED'
  | 'UNKNOWN';

export const ERROR_MESSAGES: Record<TranslationErrorCode, string> = {
  EMPTY_SELECTION: 'Nothing to translate — select a word or a phrase.',
  TOO_LONG: 'That selection is too long. Try a shorter phrase.',
  INVALID_REQUEST: 'That translation request is not valid.',
  NETWORK: 'No internet connection. Check your network and try again.',
  TIMEOUT: 'Translation timed out. Please try again.',
  RATE_LIMITED: 'The translation service is busy. Try again in a moment.',
  BAD_RESPONSE: 'Could not read the translation response. Try again.',
  UNAVAILABLE: 'Translation service is unavailable right now.',
  UNSUPPORTED: 'Translations are not available on this page.',
  CONTEXT_INVALIDATED: 'ClickTranslate was updated. Reload this page to continue.',
  CANCELLED: 'Translation cancelled.',
  UNKNOWN: 'Something went wrong. Please try again.',
};

/** Errors worth offering a "Try again" button for. */
const RETRYABLE_CODES: ReadonlySet<TranslationErrorCode> = new Set<TranslationErrorCode>([
  'NETWORK',
  'TIMEOUT',
  'RATE_LIMITED',
  'BAD_RESPONSE',
  'UNAVAILABLE',
  'UNKNOWN',
]);

export class TranslationError extends Error {
  readonly code: TranslationErrorCode;
  readonly retryable: boolean;

  constructor(code: TranslationErrorCode, message?: string) {
    super(message ?? ERROR_MESSAGES[code]);
    this.name = 'TranslationError';
    this.code = code;
    this.retryable = RETRYABLE_CODES.has(code);
  }
}

export function isTranslationErrorCode(value: unknown): value is TranslationErrorCode {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, value)
  );
}

export function toTranslationError(error: unknown): TranslationError {
  if (error instanceof TranslationError) return error;
  return new TranslationError('UNKNOWN');
}

/** Serialized error shape used in runtime messages. */
export interface ErrorPayload {
  code: TranslationErrorCode;
  message: string;
}

export function toErrorPayload(error: unknown): ErrorPayload {
  const translationError = toTranslationError(error);
  return { code: translationError.code, message: translationError.message };
}
