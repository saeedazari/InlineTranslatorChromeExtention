import { LanguageSelect } from '../shared/ui/LanguageSelect';
import { useTargetLanguage } from '../shared/ui/useTargetLanguage';

export function Options() {
  const { language, ready, error, change } = useTargetLanguage();
  const version = chrome.runtime.getManifest().version;

  return (
    <main className="page">
      <header className="page__header">
        <img className="page__icon" src="icons/icon128.png" alt="" width="52" height="52" />
        <div>
          <h1 className="page__title">ClickTranslate</h1>
          <p className="page__tagline">Translate words and phrases while you read.</p>
        </div>
      </header>

      <section className="panel">
        <h2 className="panel__title">Translation</h2>
        <div className="field">
          <div>
            <label className="field__label" htmlFor="target-language">
              Target language
            </label>
            <p className="field__hint">
              Words and phrases are translated into this language. The setting syncs across your
              signed-in Chrome browsers.
            </p>
            {error ? (
              <p className="field__error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <LanguageSelect
            id="target-language"
            value={language}
            onChange={change}
            disabled={!ready}
          />
        </div>
      </section>

      <section className="panel">
        <h2 className="panel__title">How to use</h2>
        <ol className="steps">
          <li>Double-click any word on a webpage to see its translation.</li>
          <li>Select several words, then click the small translate button next to the selection.</li>
          <li>
            Press <span className="kbd">Esc</span> or click outside the tooltip to close it.
          </li>
        </ol>
        <p className="note">
          Your selection is kept in place while the tooltip is open, so you can keep reading
          without losing context.
        </p>
      </section>

      <section className="panel">
        <h2 className="panel__title">Privacy &amp; permissions</h2>
        <ul className="privacy">
          <li>Only the word or phrase you explicitly select is sent to Google Translate.</li>
          <li>Translations are cached locally for 30 days to reduce requests.</li>
          <li>No account, no API key, no analytics, no remote code.</li>
          <li>
            Permissions: <strong>storage</strong> for your language setting and access to
            translate.googleapis.com for translations.
          </li>
        </ul>
      </section>

      <footer className="page__footer">Version {version} · Built for language learners</footer>
    </main>
  );
}
