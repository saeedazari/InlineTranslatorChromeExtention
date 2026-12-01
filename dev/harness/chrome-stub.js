/*
 * Minimal `chrome` API stub used by the local harness.
 * It implements only what the extension touches: runtime messaging and
 * chrome.storage.sync (promise based, like MV3).
 */
(() => {
  const messageListeners = [];
  const storageListeners = [];
  const storage = { targetLanguage: 'fa' };

  const runtime = {
    id: 'clicktranslate-harness',
    lastError: undefined,
    getManifest: () => ({ version: '1.0.0' }),
    openOptionsPage: () => {
      window.open('/options.html', '_blank');
    },
    onMessage: {
      addListener: (listener) => messageListeners.push(listener),
      removeListener: (listener) => {
        const index = messageListeners.indexOf(listener);
        if (index >= 0) messageListeners.splice(index, 1);
      },
    },
    onInstalled: { addListener: () => undefined },
    onStartup: { addListener: () => undefined },
    sendMessage: (message) =>
      new Promise((resolve, reject) => {
        if (messageListeners.length === 0) {
          reject(new Error('Could not establish connection. Receiving end does not exist.'));
          return;
        }

        let responded = false;
        const sendResponse = (response) => {
          if (responded) return;
          responded = true;
          resolve(response);
        };

        let async = false;
        for (const listener of messageListeners) {
          try {
            if (listener(message, { id: 'harness' }, sendResponse) === true) async = true;
          } catch (error) {
            console.error('[harness] message listener threw', error);
          }
        }

        if (!async) {
          setTimeout(() => {
            if (!responded) resolve(undefined);
          }, 0);
        }
      }),
  };

  const syncArea = {
    get: async (key) => {
      const keys = Array.isArray(key) ? key : [key];
      const result = {};
      for (const item of keys) {
        if (item in storage) result[item] = storage[item];
      }
      return result;
    },
    set: async (items) => {
      const changes = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: storage[key], newValue: value };
        storage[key] = value;
      }
      for (const listener of storageListeners) listener(changes, 'sync');
    },
  };

  const chromeObject = (window.chrome = window.chrome || {});
  chromeObject.runtime = runtime;
  chromeObject.storage = {
    sync: syncArea,
    onChanged: {
      addListener: (listener) => storageListeners.push(listener),
      removeListener: (listener) => {
        const index = storageListeners.indexOf(listener);
        if (index >= 0) storageListeners.splice(index, 1);
      },
    },
  };

  window.__harness = {
    storage,
    messageListeners,
    storageListeners,
  };
})();
