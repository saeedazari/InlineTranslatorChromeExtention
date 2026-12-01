# ClickTranslate

Translate any word or selected phrase in place, while you read, without leaving the page.
Built for language learning through natural reading.

- **Double-click a word** → a dictionary-style tooltip shows only that word's translation.
- **Select a phrase** → a small translate button appears next to the selection; click it.
- Target language default: **Persian (fa)** — changeable in one place.
- No account, no API key, no backend, no analytics, no remote code.

## Install (Chrome)

1. Build the extension:

   ```bash
   npm install
   npm run build
   ```

2. Open `chrome://extensions/`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the **`dist`** folder in this project.
5. Pin ClickTranslate to the toolbar if you like. Reload any tab that was already open — content
   scripts only inject into pages loaded after installation.

`dist/` is a complete, self-contained extension: `manifest.json`, `background.js` (service worker),
`content.js` (content script), `popup.html`, `options.html`, `assets/` and `icons/`.

## Usage

| Action | Result |
| --- | --- |
| Double-click a word | Tooltip with that word's translation |
| Drag-select several words | Small translate button next to the selection |
| Click the button | Tooltip with the phrase's translation |
| Click outside the tooltip | Tooltip closes |
| Press `Esc` | Tooltip closes |
| Double-click inside an input / textarea | Word translation for that control |

The word or phrase is never modified, highlighted or re-wrapped on the page: the tooltip lives in
its own Shadow DOM host, so the host page's text and DOM stay untouched.

## Settings

Exactly one setting exists: **Target language**. It is stored in `chrome.storage.sync` and is
available in both the toolbar popup and the options page.

Supported targets: Persian, English, German, French, Spanish, Arabic, Turkish, Russian, Chinese,
Japanese, Korean, Italian, Portuguese. Default: Persian.

## How it works

```
popup/options ──▶ chrome.storage.sync ──▶ content script (language)
                                             │
                        selection ──▶ runtime message
                                             ▼
                                   service worker
                                  ├── IndexedDB cache (30 days)
                                  └── Google Translate provider
                                             │
                                   https://translate.googleapis.com/…
```

- **Selection detection** (`src/content/selection/`) turns double-clicks and drag selections into
  `{ text, context, anchor }`. The surrounding sentence is extracted without cloning or modifying
  page content, and supports the same behaviour inside `<input>` / `<textarea>`.
- **Tooltip** (`src/content/tooltip/`) is React rendered into a Shadow DOM root. It positions
  itself next to the selection, flips above/below near viewport edges, follows scroll/resize, and
  reacts to light/dark `prefers-color-scheme`. Target-language direction (RTL/LTR) is applied to
  the translation text only.
- **Service worker** (`src/background/`) owns all network and cache work, because content scripts
  inherit the host page's CORS rules while a worker with `host_permissions` does not.
- **Translation service** (`src/services/translation/`) validates input, looks in the cache,
  de-duplicates identical in-flight requests, calls the provider, and writes successful results
  back to the cache.
- **Cache** (`src/services/cache/`) is IndexedDB, keyed by provider + target language + text +
  context hash. Entries expire after 30 days and are pruned hourly. Any IndexedDB failure degrades
  to a cache miss — never to a broken translation.

### Replacing the translation provider

`TranslationProvider` (`src/services/translation/types.ts`) is a two-method interface:
`id` and `translate(input, signal)`. Implement it, then change the single factory in
`src/services/translation/index.ts`:

```ts
export function createTranslationProvider(): TranslationProvider {
  return new MyProvider();
}
```

Nothing else in the extension knows which service is used. The default
`GoogleTranslateProvider` targets Google's **unofficial** `translate_a/single` endpoint, which is
not a guaranteed public API and may change or throttle at any time.

## Development

```bash
npm run dev        # Vite dev server for the popup/options markup
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + popup/options pages + content script + service worker
npm run icons      # regenerate PNG icons
```

The build uses three Vite configs because the three extension contexts have different constraints:
`vite.config.ts` builds the HTML pages, `vite.content.config.ts` builds a single classic IIFE
bundle for the content script (Chrome does not inject ES modules there), and
`vite.background.config.ts` builds the classic service-worker bundle.

### Local harness

`dev/harness/` serves the built content script and worker on an ordinary web page with a small
`chrome` API stub and a mock of the translate endpoint, so the real code can be exercised without
installing the extension:

```bash
npm run build
node dev/harness/server.mjs     # http://127.0.0.1:5178/
```

The harness page includes a mock-mode selector (success / slow / server error / 429 / invalid
response), a light/dark override, a cache-clear button, RTL content, viewport-edge content, inputs,
and a host-page button to confirm normal interactions still work.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Saves the single target-language setting in `chrome.storage.sync` |
| `https://translate.googleapis.com/*` | Lets the service worker call the translation endpoint |
| Content script on `http://*/*`, `https://*/*` | Needed to read the selection on the pages you read |

There is no `tab`/`activeTab`, no history, no bookmarks and no analytics. Only the text you
explicitly select (plus its surrounding sentence, used for disambiguation and for the cache key) is
sent to the translation service. Translations are cached locally for 30 days.

## Error handling

The tooltip always resolves to a state: loading, translation, or a short message with an optional
**Try again** button. Handled cases include offline, request timeout, 429 rate limiting, service
unavailable, invalid response, empty or too-long selections, and an extension update invalidating
the page's context (reload the page). Loading never continues indefinitely: each request has an
8 s provider timeout and a 12 s content-script round-trip timeout.

Restricted origins (`chrome://`, `edge://`, the Chrome Web Store, other extensions' pages) are
skipped by the browser and by the content script itself.

## Known limitations

- The Google endpoint is unofficial. If it is blocked or changes its response shape, the tooltip
  shows a clear error; the provider is a single file, so switching services is straightforward.
- Google's endpoint translates the given text; it does not accept a separate context parameter.
  Context is captured and kept in the request/cache identity so a provider that supports
  context-aware translation can use it, but the default provider cannot disambiguate from it.
- Text inside **open** shadow roots is supported (sites like msn.com render articles that way); the
  selection is read from the shadow root itself and the tooltip still mounts in the top document.
- Closed shadow roots and canvas-rendered text cannot be read.
- The content script runs in the top frame only, so text inside cross-origin iframes is not
  translated.
