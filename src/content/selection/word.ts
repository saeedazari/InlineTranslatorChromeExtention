import { MAX_SELECTION_LENGTH } from '../../shared/constants';
import { normalizeWhitespace } from '../../shared/utils';

const WORD_CHAR = /[\p{L}\p{N}\p{M}\u200c\u200d'’\-_]/u;
const WORD_CORE = /[\p{L}\p{N}\p{M}\u200c\u200d]/u;
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/u;

export interface WordRange {
  word: string;
  start: number;
  end: number;
}

export function isWordChar(char: string): boolean {
  return char.length > 0 && WORD_CHAR.test(char);
}

/**
 * Expand a caret offset to the full word around it, trimming punctuation.
 * Handles scripts without spaces, apostrophes and Persian ZWNJ.
 */
export function expandWordAt(text: string, index: number): WordRange | null {
  if (!text) return null;

  let position = Math.max(0, Math.min(index, text.length - 1));
  if (!isWordChar(text.charAt(position))) {
    let left = position;
    while (left >= 0 && !isWordChar(text.charAt(left))) left -= 1;
    let right = position;
    while (right < text.length && !isWordChar(text.charAt(right))) right += 1;
    if (left < 0 && right >= text.length) return null;
    position = left >= 0 ? left : right;
  }

  let start = position;
  let end = position + 1;
  while (start > 0 && isWordChar(text.charAt(start - 1))) start -= 1;
  while (end < text.length && isWordChar(text.charAt(end))) end += 1;

  let word = text.slice(start, end);

  const leading = /^[^\p{L}\p{N}\p{M}\u200c\u200d]+/u.exec(word)?.[0].length ?? 0;
  if (leading > 0) {
    word = word.slice(leading);
    start += leading;
  }

  const trailing = /[^\p{L}\p{N}\p{M}\u200c\u200d]+$/u.exec(word)?.[0].length ?? 0;
  if (trailing > 0) {
    word = word.slice(0, -trailing);
    end -= trailing;
  }

  if (!word || !WORD_CORE.test(word)) return null;
  return { word, start, end };
}

/** A double-click target must be a single token (no whitespace). */
export function isSingleWord(text: string): boolean {
  const value = text.trim();
  return value.length > 0 && value.length <= 120 && !/\s/u.test(value);
}

/** A drag selection qualifies as a phrase (spaces or CJK text). */
export function isPhraseSelection(text: string): boolean {
  const value = normalizeWhitespace(text);
  if (value.length < 2 || value.length > MAX_SELECTION_LENGTH) return false;
  return /\s/u.test(value) || CJK.test(value);
}

/** Short label for the tooltip header (full text is kept for translation). */
export function toSourceLabel(text: string, maxLength = 120): string {
  const value = normalizeWhitespace(text);
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}
