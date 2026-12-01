import { expandWordAt } from './word';

/**
 * Shadow-DOM aware hit testing and selection lookup.
 *
 * Many reading sites (msn.com, for example) render article text inside open
 * shadow roots. There, `document.elementFromPoint` only reports the host
 * element, `document.caretRangeFromPoint` returns the host instead of a text
 * node, and `window.getSelection()` retargets to a collapsed range — so the
 * plain document-level APIs silently find nothing. These helpers descend
 * through open shadow roots to reach the real text and selection.
 */

const MAX_SHADOW_DEPTH = 12;
const RANGE_TOLERANCE = 12;

export interface PointSelection {
  selection: Selection;
  range: Range;
}

export interface ShadowChain {
  /** Shadow roots crossed between the document and the element, outermost first. */
  roots: ShadowRoot[];
  /** Deepest element found under the point. */
  element: Element | null;
}

/** Walk open shadow roots down to the deepest element under a viewport point. */
export function shadowChainAtPoint(x: number, y: number): ShadowChain {
  const roots: ShadowRoot[] = [];
  let element = document.elementFromPoint(x, y);

  for (let depth = 0; depth < MAX_SHADOW_DEPTH; depth += 1) {
    const shadow = element?.shadowRoot;
    if (!shadow || typeof shadow.elementFromPoint !== 'function') break;

    const inner = shadow.elementFromPoint(x, y);
    if (!inner || inner === element) break;

    roots.push(shadow);
    element = inner;
  }

  return { roots, element };
}

export function deepElementFromPoint(x: number, y: number): Element | null {
  return shadowChainAtPoint(x, y).element;
}

/**
 * A live, non-collapsed selection near a viewport point.
 * The document is checked first, then every shadow root crossed at the point.
 */
export function selectionAtPoint(x: number, y: number): PointSelection | null {
  const direct = liveSelectionIn(document, x, y);
  if (direct) return direct;

  const { roots } = shadowChainAtPoint(x, y);
  for (const root of [...roots].reverse()) {
    const found = liveSelectionIn(root, x, y);
    if (found) return found;
  }

  return null;
}

/**
 * The live selection wherever it was made, including keyboard selections
 * inside shadow trees (where the document-level selection is retargeted to a
 * host element).
 */
export function activeSelection(): PointSelection | null {
  const direct = liveSelectionIn(document);
  if (direct) return direct;

  const seen = new Set<ShadowRoot>();
  let node: Node | null = window.getSelection()?.focusNode ?? null;

  for (let depth = 0; depth < MAX_SHADOW_DEPTH && node; depth += 1) {
    const root = node.getRootNode?.();
    if (!(root instanceof ShadowRoot) || seen.has(root)) break;
    seen.add(root);

    const found = liveSelectionIn(root);
    if (found) return found;

    const inner = selectionOf(root);
    node = inner?.focusNode ?? inner?.anchorNode ?? null;
  }

  return null;
}

/**
 * Caret-equivalent word lookup that works inside shadow trees: find the text
 * node under the point by measuring character boxes.
 */
export function wordRangeAtPoint(x: number, y: number): { range: Range; word: string } | null {
  const element = deepElementFromPoint(x, y);
  if (!element) return null;

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const found = wordRangeInTextNode(node as Text, x, y);
    if (found) return found;
  }

  return null;
}

/** True when any rectangle of the range contains the point (with tolerance). */
export function isRangeNearPoint(range: Range, x: number, y: number): boolean {
  try {
    const rects = range.getClientRects();
    for (const rect of Array.from(rects)) {
      if (
        x >= rect.left - RANGE_TOLERANCE &&
        x <= rect.right + RANGE_TOLERANCE &&
        y >= rect.top - RANGE_TOLERANCE &&
        y <= rect.bottom + RANGE_TOLERANCE
      ) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function liveSelectionIn(
  root: Document | ShadowRoot,
  x?: number,
  y?: number,
): PointSelection | null {
  const selection = selectionOf(root);
  if (!selection || selection.rangeCount === 0) return null;

  let range: Range;
  try {
    range = selection.getRangeAt(0);
  } catch {
    return null;
  }

  // A selection inside a shadow tree reports `isCollapsed: true` because the
  // document-level selection is retargeted to the host; the range itself is
  // accurate, so check the range instead of the selection.
  if (range.collapsed || !range.toString().trim()) return null;
  if (!range.startContainer.isConnected) return null;
  if (x !== undefined && y !== undefined && !isRangeNearPoint(range, x, y)) return null;

  return { selection, range };
}

function selectionOf(root: Document | ShadowRoot): Selection | null {
  if (root instanceof Document) {
    return root.getSelection?.() ?? window.getSelection();
  }

  const shadowSelection = (root as ShadowRoot & { getSelection?: () => Selection | null })
    .getSelection;
  return typeof shadowSelection === 'function' ? shadowSelection.call(root) : null;
}

function wordRangeInTextNode(
  node: Text,
  x: number,
  y: number,
): { range: Range; word: string } | null {
  const text = node.textContent ?? '';
  if (!text.trim()) return null;

  const whole = document.createRange();
  whole.selectNodeContents(node);
  const isNearNode = Array.from(whole.getClientRects()).some((rect) => containsPoint(rect, x, y));
  if (!isNearNode) return null;

  const probe = document.createRange();
  let offset = -1;

  for (let index = 0; index < text.length; index += 1) {
    if (/\s/u.test(text.charAt(index))) continue;
    probe.setStart(node, index);
    probe.setEnd(node, index + 1);
    if (containsPoint(probe.getBoundingClientRect(), x, y)) {
      offset = index;
      break;
    }
  }

  if (offset < 0) return null;

  const expanded = expandWordAt(text, offset);
  if (!expanded) return null;

  const range = document.createRange();
  range.setStart(node, expanded.start);
  range.setEnd(node, expanded.end);
  return { range, word: expanded.word };
}

function containsPoint(rect: DOMRect, x: number, y: number): boolean {
  const tolerance = 2;
  return (
    x >= rect.left - tolerance &&
    x <= rect.right + tolerance &&
    y >= rect.top - tolerance &&
    y <= rect.bottom + tolerance
  );
}
