import { logger } from '../shared/logger';
import { loadTargetLanguage, watchTargetLanguage } from '../storage/settings';
import { SelectionManager } from './selection/selectionManager';
import { TooltipController } from './tooltip/TooltipController';
import { requestTranslation } from './translateClient';

const LOADED_FLAG = '__clickTranslateLoaded__';

let cleanupCurrent: (() => void) | null = null;

/**
 * Entry point injected on every HTTP(S) page. Boots the selection detector and
 * the tooltip controller, and wires up complete teardown.
 */
function bootstrap(): void {
  const scope = window as Window & { [LOADED_FLAG]?: boolean };
  if (scope[LOADED_FLAG]) return;
  scope[LOADED_FLAG] = true;

  if (!/^https?:$/u.test(window.location.protocol)) return;
  if (isRestrictedPage()) return;

  void start().catch((error: unknown) => {
    logger.warn('ClickTranslate failed to start', error);
  });

  // Restore after a bfcache navigation (pagehide tore everything down).
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    void start().catch((error: unknown) => {
      logger.warn('ClickTranslate failed to restart', error);
    });
  });
}

async function start(): Promise<void> {
  cleanupCurrent?.();
  await loadTargetLanguage();

  const controller = new TooltipController({ translate: requestTranslation });
  const manager = new SelectionManager({
    onWordSelected: (payload) => controller.showWord(payload),
    onPhraseCandidate: (payload) => controller.showIcon(payload),
  });

  controller.mount();
  manager.start();

  const unwatch = watchTargetLanguage(() => controller.close());

  let cleanedUp = false;
  const cleanup = (): void => {
    if (cleanedUp) return;
    cleanedUp = true;
    manager.stop();
    controller.destroy();
    unwatch();
    if (cleanupCurrent === cleanup) cleanupCurrent = null;
  };

  cleanupCurrent = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
}

/** Chrome blocks injection here anyway; skip early to avoid noise. */
function isRestrictedPage(): boolean {
  const host = window.location.hostname;
  if (host === 'chromewebstore.google.com') return true;
  if (host === 'chrome.google.com' && window.location.pathname.startsWith('/webstore')) {
    return true;
  }
  return false;
}

bootstrap();
