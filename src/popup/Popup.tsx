import { LanguageSelect } from '../shared/ui/LanguageSelect';
import { useTargetLanguage } from '../shared/ui/useTargetLanguage';

export function Popup() {
  const { language, ready, error, change } = useTargetLanguage();

  const openSettings = (): void => {
    void chrome.runtime.openOptionsPage();
  };

  return (
    <div className="app">
      <header className="brand">
        <img className="brand__icon" src="icons/icon48.png" alt="" width="32" height="32" />
        <div>
          <h1 className="brand__title">ClickTranslate</h1>
          <p className="brand__tagline">Read. Double-click. Learn.</p>
        </div>
      </header>

      <section className="panel card">
        <label className="card__label" htmlFor="target-language">
          Target language
        </label>
        <LanguageSelect
          id="target-language"
          value={language}
          onChange={change}
          disabled={!ready}
        />
        <p className="card__hint">Words and phrases are translated into this language.</p>
        {error ? (
          <p className="card__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <section>
        <h2 className="tips__title">How to use</h2>
        <ul className="tips__list">
          <li>
            <span className="kbd">Double-click</span> a word to translate it in place.
          </li>
          <li>
            Select a phrase, then click the <span className="inline-icon">文</span> button.
          </li>
          <li>
            Press <span className="kbd">Esc</span> or click anywhere to close.
          </li>
        </ul>
      </section>

      <footer className="footer">
        <button type="button" className="link-button" onClick={openSettings}>
          Settings
        </button>
        <span className="footer__dot">•</span>
        <span>Works on any website</span>
      </footer>
    </div>
  );
}
