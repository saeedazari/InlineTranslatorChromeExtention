/** DOM helpers shared by the content-script modules. */

export const EXTENSION_HOST_ATTRIBUTE = 'data-clicktranslate-root';

/** True when an event originated inside ClickTranslate's own shadow UI. */
export function isExtensionEvent(event: Event): boolean {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  for (const node of path) {
    if (node instanceof Element && node.hasAttribute(EXTENSION_HOST_ATTRIBUTE)) {
      return true;
    }
  }
  return false;
}

const SUPPORTED_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  '',
]);

export function isTextControl(
  element: Element | null,
): element is HTMLInputElement | HTMLTextAreaElement {
  return element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement;
}

/** Password/number/date inputs do not expose usable selection information. */
export function isSupportedTextControl(
  element: Element | null,
): element is HTMLInputElement | HTMLTextAreaElement {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) {
    return SUPPORTED_INPUT_TYPES.has(element.type.toLowerCase());
  }
  return false;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (isTextControl(target)) return true;
  return target.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]') !== null;
}
