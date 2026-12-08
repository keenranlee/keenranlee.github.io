import { useI18n } from '@/i18n';

export function Marquee() {
  const { t } = useI18n();
  const words = t.marquee.words;

  return (
    <section className="marquee-band" aria-label="Keenran Lee">
      <div className="marquee-band__track">
        {[0, 1].map((group) => (
          <div className="marquee-band__group" key={group} aria-hidden={group === 1}>
            {words.map((word, index) => (
              <span className="marquee-band__item" key={`${group}-${word}-${index}`}>
                {word}
                <span className="marquee-band__star">✳</span>
              </span>
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">{words.join(', ')}</span>
    </section>
  );
}
