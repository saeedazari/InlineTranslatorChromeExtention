import { createRoot, type Root } from 'react-dom/client';
import type { TranslationRequest, TranslationResult } from '../../services/translation/types';
import { toTranslationError } from '../../shared/errors';
import { logger } from '../../shared/logger';
import { getCachedTargetLanguage } from '../../storage/settings';
import { EXTENSION_HOST_ATTRIBUTE, isExtensionEvent } from '../dom';
import type { SelectionPayload } from '../selection/types';
import tooltipStyles from '../styles/tooltip.css?inline';
import { TooltipApp, type TooltipViewState, type TranslateIconState } from './TooltipApp';

export interface TooltipControllerOptions {
  translate(request: TranslationRequest): Promise<TranslationResult>;
}

const HOST_STYLE: ReadonlyArray<readonly [string, string]> = [
  ['all', 'initial'],
  ['display', 'block'],
  ['position', 'fixed'],
  ['top', '0'],
  ['left', '0'],
  ['width', '0'],
  ['height', '0'],
  ['overflow', 'visible'],
  ['z-index', '2147483647'],
  ['pointer-events', 'none'],
];

/**
 * Owns the shadow-DOM host, the React root and all tooltip state.
 * Exactly one tooltip can exist at a time.
 */
export class TooltipController {
  private readonly options: TooltipControllerOptions;
  private host: HTMLElement | null = null;
  private root: Root | null = null;
  private tooltip: TooltipViewState | null = null;
  private icon: TranslateIconState | null = null;
  private payload: SelectionPayload | null = null;
  private pendingPhrase: SelectionPayload | null = null;
  private requestToken = 0;
  private mounted = false;
  private readonly disposers: Array<() => void> = [];

  constructor(options: TooltipControllerOptions) {
    this.options = options;
  }

  mount(): void {
    if (this.mounted) return;

    const host = document.createElement('clicktranslate-root');
    host.setAttribute(EXTENSION_HOST_ATTRIBUTE, '');
    for (const [property, value] of HOST_STYLE) {
      host.style.setProperty(property, value, 'important');
    }

    const parent = document.body ?? document.documentElement;
    parent.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    this.applyStyles(shadow);

    const container = document.createElement('div');
    shadow.appendChild(container);

    this.host = host;
    this.root = createRoot(container);
    this.mounted = true;
    this.render();

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (!this.tooltip && !this.icon) return;
      this.close();
    };
    const onMouseDown = (event: MouseEvent): void => {
      if (isExtensionEvent(event)) return;
      if (!this.tooltip && !this.icon) return;
      this.close();
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mousedown', onMouseDown, true);
    this.disposers.push(
      () => document.removeEventListener('keydown', onKeyDown, true),
      () => document.removeEventListener('mousedown', onMouseDown, true),
    );
  }

  /** Double-clicked word: translate immediately. */
  showWord(payload: SelectionPayload): void {
    this.open(payload);
  }

  /** Multi-word selection: show the small translate button near it. */
  showIcon(payload: SelectionPayload): void {
    if (!this.mounted) return;
    this.requestToken += 1;
    this.payload = null;
    this.pendingPhrase = payload;
    this.tooltip = null;
    this.icon = { anchor: payload.anchor, text: payload.text };
    this.render();
  }

  close(): void {
    if (!this.mounted) return;
    if (!this.tooltip && !this.icon) return;

    this.requestToken += 1;
    this.payload = null;
    this.pendingPhrase = null;
    this.tooltip = null;
    this.icon = null;
    this.render();
  }

  destroy(): void {
    if (!this.mounted) return;
    this.mounted = false;
    this.requestToken += 1;

    for (const dispose of this.disposers.splice(0)) dispose();

    this.root?.unmount();
    this.root = null;
    this.host?.remove();
    this.host = null;

    this.tooltip = null;
    this.icon = null;
    this.payload = null;
    this.pendingPhrase = null;
  }

  private open(payload: SelectionPayload): void {
    if (!this.mounted) return;

    const token = this.requestToken + 1;
    this.requestToken = token;

    this.payload = payload;
    this.pendingPhrase = null;
    this.icon = null;

    const targetLanguage = getCachedTargetLanguage();
    this.tooltip = {
      phase: 'loading',
      anchor: payload.anchor,
      sourceText: payload.text,
      kind: payload.kind,
      targetLanguage,
    };
    this.render();

    void this.runTranslation(payload, targetLanguage, token);
  }

  private async runTranslation(
    payload: SelectionPayload,
    targetLanguage: ReturnType<typeof getCachedTargetLanguage>,
    token: number,
  ): Promise<void> {
    try {
      const result = await this.options.translate({
        text: payload.text,
        context: payload.context,
        targetLanguage,
      });

      if (!this.isCurrent(token)) return;

      this.tooltip = {
        phase: 'success',
        anchor: payload.anchor,
        sourceText: payload.text,
        kind: payload.kind,
        targetLanguage: result.targetLanguage,
        translatedText: result.translatedText,
        detectedSourceLanguage: result.detectedSourceLanguage,
        cached: result.cached,
      };
      this.render();
    } catch (error) {
      if (!this.isCurrent(token)) return;

      const translationError = toTranslationError(error);
      logger.warn('Translation failed', translationError.code);

      this.tooltip = {
        phase: 'error',
        anchor: payload.anchor,
        sourceText: payload.text,
        kind: payload.kind,
        targetLanguage,
        errorMessage: translationError.message,
        canRetry: translationError.retryable,
      };
      this.render();
    }
  }

  private isCurrent(token: number): boolean {
    return this.mounted && token === this.requestToken;
  }

  private handleIconClick = (): void => {
    const payload = this.pendingPhrase;
    if (payload) this.open(payload);
  };

  private handleClose = (): void => {
    this.close();
  };

  private handleRetry = (): void => {
    if (this.payload) this.open(this.payload);
  };

  private handleAnchorLost = (): void => {
    this.close();
  };

  private render(): void {
    this.root?.render(
      <TooltipApp
        tooltip={this.tooltip}
        icon={this.icon}
        onIconClick={this.handleIconClick}
        onClose={this.handleClose}
        onRetry={this.handleRetry}
        onAnchorLost={this.handleAnchorLost}
      />,
    );
  }

  private applyStyles(shadow: ShadowRoot): void {
    try {
      if (
        typeof CSSStyleSheet === 'function' &&
        typeof CSSStyleSheet.prototype.replaceSync === 'function' &&
        'adoptedStyleSheets' in shadow
      ) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(tooltipStyles);
        shadow.adoptedStyleSheets = [sheet];
        return;
      }
    } catch (error) {
      logger.warn('Constructable stylesheets are unavailable', error);
    }

    const styleElement = document.createElement('style');
    styleElement.textContent = tooltipStyles;
    shadow.appendChild(styleElement);
  }
}
