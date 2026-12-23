import { useTranslation } from 'react-i18next';

const LABELS: Record<string, string> = {
  en: 'EN',
  es: 'ES',
  hi: 'हिंदी',
};

const LanguageToggle = ({ langs = ['en', 'es', 'hi'] }: { langs?: string[] }) => {
  const { i18n } = useTranslation();
  const current = i18n.resolvedLanguage ?? i18n.language;
  return (
    <div className="seg text-[13px]!">
      {langs.map((lng) => (
        <button
          key={lng}
          type="button"
          onClick={() => void i18n.changeLanguage(lng)}
          className="seg-item px-2.5! py-1!"
          aria-pressed={current === lng}
        >
          {LABELS[lng] ?? lng.toUpperCase()}
        </button>
      ))}
    </div>
  );
};

export default LanguageToggle;
