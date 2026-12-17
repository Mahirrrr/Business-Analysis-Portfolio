import { useEffect, useRef, useState } from 'react';
import { asset } from './asset.js';
import { music, shows } from './data.js';
import PokemonGame from './PokemonGame.jsx';


function PokemonCard() {
  return (
    <div className="hob-card hob-poke">
      <div className="poke-badge">
        <img src={asset('/hobbies/pokemon/unbound-logo.webp')} alt="Pokémon Unbound" />
        <span>My team</span>
      </div>
      <PokemonGame />
    </div>
  );
}

function MusicCard() {
  const [embed, setEmbed] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setEmbed(true), { rootMargin: '200px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  return (
    <div className="hob-card hob-music" ref={ref}>
      <div className="hob-card__head">
        <span className="hob-card__kicker">Music</span>
        <span className="hob-card__note">Minor in audio production</span>
      </div>
      <div className="hob-music__top">
        <img className="hob-music__disc" src={asset(`/vinyl/${encodeURIComponent('Magdalena Bay Imaginal Disk.webp')}`)} alt="" aria-hidden="true" />
        <div className="hob-music__links">
          <a className="cert-view" href={music.playlist} target="_blank" rel="noreferrer">
            My current favorite playlist <span className="cert-view__arrow">→</span>
          </a>
          <a className="cert-view" href={music.profile} target="_blank" rel="noreferrer">
            Me on Spotify <span className="cert-view__arrow">→</span>
          </a>
        </div>
      </div>
      <div className="hob-music__embed">
        {embed && (
          <iframe
            title="Mahir's favorite playlist on Spotify"
            src={music.playlistEmbed}
            width="100%"
            height="152"
            loading="lazy"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          />
        )}
      </div>
    </div>
  );
}

// Real photos from Wikimedia Commons (free licenses; author and license in
// each image's title). Old Trafford's pitch is the backdrop; hovering cycles
// through the club's landmarks behind the crest.
const UNITED_PHOTOS = [
  { src: 'trinity', alt: 'The United Trinity statue of Best, Law and Charlton', credit: 'David Dixon, CC BY-SA 2.0' },
  { src: 'busby', alt: 'Sir Matt Busby statue at Old Trafford', credit: 'edwin.11, CC BY 2.0' },
  { src: 'clock', alt: 'The Munich clock, stopped at 6 February 1958', credit: 'Aloba Øyvind Vik, public domain' },
  { src: 'fergie', alt: 'Sir Alex Ferguson statue at Old Trafford', credit: 'Seanpaune, CC BY-SA 3.0' },
  { src: 'stadium', alt: 'Old Trafford, east stand', credit: 'Валерий Дед, CC BY 3.0' },
];

function UnitedCard() {
  const [on, setOn] = useState(-1);
  const timer = useRef(0);
  const start = () => {
    clearInterval(timer.current);
    setOn(0);
    timer.current = setInterval(() => setOn((i) => (i + 1) % UNITED_PHOTOS.length), 1600);
  };
  const stop = () => {
    clearInterval(timer.current);
    setOn(-1);
  };
  useEffect(() => () => clearInterval(timer.current), []);

  return (
    <div
      className={`hob-card hob-united${on >= 0 ? ' is-live' : ''}`}
      onMouseEnter={start}
      onMouseLeave={stop}
      onClick={() => (on >= 0 ? setOn((i) => (i + 1) % UNITED_PHOTOS.length) : start())}
    >
      <img
        className="hob-united__bg"
        src={asset('/hobbies/united/inside.webp')}
        alt=""
        title="Old Trafford. Photo: André Zahn, CC BY-SA 2.0 DE, via Wikimedia Commons"
      />
      {UNITED_PHOTOS.map((ph, i) => (
        <img
          key={ph.src}
          className={`hob-united__photo${i === on ? ' is-on' : ''}`}
          src={asset(`/hobbies/united/${ph.src}.webp`)}
          alt={ph.alt}
          title={`${ph.alt}. Photo: ${ph.credit}, via Wikimedia Commons`}
          loading="lazy"
        />
      ))}
      <div className="hob-card__head">
        <span className="hob-card__kicker">Football</span>
      </div>
      <div className="hob-united__crest">
        <img src={asset('/hobbies/united-crest.svg')} alt="Manchester United crest" />
      </div>
      <p className="hob-united__name">Manchester United</p>
    </div>
  );
}

