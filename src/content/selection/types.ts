import type { SelectionAnchor } from './anchor';

export type SelectionKind = 'word' | 'phrase';

/** A selection that is ready to be translated. */
export interface SelectionPayload {
  kind: SelectionKind;
  /** Word or phrase to translate. */
  text: string;
  /** Sentence around the selection, sent to the provider for disambiguation. */
  context: string;
  anchor: SelectionAnchor;
}

export interface SelectionHandlers {
  /** Double-click on a word. */
  onWordSelected(payload: SelectionPayload): void;
  /** Multi-word selection; show the small translate button. */
  onPhraseCandidate(payload: SelectionPayload): void;
}
