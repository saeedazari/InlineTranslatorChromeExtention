import { MESSAGE_TIMEOUT_MS } from '../shared/constants';
import { isTranslationErrorCode, TranslationError } from '../shared/errors';
import {
  TRANSLATE_MESSAGE,
  type TranslateMessage,
  type TranslateResponse,
} from '../shared/messages';
import type { TranslationRequest, TranslationResult } from '../services/translation/types';

/**
 * Content-side client. Translation happens in the service worker, so the
 * request is sent as a runtime message with its own safety timeout: the UI can
 * never be stuck in a loading state.
 */
export async function requestTranslation(
  request: TranslationRequest,
): Promise<TranslationResult> {
  const runtime = getRuntime();
  if (!runtime) throw new TranslationError('CONTEXT_INVALIDATED');

  const message: TranslateMessage = { type: TRANSLATE_MESSAGE, payload: request };
  let timer: number | undefined;

  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = window.setTimeout(() => {
        reject(new TranslationError('TIMEOUT'));
      }, MESSAGE_TIMEOUT_MS);
    });

    const response = await Promise.race([
      runtime.sendMessage(message) as Promise<TranslateResponse>,
      timeout,
    ]);

    if (!response || typeof response !== 'object') {
      throw new TranslationError('BAD_RESPONSE');
    }

    if (!response.ok) {
      const code = isTranslationErrorCode(response.error?.code)
        ? response.error.code
        : 'UNKNOWN';
      throw new TranslationError(code);
    }

    if (!response.result?.translatedText) {
      throw new TranslationError('BAD_RESPONSE');
    }

    return response.result;
  } catch (error) {
    if (error instanceof TranslationError) throw error;

    const text = error instanceof Error ? error.message : String(error);
    if (
      /context invalidated|extension context|receiving end does not exist|message port closed/iu.test(
        text,
      )
    ) {
      throw new TranslationError('CONTEXT_INVALIDATED');
    }

    throw new TranslationError('NETWORK');
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

function getRuntime(): typeof chrome.runtime | null {
  try {
    const runtime = globalThis.chrome?.runtime;
    return runtime && typeof runtime.id === 'string' ? runtime : null;
  } catch {
    return null;
  }
}
