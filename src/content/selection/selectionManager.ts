import { PHRASE_SELECTION_DELAY_MS } from '../../shared/constants';
import { normalizeWhitespace } from '../../shared/utils';
import { isEditableTarget, isExtensionEvent, isSupportedTextControl } from '../dom';
import { InputAnchor, RangeAnchor } from './anchor';
import { extractContextFromInput, extractContextFromRange } from './context';
import { activeSelection, selectionAtPoint, wordRangeAtPoint } from './deepDom';
import type { SelectionHandlers, SelectionPayload } from './types';
import { expandWordAt, isPhraseSelection, isSingleWord } from './word';

/**
 * Turns native page interactions into word/phrase selections.
 *
 * Listeners are passive and never call preventDefault, so the host page keeps
 * its normal selection and click behaviour.
 */
export class SelectionManager {
  private readonly handlers: SelectionHandlers;
  private readonly disposers: Array<() => void> = [];
  private phraseTimer: number | null = null;
  private active = false;

  constructor(handlers: SelectionHandlers) {
    this.handlers = handlers;
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.addListener('dblclick', this.handleDoubleClick);
    this.addListener('mouseup', this.handleMouseUp);
    this.addListener('keyup', this.handleKeyUp);
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.cancelPhraseTimer();
    for (const dispose of this.disposers.splice(0)) dispose();
  }

  private addListener(type: string, handler: (event: Event) => void): void {
    document.addEventListener(type, handler, { capture: true, passive: true });
    this.disposers.push(() => {
      document.removeEventListener(type, handler, { capture: true });
    });
  }

  private handleDoubleClick = (event: Event): void => {
    const mouse = event as MouseEvent;
    if (mouse.button !== 0 || isExtensionEvent(event)) return;
    this.cancelPhraseTimer();

    const target = mouse.target instanceof Element ? mouse.target : null;
    if (isSupportedTextControl(target)) {
      this.selectInputWord(target);
      return;
    }

    // Shadow DOM first: there the document-level selection is retargeted to the
    // host element, so it has to be read from the shadow root itself.
    let range: Range | null = null;
    let text = '';

    const selected = selectionAtPoint(mouse.clientX, mouse.clientY);
    if (selected) {
      const candidateText = selected.selection.toString().trim();
      if (candidateText && isSingleWord(candidateText)) {
        range = selected.range;
        text = candidateText;
      }
    }

    if (!range || !isSingleWord(text)) {
      const caret = caretRangeFromPoint(mouse.clientX, mouse.clientY);
      const fallback = (caret ? expandWordInRange(caret) : null) ?? wordRangeAtPoint(
        mouse.clientX,
        mouse.clientY,
      );
      if (!fallback) return;
      range = fallback.range;
      text = fallback.word;
    }

    if (!text || !isSingleWord(text)) return;

    this.handlers.onWordSelected({
      kind: 'word',
      text,
      context: extractContextFromRange(range),
      anchor: new RangeAnchor(range),
    });
  };

  private handleMouseUp = (event: Event): void => {
    const mouse = event as MouseEvent;
    if (mouse.button !== 0 || isExtensionEvent(event)) return;

    const target = mouse.target instanceof Element ? mouse.target : null;
    if (isSupportedTextControl(target)) {
      this.schedulePhrase(() => this.readInputPhrase(target));
      return;
    }

    this.schedulePhrase(() => this.readDomPhrase(mouse.clientX, mouse.clientY));
  };

  private handleKeyUp = (event: Event): void => {
    const keyboard = event as KeyboardEvent;
    if (keyboard.key !== 'Shift' && !keyboard.shiftKey) return;
    if (isExtensionEvent(event) || isEditableTarget(keyboard.target)) return;
    this.schedulePhrase(() => this.readDomPhrase());
  };

  private schedulePhrase(read: () => void): void {
    this.cancelPhraseTimer();
    this.phraseTimer = window.setTimeout(() => {
      this.phraseTimer = null;
      read();
    }, PHRASE_SELECTION_DELAY_MS);
  }

  private cancelPhraseTimer(): void {
    if (this.phraseTimer === null) return;
    window.clearTimeout(this.phraseTimer);
    this.phraseTimer = null;
  }

  /** `x`/`y` are given for pointer selections; keyboard selections omit them. */
  private readDomPhrase(x?: number, y?: number): void {
    const atPoint = x !== undefined && y !== undefined ? selectionAtPoint(x, y) : null;
    const found = atPoint ?? activeSelection();
    if (!found) return;

    const text = found.selection.toString().trim();
    if (!isPhraseSelection(text)) return;

    const range = found.range;
    const anchor = new RangeAnchor(range);
    if (!anchor.getRect()) return;

    this.emitPhrase(text, extractContextFromRange(range), anchor);
  }

  private readInputPhrase(input: HTMLInputElement | HTMLTextAreaElement): void {
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    if (end <= start) return;

    const text = input.value.slice(start, end).trim();
    if (!isPhraseSelection(text)) return;

    const anchor = new InputAnchor(input, start, end);
    if (!anchor.getRect()) return;

    this.emitPhrase(text, extractContextFromInput(input, start, end), anchor);
  }

  private emitPhrase(
    text: string,
    context: string,
    anchor: SelectionPayload['anchor'],
  ): void {
    this.handlers.onPhraseCandidate({
      kind: 'phrase',
      text: normalizeWhitespace(text),
      context,
      anchor,
    });
  }

  private selectInputWord(input: HTMLInputElement | HTMLTextAreaElement): void {
    const value = input.value;
    if (!value) return;

    const selectionStart = input.selectionStart ?? 0;
    const selectionEnd = input.selectionEnd ?? selectionStart;
    let start = selectionStart;
    let end = selectionEnd;
    let text = value.slice(start, end).trim();

    if (!isSingleWord(text)) {
      const expanded = expandWordAt(value, start);
      if (!expanded) return;
      start = expanded.start;
      end = expanded.end;
      text = expanded.word;
    }

    if (!text || !isSingleWord(text)) return;

    this.handlers.onWordSelected({
      kind: 'word',
      text,
      context: extractContextFromInput(input, start, end),
      anchor: new InputAnchor(input, start, end),
    });
  }
}

function expandWordInRange(range: Range): { range: Range; word: string } | null {  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return null;

  const content = node.textContent ?? '';
  const expanded = expandWordAt(content, Math.min(range.startOffset, content.length));
  if (!expanded) return null;

  const wordRange = document.createRange();
  wordRange.setStart(node, expanded.start);
  wordRange.setEnd(node, expanded.end);
  return { range: wordRange, word: expanded.word };
}

function caretRangeFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  if (typeof doc.caretRangeFromPoint === 'function') {
    return doc.caretRangeFromPoint(x, y);
  }

  if (typeof doc.caretPositionFromPoint === 'function') {
    const position = doc.caretPositionFromPoint(x, y);
    if (!position) return null;
    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    range.collapse(true);
    return range;
  }

  return null;
}
