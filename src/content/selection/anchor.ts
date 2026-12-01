import { getInputSelectionRect } from './inputSelection';

/** Something the tooltip can be anchored to; the rect is re-read as needed. */
export interface SelectionAnchor {
  getRect(): DOMRect | null;
}

export class RangeAnchor implements SelectionAnchor {
  private readonly range: Range;

  constructor(range: Range) {
    this.range = range.cloneRange();
  }

  getRect(): DOMRect | null {
    const { startContainer } = this.range;
    if (!startContainer.isConnected) return null;

    try {
      const rects = this.range.getClientRects();
      const rect = rects.length > 0 ? rects[rects.length - 1] : this.range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return null;
      return rect;
    } catch {
      return null;
    }
  }
}

export class ElementAnchor implements SelectionAnchor {
  private readonly element: Element;

  constructor(element: Element) {
    this.element = element;
  }

  getRect(): DOMRect | null {
    if (!this.element.isConnected) return null;
    const rect = this.element.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return rect;
  }
}

/**
 * Anchor for input/textarea selections. The caret rectangle is measured with
 * a hidden mirror and cached until the control moves or scrolls.
 */
export class InputAnchor implements SelectionAnchor {
  private readonly input: HTMLInputElement | HTMLTextAreaElement;
  private readonly start: number;
  private readonly end: number;
  private cachedKey = '';
  private cachedRect: DOMRect | null = null;

  constructor(input: HTMLInputElement | HTMLTextAreaElement, start: number, end: number) {
    this.input = input;
    this.start = start;
    this.end = end;
  }

  getRect(): DOMRect | null {
    if (!this.input.isConnected) return null;

    const elementRect = this.input.getBoundingClientRect();
    if (elementRect.width === 0 && elementRect.height === 0) return null;

    const key = [
      elementRect.left,
      elementRect.top,
      elementRect.width,
      elementRect.height,
      this.input.scrollLeft,
      this.input.scrollTop,
      this.input.value.length,
      this.start,
      this.end,
    ].join(':');

    if (key === this.cachedKey) return this.cachedRect;

    this.cachedKey = key;
    this.cachedRect = getInputSelectionRect(this.input, this.start, this.end) ?? elementRect;
    return this.cachedRect;
  }
}
