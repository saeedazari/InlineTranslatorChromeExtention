/** Endpoint used by the default (unofficial) Google Translate provider. */
export const GOOGLE_TRANSLATE_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single';

/** Hard timeout for a single provider request. */
export const REQUEST_TIMEOUT_MS = 8_000;

/** Timeout for the content script -> service worker round trip. */
export const MESSAGE_TIMEOUT_MS = REQUEST_TIMEOUT_MS + 4_000;

/** Successful translations are cached for 30 days. */
export const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** How often expired cache entries are swept. */
export const CACHE_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

/** Longest text (in characters) accepted for translation. */
export const MAX_SELECTION_LENGTH = 800;

/** Longest context snippet sent along with a selection. */
export const MAX_CONTEXT_LENGTH = 400;

/** Block elements larger than this are sampled around the selection. */
export const MAX_CONTEXT_SOURCE_LENGTH = 20_000;

/** Tooltip / icon spacing and viewport padding (CSS pixels). */
export const TOOLTIP_GAP = 10;
export const VIEWPORT_PADDING = 8;
export const ICON_SIZE = 30;
export const ICON_GAP = 8;

/** Delay before a phrase selection is considered complete. */
export const PHRASE_SELECTION_DELAY_MS = 150;
