import { createTranslationService } from '../services/translation';
import { toErrorPayload } from '../shared/errors';
import { logger } from '../shared/logger';
import { isTranslateMessage, type TranslateResponse } from '../shared/messages';
import { loadTargetLanguage } from '../storage/settings';

/**
 * Service worker.
 *
 * All network and cache work happens here: content scripts are subject to the
 * host page's CORS rules, while an extension worker can call the translation
 * endpoint directly thanks to `host_permissions`.
 */
const service = createTranslationService();

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isTranslateMessage(message)) return false;

  service.translate(message.payload).then(
    (result) => {
      sendResponse({ ok: true, result } satisfies TranslateResponse);
    },
    (error: unknown) => {
      logger.warn('Translation failed', error);
      sendResponse({ ok: false, error: toErrorPayload(error) } satisfies TranslateResponse);
    },
  );

  // Keep the message channel open for the async response.
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  void loadTargetLanguage();
});

chrome.runtime.onStartup.addListener(() => {
  void loadTargetLanguage();
});
