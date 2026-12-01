import { clamp } from '../../shared/utils';

/** CSS properties copied from the control into the measuring mirror. */
const MIRROR_PROPERTIES = [
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant',
  'font-stretch',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'text-indent',
  'text-transform',
  'text-align',
  'direction',
  'tab-size',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
];

/**
 * Approximate the on-screen rectangle of a selection inside an
 * `<input>`/`<textarea>` by measuring a hidden, style-isolated mirror.
 *
 * The mirror lives in its own shadow root so page CSS cannot distort the
 * measurement. It is created and removed synchronously.
 */
export function getInputSelectionRect(
  input: HTMLInputElement | HTMLTextAreaElement,
  start: number,
  end: number,
): DOMRect | null {
  const elementRect = input.getBoundingClientRect();
  if (elementRect.width === 0 && elementRect.height === 0) return null;

  const computed = getComputedStyle(input);
  const isTextarea = input instanceof HTMLTextAreaElement;
  const borderLeft = parseFloat(computed.borderLeftWidth) || 0;
  const borderTop = parseFloat(computed.borderTopWidth) || 0;
  const paddingLeft = parseFloat(computed.paddingLeft) || 0;
  const paddingRight = parseFloat(computed.paddingRight) || 0;
  const contentWidth = Math.max(0, input.clientWidth - paddingLeft - paddingRight);

  const value = input.value;
  const safeStart = clamp(start, 0, value.length);
  const safeEnd = clamp(end, safeStart, value.length);

  const host = document.createElement('div');
  host.style.cssText =
    'all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0; overflow: visible; visibility: hidden; pointer-events: none; z-index: -2147483648;';

  let shadow: ShadowRoot;
  try {
    shadow = host.attachShadow({ mode: 'open' });
  } catch {
    return null;
  }

  const mirror = document.createElement('div');
  mirror.style.cssText = [
    'position: absolute',
    'top: 0',
    'left: 0',
    'margin: 0',
    'border: 0',
    'box-sizing: content-box',
    `width: ${contentWidth}px`,
    `white-space: ${isTextarea ? 'pre-wrap' : 'pre'}`,
    `overflow-wrap: ${isTextarea ? 'break-word' : 'normal'}`,
    `word-break: ${computed.wordBreak || 'normal'}`,
  ].join(';');

  for (const property of MIRROR_PROPERTIES) {
    mirror.style.setProperty(property, computed.getPropertyValue(property));
  }

  mirror.appendChild(document.createTextNode(value.slice(0, safeStart)));
  const marker = document.createElement('span');
  marker.textContent = safeEnd > safeStart ? value.slice(safeStart, safeEnd) : '\u200b';
  mirror.appendChild(marker);

  shadow.appendChild(mirror);

  try {
    document.body.appendChild(host);

    const mirrorRect = mirror.getBoundingClientRect();
    const markerRect = marker.getBoundingClientRect();
    const lineHeight = parseFloat(computed.lineHeight);

    const left =
      elementRect.left + borderLeft + (markerRect.left - mirrorRect.left) - input.scrollLeft;
    const top = elementRect.top + borderTop + (markerRect.top - mirrorRect.top) - input.scrollTop;
    const height = markerRect.height || (Number.isFinite(lineHeight) ? lineHeight : 16);
    const width = Math.max(markerRect.width, 2);

    return new DOMRect(left, top, width, height);
  } catch {
    return null;
  } finally {
    host.remove();
  }
}
