import type { ErrorPayload } from './errors';
import { isLanguageCode } from './languages';
import type { TranslationRequest, TranslationResult } from '../services/translation/types';

export const TRANSLATE_MESSAGE = 'clicktranslate:translate' as const;

export interface TranslateMessage {
  type: typeof TRANSLATE_MESSAGE;
  payload: TranslationRequest;
}

export type TranslateResponse =
  | { ok: true; result: TranslationResult }
  | { ok: false; error: ErrorPayload };

export function isTranslateMessage(value: unknown): value is TranslateMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as { type?: unknown; payload?: unknown };
  if (message.type !== TRANSLATE_MESSAGE) return false;

  const payload = message.payload as Partial<TranslationRequest> | null | undefined;
  return (
    !!payload &&
    typeof payload.text === 'string' &&
    typeof payload.context === 'string' &&
    isLanguageCode(payload.targetLanguage)
  );
}
