import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { ICON_GAP, ICON_SIZE, TOOLTIP_GAP, VIEWPORT_PADDING } from '../../shared/constants';
import { getLanguageDirection, getLanguageName, type LanguageCode } from '../../shared/languages';
import { clamp } from '../../shared/utils';
import type { SelectionAnchor } from '../selection/anchor';
import { toSourceLabel } from '../selection/word';

export interface TooltipBaseState {
  sourceText: string;
  kind: 'word' | 'phrase';
  targetLanguage: LanguageCode;
  anchor: SelectionAnchor;
}

export type TooltipViewState =
  | (TooltipBaseState & { phase: 'loading' })
  | (TooltipBaseState & {
      phase: 'success';
      translatedText: string;
      detectedSourceLanguage?: string;
      cached: boolean;
    })
  | (TooltipBaseState & {
      phase: 'error';
      errorMessage: string;
      canRetry: boolean;
    });

export interface TranslateIconState {
  anchor: SelectionAnchor;
  text: string;
}

export interface TooltipAppProps {
  tooltip: TooltipViewState | null;
  icon: TranslateIconState | null;
  onIconClick(): void;
  onClose(): void;
  onRetry(): void;
  onAnchorLost(): void;
}

interface Position {
  top: number;
  left: number;
  placement: 'above' | 'below';
}

export function TooltipApp({
  tooltip,
  icon,
  onIconClick,
  onClose,
  onRetry,
  onAnchorLost,
}: TooltipAppProps) {
  return (
    <>
      {tooltip ? (
        <TooltipCard
          state={tooltip}
          onClose={onClose}
          onRetry={onRetry}
          onAnchorLost={onAnchorLost}
        />
      ) : null}
      {icon ? (
        <TranslateIconButton
          icon={icon}
          onClick={onIconClick}
          onAnchorLost={onAnchorLost}
        />
      ) : null}
    </>
  );
}

