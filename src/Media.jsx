import { useEffect, useRef, useState } from 'react';

// Real project media only: screenshots from each repo, the datathon demo clip,
// and charts drawn from project result files.

// Full-page captures are taller than 4:3; crop those from the top so the
// thumbnail shows the headline band, not the middle of a scroll.
export function Shot({ src, alt = '', className = '', ...rest }) {
  const [tall, setTall] = useState(false);
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`shot${tall ? ' shot--tall' : ''} ${className}`}
      onLoad={(e) => setTall(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth > 0.8)}
      {...rest}
    />
  );
}

// Slab card face: crossfades through the screenshots every few seconds with a
// slow drift. Tall captures pan top to bottom instead. Paused off screen.
export function CardMedia({ media, paused }) {
  const [i, setI] = useState(0);
  const n = media.images.length;

  useEffect(() => {
    if (paused || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 5200);
    return () => clearInterval(t);
  }, [paused, n]);

  return (
    <span className={`cmedia${paused ? ' is-paused' : ''}${media.tall ? ' cmedia--pan' : ''}`}>
      {media.images.map((src, k) => (
        <Shot key={src} src={src} className={`cmedia__img${k === i ? ' is-on' : ''}`} />
      ))}
      {media.chart && <span className="cmedia__tag">Chart from project results</span>}
    </span>
  );
}

// Modal gallery: the demo clip (if any) first, then every screenshot, with a
// thumbnail strip. Arrow keys move between items.
export function Gallery({ media, title }) {
  const items = [...(media.video ? [{ video: media.video }] : []), ...media.images.map((src) => ({ src }))];
  const [i, setI] = useState(0);
  const stripRef = useRef(null);
  const cur = items[i];

  useEffect(() => {
    if (items.length < 2) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') setI((x) => (x + 1) % items.length);
      if (e.key === 'ArrowLeft') setI((x) => (x - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items.length]);

  useEffect(() => {
    stripRef.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [i]);

  return (
    <div className="gallery">
      <div className="gallery__stage">
        {cur.video ? (
          <video key={cur.video} src={cur.video} autoPlay muted loop playsInline controls className="gallery__main" />
        ) : (
          <div className="gallery__scroll" key={cur.src}>
            <img src={cur.src} alt={`${title}: screenshot ${i + (media.video ? 0 : 1)}`} className="gallery__main" />
          </div>
        )}
        {media.chart && <span className="gallery__tag">Chart drawn from the project&apos;s result files</span>}
      </div>
      {items.length > 1 && (
        <div className="gallery__strip" ref={stripRef}>
          {items.map((it, k) => (
            <button
              type="button"
              key={it.src || it.video}
              className={`gallery__thumb${k === i ? ' is-on' : ''}`}
              onClick={() => setI(k)}
              aria-label={it.video ? 'Demo video' : `Screenshot ${k + 1}`}
              aria-pressed={k === i}
            >
              {it.video ? (
                <span className="gallery__play" aria-hidden="true">
                  <svg viewBox="0 0 16 16">
                    <path d="M5 3.5v9l7.5-4.5z" />
                  </svg>
                </span>
              ) : (
                <Shot src={it.src} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
