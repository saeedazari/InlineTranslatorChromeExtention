import { MAX_CONTEXT_LENGTH } from '../../shared/constants';
import { clamp, normalizeWhitespace, truncate } from '../../shared/utils';

const BLOCK_SELECTOR =
  'p, li, dd, dt, blockquote, figcaption, td, th, h1, h2, h3, h4, h5, h6, article, section, div, pre, main';
const SENTENCE_END = /[.!?…؟۔。！？\n\r]/u;

/**
 * Extract the sentence (or a bounded window) around a DOM selection without
 * touching or cloning the host page's content.
 */
export function extractContextFromRange(range: Range): string {
  try {
    const startNode = range.startContainer;
    const element =
      startNode.nodeType === Node.ELEMENT_NODE
        ? (startNode as Element)
        : startNode.parentElement;
    if (!element) return '';

    const block = findContextBlock(element);
    const raw = block.textContent ?? '';
    if (!raw) return '';

    const prefix = document.createRange();
    prefix.selectNodeContents(block);
    prefix.setEnd(range.startContainer, range.startOffset);

    const start = prefix.toString().length;
    const end = start + range.toString().length;
    return extractContextFromText(raw, start, end);
  } catch {
    return '';
  }
}

/** Context for selections made inside an input/textarea value. */
export function extractContextFromInput(
  input: HTMLInputElement | HTMLTextAreaElement,
  start: number,
  end: number,
): string {
  return extractContextFromText(input.value, start, end);
}

export function extractContextFromText(raw: string, start: number, end: number): string {
  if (!raw) return '';

  const safeStart = clamp(start, 0, raw.length);
  const safeEnd = clamp(end, safeStart, raw.length);
  const half = Math.floor(MAX_CONTEXT_LENGTH / 2);
  const windowStart = Math.max(0, safeStart - half);
  const windowEnd = Math.min(raw.length, safeEnd + half);

  let sliceStart = windowStart;
  for (let index = safeStart; index > windowStart; index -= 1) {
    if (SENTENCE_END.test(raw.charAt(index - 1))) {
      sliceStart = index;
      break;
    }
  }

  let sliceEnd = windowEnd;
  for (let index = safeEnd; index < windowEnd; index += 1) {
    if (SENTENCE_END.test(raw.charAt(index))) {
      sliceEnd = index + 1;
      break;
    }
  }

  const context = truncate(
    normalizeWhitespace(raw.slice(sliceStart, sliceEnd)),
    MAX_CONTEXT_LENGTH,
  );
  return context;
}

function findContextBlock(element: Element): Element {
  let current: Element | null = element;
  while (current && current !== document.body && current !== document.documentElement) {
    if (current.matches(BLOCK_SELECTOR) && (current.textContent ?? '').trim().length > 0) {
      return current;
    }
    current = current.parentElement;
  }
  return element.closest('p, li, article, section, main') ?? document.body;
}