function TooltipCard({
  state,
  onClose,
  onRetry,
  onAnchorLost,
}: {
  state: TooltipViewState;
  onClose(): void;
  onRetry(): void;
  onAnchorLost(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const viewportHeight = getViewportSize().height;
  const maxHeight = Math.max(140, viewportHeight - VIEWPORT_PADDING * 2);

  const compute = useCallback(() => {
    const element = ref.current;
    const rect = state.anchor.getRect();
    if (!element || !rect) return null;
    return computeTooltipPosition(rect, element);
  }, [state.anchor]);

  const position = useTrackedPosition(state.anchor, compute, onAnchorLost, ref);
  const direction = getLanguageDirection(state.targetLanguage);

  const style: CSSProperties = {
    top: position?.top ?? 0,
    left: position?.left ?? 0,
    maxHeight,
    visibility: position ? 'visible' : 'hidden',
  };

  const sourceName =
    state.phase === 'success' && state.detectedSourceLanguage
      ? getLanguageName(state.detectedSourceLanguage)
      : null;
  const targetName = getLanguageName(state.targetLanguage);
  const footerLabel = sourceName ? `${sourceName} → ${targetName}` : targetName;

  return (
    <div
      ref={ref}
      className={`ct-tooltip${position ? ' is-visible' : ''}`}
      data-placement={position?.placement ?? 'below'}
      style={style}
      role="dialog"
      aria-label="Translation"
    >
      <div className="ct-header">
        <span className="ct-source" dir="auto" title={state.sourceText}>
          {toSourceLabel(state.sourceText)}
        </span>
        <button
          type="button"
          className="ct-close"
          onClick={onClose}
          aria-label="Close translation"
          title="Close (Esc)"
        >
          <CloseIcon />
        </button>
      </div>

      {state.phase === 'loading' ? <LoadingState /> : null}

      {state.phase === 'error' ? (
        <div className="ct-error" role="alert">
          <span className="ct-error__icon">
            <AlertIcon />
          </span>
          <div className="ct-error__body">
            <div className="ct-error__text">{state.errorMessage}</div>
            {state.canRetry ? (
              <button type="button" className="ct-retry" onClick={onRetry}>
                Try again
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.phase === 'success' ? (
        <div
          className="ct-translation"
          dir={direction}
          lang={state.targetLanguage}
          aria-live="polite"
        >
          {state.translatedText}
        </div>
      ) : null}

      <div className="ct-footer" dir="ltr">
        <span>{footerLabel}</span>
        {state.phase === 'success' && state.cached ? (
          <span className="ct-badge" title="Loaded from the local cache">
            cached
          </span>
        ) : null}
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="ct-loading">
      <div className="ct-skeleton-bar" />
      <div className="ct-skeleton-bar" />
      <div className="ct-loading-label" role="status">
        <span className="ct-spinner" aria-hidden="true" />
        Translating…
      </div>
    </div>
  );
}

function TranslateIconButton({
  icon,
  onClick,
  onAnchorLost,
}: {
  icon: TranslateIconState;
  onClick(): void;
  onAnchorLost(): void;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  const compute = useCallback(() => {
    const rect = icon.anchor.getRect();
    if (!rect) return null;
    return computeIconPosition(rect);
  }, [icon.anchor]);

  const position = useTrackedPosition(icon.anchor, compute, onAnchorLost, ref);

  const style: CSSProperties = {
    top: position?.top ?? 0,
    left: position?.left ?? 0,
    visibility: position ? 'visible' : 'hidden',
  };

  return (
    <button
      ref={ref}
      type="button"
      className={`ct-icon${position ? ' is-visible' : ''}`}
      style={style}
      onClick={onClick}
      onMouseDown={(event) => event.preventDefault()}
      title="Translate selection"
      aria-label={`Translate “${toSourceLabel(icon.text, 40)}”`}
    >
      <TranslateIcon />
    </button>
  );
}

/** Recompute a fixed position on scroll/resize and when the anchor changes. */
function useTrackedPosition(
  anchor: SelectionAnchor,
  compute: () => Position | null,
  onLost: () => void,
  elementRef: RefObject<HTMLElement | null>,
): Position | null {
  const [position, setPosition] = useState<Position | null>(null);
  const computeRef = useRef(compute);
  const lostRef = useRef(onLost);
  computeRef.current = compute;
  lostRef.current = onLost;

  const update = useCallback(() => {
    const next = computeRef.current();
    if (!next) {
      lostRef.current();
      return;
    }
    setPosition((previous) =>
      previous &&
      previous.top === next.top &&
      previous.left === next.left &&
      previous.placement === next.placement
        ? previous
        : next,
    );
  }, []);

  useLayoutEffect(() => {
    update();
  }, [update, anchor]);

  useEffect(() => {
    let frame = 0;
    const schedule = (): void => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };

    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);

    const observer = new ResizeObserver(schedule);
    if (elementRef.current) observer.observe(elementRef.current);

    return () => {
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [update, elementRef]);

  return position;
}

function computeTooltipPosition(rect: DOMRect, element: HTMLElement): Position | null {
  const viewport = getViewportSize();
  if (viewport.width <= 0 || viewport.height <= 0) return null;
  if (
    rect.bottom < 0 ||
    rect.top > viewport.height ||
    rect.right < 0 ||
    rect.left > viewport.width
  ) {
    return null;
  }

  const width = Math.min(element.offsetWidth, viewport.width - VIEWPORT_PADDING * 2);
  const height = Math.min(element.offsetHeight, viewport.height - VIEWPORT_PADDING * 2);
  if (width <= 0 || height <= 0) return null;

  let left = rect.left + rect.width / 2 - width / 2;
  left = clamp(
    left,
    VIEWPORT_PADDING,
    Math.max(VIEWPORT_PADDING, viewport.width - width - VIEWPORT_PADDING),
  );

  let top = rect.bottom + TOOLTIP_GAP;
  let placement: 'above' | 'below' = 'below';

  if (top + height > viewport.height - VIEWPORT_PADDING) {
    const aboveTop = rect.top - TOOLTIP_GAP - height;
    if (aboveTop >= VIEWPORT_PADDING) {
      top = aboveTop;
      placement = 'above';
    } else {
      top = clamp(
        top,
        VIEWPORT_PADDING,
        Math.max(VIEWPORT_PADDING, viewport.height - height - VIEWPORT_PADDING),
      );
      placement = 'above';
    }
  }

  return { top: Math.round(top), left: Math.round(left), placement };
}

function computeIconPosition(rect: DOMRect): Position | null {
  const viewport = getViewportSize();
  if (viewport.width <= 0 || viewport.height <= 0) return null;
  if (
    rect.bottom < 0 ||
    rect.top > viewport.height ||
    rect.right < 0 ||
    rect.left > viewport.width
  ) {
    return null;
  }

  let left = rect.right + ICON_GAP;
  if (left + ICON_SIZE > viewport.width - 4) {
    left = rect.left - ICON_GAP - ICON_SIZE;
  }
  left = clamp(left, 4, Math.max(4, viewport.width - ICON_SIZE - 4));

  let top = rect.top + rect.height / 2 - ICON_SIZE / 2;
  top = clamp(top, 4, Math.max(4, viewport.height - ICON_SIZE - 4));

  return { top: Math.round(top), left: Math.round(left), placement: 'below' };
}

function getViewportSize(): { width: number; height: number } {
  return {
    width: document.documentElement.clientWidth || window.innerWidth,
    height: document.documentElement.clientHeight || window.innerHeight,
  };
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path
        d="M3.5 3.5l9 9M12.5 3.5l-9 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.6v4.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11.3" r="0.9" fill="currentColor" />
    </svg>
  );
}

function TranslateIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"
      />
    </svg>
  );
}