// YouTube's IFrame API, loaded once on first use.
let ytReady;
function loadYouTube() {
  if (!ytReady) {
    ytReady = new Promise((resolve) => {
      if (window.YT?.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return ytReady;
}

// A plain clip player: a stretch of each show's official trailer, scaled past
// the frame edge so YouTube's title bar and logo sit outside it. Black covers
// it until the picture is actually moving. Arrows (or a swipe) change show.
function TvCard() {
  const [ch, setCh] = useState(0);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(false);
  const [near, setNear] = useState(false);
  // Autoplay refused (iOS Low Power Mode): show the trailer's thumbnail and
  // let a tap start it instead of leaving the frame black.
  const [blocked, setBlocked] = useState(false);
  const tvRef = useRef(null);
  const hostRef = useRef(null);
  const player = useRef(null);
  const chRef = useRef(0);
  const touch = useRef(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      setNear(e.isIntersecting);
      const p = player.current;
      if (p?.playVideo) e.isIntersecting ? p.playVideo() : p.pauseVideo();
    }, { rootMargin: '150px' });
    io.observe(tvRef.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near || player.current) return;
    let cancelled = false;
    let poll = 0;
    loadYouTube().then((YT) => {
      if (cancelled) return;
      const s = shows[chRef.current];
      player.current = new YT.Player(hostRef.current, {
        videoId: s.yt,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, cc_load_policy: 0, start: s.start, end: s.end },
        events: {
          onReady: (e) => {
            e.target.mute();
            e.target.playVideo();
          },
          onStateChange: (e) => {
            const cur = shows[chRef.current];
            if (e.data === YT.PlayerState.PLAYING) {
              // Captions follow the viewer's YouTube setting; a TV shows none.
              e.target.unloadModule?.('captions');
              e.target.unloadModule?.('cc');
              // YouTube shows its title bar and logo for the first ~3s of
              // play; keep the cover on until they've faded.
              setTimeout(() => setLive(true), 3200);
            }
            // Loop the chosen stretch instead of letting YouTube show its end screen.
            if (e.data === YT.PlayerState.ENDED) e.target.seekTo(cur.start, true), e.target.playVideo();
          },
        },
      });
      poll = setInterval(() => {
        const p = player.current;
        const cur = shows[chRef.current];
        if (p?.getCurrentTime && p.getCurrentTime() >= cur.end - 0.4) p.seekTo(cur.start, true);
      }, 400);
    });
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [near]);

  useEffect(() => () => player.current?.destroy?.(), []);

  useEffect(() => {
    if (!near || live) return;
    const t = setTimeout(() => setBlocked(true), 5000);
    return () => clearTimeout(t);
  }, [near, live, ch]);
  useEffect(() => {
    if (live) setBlocked(false);
  }, [live]);

  const change = (step = 1) => {
    const next = (chRef.current + step + shows.length) % shows.length;
    chRef.current = next;
    setCh(next);
    setLive(false);
    const s = shows[next];
    player.current?.loadVideoById?.({ videoId: s.yt, startSeconds: s.start, endSeconds: s.end });
  };

  const toggleSound = () => {
    const p = player.current;
    if (!p?.unMute) return;
    if (sound) p.mute();
    else p.unMute(), p.setVolume(60);
    setSound(!sound);
  };

  const show = shows[ch];

  return (
    <div className="hob-card hob-tv">
      <div className="hob-card__head">
        <span className="hob-card__kicker">Currently watching</span>
      </div>
      <div
        className="clip"
        ref={tvRef}
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
          if (Math.abs(dx) > 30) change(dx < 0 ? 1 : -1);
        }}
      >
        <div className="clip__video" aria-hidden="true" style={{ '--zoom': show.zoom || 1.36 }}>
          <div ref={hostRef} />
        </div>
        {blocked && !live ? (
          <button
            type="button"
            className="clip__cover clip__cover--still"
            style={{ backgroundImage: `url(https://i.ytimg.com/vi/${show.yt}/hqdefault.jpg)` }}
            onClick={() => player.current?.playVideo?.()}
            aria-label={`Play the ${show.title} trailer`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
          </button>
        ) : (
          <span className={`clip__cover${live ? ' is-off' : ''}`} aria-hidden="true" />
        )}
      </div>
      <div className="clip__bar">
        <span className="clip__title" aria-live="polite">
          {show.title}
        </span>
        <span className="clip__ctrls">
          <button type="button" onClick={() => change(-1)} aria-label="Previous show">
            <svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
          </button>
          <button type="button" onClick={() => change(1)} aria-label="Next show">
            <svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
          </button>
          <button type="button" className={sound ? 'is-on' : ''} onClick={toggleSound} aria-label={sound ? 'Mute' : 'Turn sound on'} aria-pressed={sound}>
            {sound ? (
              <svg viewBox="0 0 16 16"><path d="M3 6h2.5L9 3v10L5.5 10H3zM11.5 5.5a3.5 3.5 0 0 1 0 5M13 4a5.5 5.5 0 0 1 0 8" /></svg>
            ) : (
              <svg viewBox="0 0 16 16"><path d="M3 6h2.5L9 3v10L5.5 10H3zM11.5 6.5l3 3M14.5 6.5l-3 3" /></svg>
            )}
          </button>
        </span>
      </div>
    </div>
  );
}

export default function Hobbies() {
  return (
    <section className="section hobbies" id="hobbies">
      <h2 className="section__title">Off the clock</h2>
      <div className="hob-grid">
        <MusicCard />
        <UnitedCard />
        <TvCard />
        <PokemonCard />
      </div>
    </section>
  );
}
