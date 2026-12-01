import { LANGUAGES, type LanguageCode } from '../languages';

export interface LanguageSelectProps {
  id: string;
  value: LanguageCode;
  onChange(language: LanguageCode): void;
  disabled?: boolean;
}

export function LanguageSelect({ id, value, onChange, disabled }: LanguageSelectProps) {
  return (
    <div className="select-wrap">
      <select
        id={id}
        className="select"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as LanguageCode)}
      >
        {LANGUAGES.map((language) => (
          <option key={language.code} value={language.code}>
            {language.name} — {language.nativeName}
          </option>
        ))}
      </select>
      <svg
        className="select-chevron"
        viewBox="0 0 12 12"
        width="12"
        height="12"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M2.5 4.5L6 8l3.5-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
