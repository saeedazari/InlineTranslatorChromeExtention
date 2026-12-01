/*
 * Harness bootstrap: redirects the real Google endpoint to the local mock and
 * exposes small helpers used by the automated browser checks.
 */
(() => {
  window.__mockMode = 'ok';

  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    if (url.startsWith('https://translate.googleapis.com/translate_a/single')) {
      const source = new URL(url);
      const params = new URLSearchParams();
      params.set('q', source.searchParams.get('q') ?? '');
      params.set('tl', source.searchParams.get('tl') ?? 'fa');
      params.set('mode', window.__mockMode || 'ok');
      return realFetch(`/mock/translate?${params.toString()}`, init);
    }

    return realFetch(input, init);
  };

  const mountShadowDemo = () => {
    const host = document.querySelector('#shadow-host');
    if (!host || host.shadowRoot) return;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        p { margin: 0; font-family: Georgia, serif; font-size: 18px; line-height: 1.8; color: #1f2933; }
      </style>
      <p id="shadow-p">Reading a book in a natural language is slow at first but becomes automatic with practice.</p>
    `;
  };

  const getShadowRoot = () => document.querySelector('#shadow-host')?.shadowRoot ?? null;

  const getHost = () => document.querySelector('clicktranslate-root');

  const readRect = (element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.x,
      y: rect.y,
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    };
  };

  window.__ctTest = {
    setMode(mode) {
      window.__mockMode = mode;
    },

    setTheme(theme) {
      const host = getHost();
      if (!host) return false;
      if (theme === 'auto') host.removeAttribute('data-theme');
      else host.setAttribute('data-theme', theme);
      return true;
    },

    tooltip() {
      const host = getHost();
      const element = host?.shadowRoot?.querySelector('.ct-tooltip');
      if (!element) return null;
      const translation = element.querySelector('.ct-translation');
      return {
        phase: translation
          ? 'success'
          : element.querySelector('.ct-error')
            ? 'error'
            : 'loading',
        text: element.innerText,
        source: element.querySelector('.ct-source')?.textContent ?? null,
        translation: translation?.textContent ?? null,
        dir: translation?.getAttribute('dir') ?? null,
        error: element.querySelector('.ct-error__text')?.textContent ?? null,
        cached: Boolean(element.querySelector('.ct-badge')),
        placement: element.getAttribute('data-placement'),
        visible: getComputedStyle(element).visibility === 'visible',
        rect: readRect(element),
      };
    },

    icon() {
      const host = getHost();
      const element = host?.shadowRoot?.querySelector('.ct-icon');
      if (!element) return null;
      return {
        visible: getComputedStyle(element).visibility === 'visible',
        rect: readRect(element),
      };
    },

    close() {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    },

    selectText(selector, text) {
      const root = document.querySelector(selector);
      if (!root) return false;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const index = node.textContent.indexOf(text);
        if (index >= 0) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + text.length);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          return true;
        }
        node = walker.nextNode();
      }
      return false;
    },

    mouseUp() {
      document.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 10 }),
      );
    },

    /** Selects text inside the harness shadow root, the way a browser would. */
    shadowSelect(text) {
      const root = getShadowRoot();
      if (!root) return false;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const index = node.textContent.indexOf(text);
        if (index >= 0) {
          const range = document.createRange();
          range.setStart(node, index);
          range.setEnd(node, index + text.length);
          const selection = root.getSelection ? root.getSelection() : null;
          if (!selection) return false;
          selection.removeAllRanges();
          selection.addRange(range);
          window.__ctTest._shadowRange = range;
          return true;
        }
        node = walker.nextNode();
      }
      return false;
    },

    shadowClearSelection() {
      getShadowRoot()?.getSelection?.()?.removeAllRanges();
      window.getSelection()?.removeAllRanges();
      return true;
    },

    /** Fires a pointer event at the shadow selection (or a point inside it). */
    shadowDispatch(type) {
      const range = window.__ctTest._shadowRange;
      if (!range) return false;
      const rect = range.getBoundingClientRect();
      const x = rect.left + Math.min(rect.width / 2, 4);
      const y = rect.top + rect.height / 2;
      document.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: x,
          clientY: y,
          detail: type === 'dblclick' ? 2 : 1,
        }),
      );
      return true;
    },

    clickIcon() {
      const host = getHost();
      const element = host?.shadowRoot?.querySelector('.ct-icon');
      if (!element) return false;
      element.click();
      return true;
    },

    clearCache() {
      return new Promise((resolve) => {
        const request = indexedDB.deleteDatabase('clicktranslate');
        request.onsuccess = () => resolve(true);
        request.onerror = () => resolve(false);
        request.onblocked = () => resolve(false);
      });
    },

    async stats() {
      const response = await realFetch('/mock/stats');
      return response.json();
    },

    async resetStats() {
      const response = await realFetch('/mock/reset');
      return response.json();
    },

    storage() {
      return { ...window.__harness.storage };
    },
  };

  mountShadowDemo();

  document.addEventListener('DOMContentLoaded', () => {
    mountShadowDemo();

    const mode = document.getElementById('mode');
    mode?.addEventListener('change', () => {
      window.__mockMode = mode.value;
    });

    const theme = document.getElementById('theme');
    theme?.addEventListener('change', () => {
      window.__ctTest.setTheme(theme.value);
    });

    const clear = document.getElementById('clear-cache');
    clear?.addEventListener('click', async () => {
      await window.__ctTest.clearCache();
      clear.textContent = 'Cache cleared';
      setTimeout(() => {
        clear.textContent = 'Clear cache';
      }, 1200);
    });

    const counter = document.getElementById('host-clicks');
    document.getElementById('host-button')?.addEventListener('click', () => {
      const next = Number(counter?.dataset.count ?? '0') + 1;
      if (counter) {
        counter.dataset.count = String(next);
        counter.textContent = `Host clicks: ${next}`;
      }
    });
  });
})();
