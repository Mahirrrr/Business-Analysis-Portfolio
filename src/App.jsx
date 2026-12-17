import { useCallback, useEffect, useRef, useState } from 'react';
import { projects, ventures, projectCategories, certificates, featuredCertificates, uniInvolvement, contacts } from './data.js';
import { asset } from './asset.js';
import Cursor from './Cursor.jsx';
import { BillSnagHero, BillSnagNotes, SanguineHero, SanguineNotes } from './Sanguine.jsx';
import Intro, { shouldPlayIntro } from './Intro.jsx';
import BestHand from './GradedCards.jsx';
import ProjectModal from './ProjectModal.jsx';
import Finder, { morph } from './Finder.jsx';
import ProjectPicker, { rankProjects } from './ProjectPicker.jsx';
import Hobbies from './Hobbies.jsx';
import { LinkedInIcon, MailIcon, GitHubIcon } from './Icons.jsx';

// The slab cards, in this order: six graded projects plus the two products in progress.
const GRADED_ORDER = ['Second Look', 'ShowMe', 'BillSnag', 'Sanguine', 'Finance RAG', 'DFW Bank Risk', 'LoRA Fine-Tune', 'DFW Freight'];
const gradedProjects = projects.filter((p) => p.graded);
const bestCards = GRADED_ORDER.map((s) => [...gradedProjects, ...ventures].find((p) => p.short === s)).filter(Boolean);

const NAV_LINKS = [
  ['Projects', '#best-work'],
  ['Certifications', '#certificates'],
  ['Hobbies', '#hobbies'],
];

function Nav() {
  const [theme, setTheme] = useState('dark');
  const [activeHref, setActiveHref] = useState(null);

  useEffect(() => {
    const sections = [...document.querySelectorAll('main > section')];
    if (!sections.length) return;

    const NAV_OFFSET = 80;
    let raf = 0;

    const updateTheme = () => {
      raf = 0;
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= NAV_OFFSET) {
          current = section;
        }
      }
      setTheme(current.dataset.theme === 'dark' ? 'dark' : 'light');
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateTheme);
    };

    updateTheme();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const sections = NAV_LINKS.map(([, href]) => document.querySelector(href)).filter(Boolean);
    if (!sections.length) return;

    const NAV_OFFSET = 120;
    let raf = 0;

    const updateActive = () => {
      raf = 0;
      let current = null;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= NAV_OFFSET) {
          current = section;
        }
      }
      setActiveHref(current ? `#${current.id}` : null);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateActive);
    };

    updateActive();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header className="nav" data-theme={theme}>
      <a className="nav__brand" href="#top">
        Mahir Abdullah
      </a>
      <div className="nav__right">
        <nav className="nav__links">
          {NAV_LINKS.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className={activeHref === href ? 'is-active' : ''}
              onClick={() => setActiveHref(href)}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="nav__icons">
          <a className="nav__icon" href={contacts.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
            <LinkedInIcon />
          </a>
          <a className="nav__icon" href={`mailto:${contacts.email}`} aria-label="Email">
            <MailIcon />
          </a>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const heroRef = useRef(null);
  const videoRef = useRef(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  // iOS Low Power Mode (and some data-saver settings) refuse to autoplay any
  // <video>, but still animate images. When that happens, swap in the same
  // loop as an animated WebP (downloaded only in this case).
  const [stillMode, setStillMode] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // React sets `muted` as a JS property but never reflects it as a real
    // HTML attribute. Safari's autoplay policy checks the attribute itself
    // (not just the property), so without this it silently refuses to
    // autoplay on iOS even though video.muted is already true.
    video.setAttribute('muted', '');
    video.setAttribute('autoplay', '');
    video.setAttribute('playsinline', '');
    video.muted = true;
    // Keep the video fully transparent (a plain poster <img> sits behind it)
    // until playback genuinely starts. If autoplay gets blocked (e.g. iOS
    // Low Power Mode), this avoids ever painting Safari's native
    // tap-to-play button over the hero — it just stays a static image.
    let fallback = 0;
    const onPlaying = () => {
      clearTimeout(fallback);
      setVideoPlaying(true);
    };
    video.addEventListener('playing', onPlaying);
    const tryPlay = () =>
      video.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setStillMode(true);
      });
    tryPlay();
    // Belt and braces: if the video is ready but still not playing a second
    // later, autoplay was blocked without a rejection.
    const onReady = () => {
      fallback = setTimeout(() => video.paused && setStillMode(true), 1000);
    };
    video.addEventListener('canplay', onReady, { once: true });
    document.addEventListener('visibilitychange', tryPlay);
    return () => {
      clearTimeout(fallback);
      document.removeEventListener('visibilitychange', tryPlay);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onReady);
    };
  }, []);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    let raf = 0;

    const update = () => {
      raf = 0;
      const progress = Math.min(1, Math.max(0, window.scrollY / window.innerHeight));
      el.style.setProperty('--hero-progress', progress.toFixed(4));
      // Phone browsers paint the status bar and the space round their
      // toolbars with the page colour (or theme-color). Match the hero's sky
      // while it fills the screen, the paper colour after.
      const atHero = window.scrollY < window.innerHeight * 0.15;
      if (document.documentElement.classList.contains('at-hero') !== atHero) {
        document.documentElement.classList.toggle('at-hero', atHero);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', atHero ? '#cfe08c' : '#ffffff');
      }
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section className="hero" id="top" data-theme="dark" ref={heroRef}>
      <img
        className="hero__bg hero__bg-poster"
        style={{ opacity: videoPlaying ? 0 : 1 }}
        src={`${asset('/video/hero-bg-poster.jpg')}?v=4`}
        alt=""
        aria-hidden="true"
      />
      {stillMode && !videoPlaying && (
        <img className="hero__bg" src={asset('/video/hero-bg-anim.webp')} alt="" aria-hidden="true" />
      )}
      <video
        ref={videoRef}
        className="hero__bg"
        style={{ opacity: videoPlaying ? 1 : 0 }}
        autoPlay
        muted
        loop
        playsInline
        poster={`${asset('/video/hero-bg-poster.jpg')}?v=4`}
      >
        <source src={`${asset('/video/hero-bg.mp4')}?v=4`} type="video/mp4" />
        <source src={`${asset('/video/hero-bg.webm')}?v=4`} type="video/webm" />
      </video>
      <div className="hero__scrim" />
      <div className="hero__content">
        <p className="hero__eyebrow" data-glow="Business Analytics & AI · Dallas, TX">
          Business Analytics &amp; AI · Dallas, TX
        </p>
        <h1 className="hero__name">
          <span className="hero__name-line" data-glow="MAHIR">
            MAHIR
          </span>
          <span className="hero__name-line" data-glow="ABDULLAH">
            ABDULLAH
          </span>
        </h1>
        <p className="hero__sub" data-glow="I turn messy data into stories worth telling.">
          I turn messy data into stories worth telling.
        </p>
      </div>
    </section>
  );
}

function About({ onOpen }) {
  return (
    <section className="section" id="about">
      <div className="about__grid">
        <div className="about__intro">
          <h2 className="section__title">About Me</h2>
          <p className="about__text">
          Hey! My name is Mahir, and I am a Business Analytics &amp; Artificial Intelligence
          junior based in Dallas, with a minor in audio production. I am building toward a career in analytics and this site is
          where I showcase the projects I have been working on. I enjoy using data to explore
          things I am genuinely interested in, whether that is Premier League football, my own
          music listening habits, or whatever catches my attention next. Each project reflects a
          different tool or technique I have been learning, from SQL and BigQuery to Python and
          Tableau.
          </p>
        </div>
        <BestHand items={bestCards} onOpen={onOpen} />
      </div>
    </section>
  );
}

const categoryLabel = Object.fromEntries(projectCategories.map((c) => [c.id, c.label]));

// Full write-up behind every project view. Private repos offer a walkthrough instead of a link.
function ProjectDetails({ project }) {
  const walkthrough = `mailto:${contacts.email}?subject=${encodeURIComponent(`Walkthrough: ${project.title}`)}`;
  return (
    <div className="project-details">
      <p>{project.description}</p>
      <div className="tags">
        {project.skills.map((s) => (
          <span className="tag" key={s}>
            {s}
          </span>
        ))}
      </div>
      <div className="card__footer">
        <span className="card__tools">{project.tools.join(' · ')}</span>
        {project.link && (
          <a className="link cert-view" href={project.link.href} target="_blank" rel="noreferrer">
            {project.link.label} <span className="cert-view__arrow">→</span>
          </a>
        )}
        {project.repo ? (
          <a className="link cert-view" href={project.repo} target="_blank" rel="noreferrer">
            View Repository <span className="cert-view__arrow">→</span>
          </a>
        ) : (
          <a className="link cert-view" href={walkthrough}>
            Private repo · ask for a walkthrough <span className="cert-view__arrow">→</span>
          </a>
        )}
      </div>
    </div>
  );
}

const sanguineCount = projects.filter((p) => p.series === 'sanguine').length;
const bestTitles = gradedProjects.map((p) => p.title);

// Nothing shows until the visitor answers (or skips) the question card. Then
// a short working line plays and the card opens into a Finder window.
function Projects({ onOpen }) {
  // Every visit starts at the question card; answers are never restored.
  const [answers, setAnswers] = useState({});

  const asked = Boolean(answers.done);
  const ranked = asked && answers.role ? rankProjects(projects, answers) : [];
  const summary = [answers.role?.label, answers.follow?.label].filter(Boolean).join(' · ');
  const label = ranked.length ? summary : '';
  // ask: the question card. thinking: card plus a working line. finder: the
  // card turns into a Finder window; closing the window turns it back.
  const [view, setView] = useState(() => (asked ? 'finder' : 'ask'));

  useEffect(() => {
    if (!asked || view !== 'ask') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setView('thinking');
    const t = setTimeout(() => morph(() => setView('finder')), reduced ? 0 : 1100);
    return () => clearTimeout(t);
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps

  const closeFinder = () =>
    morph(() => {
      setAnswers({});
      setView('ask');
    });

  return (
    <section className="section section--claude" id="projects">
      <div className="claude__head">
        <h2 className="section__title">All Projects</h2>
        <p className="claude__sub">
          {projects.length} projects, {sanguineCount} of them on one real app. Answer two questions and I&apos;ll pull the ones that fit.
        </p>
      </div>

      {view !== 'finder' && <ProjectPicker answers={answers} setAnswers={setAnswers} />}
      {view === 'thinking' && <Thinking />}
      {view === 'finder' && (
        <>
          {answers.role && !ranked.length && (
            <p className="picker__summary" aria-live="polite">
              Nothing matched “{summary}”, so here&apos;s everything.
            </p>
          )}
          <Finder
            key={summary || 'all'}
            projects={projects}
            matches={ranked}
            label={label}
            bestTitles={bestTitles}
            onOpen={onOpen}
            onClose={closeFinder}
          />
        </>
      )}
    </section>
  );
}

// Claude Code's working line: a pulsing orange glyph and a status word.
const GLYPHS = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
function Thinking() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 110);
    return () => clearInterval(t);
  }, []);
  return (
    <p className="thinking" role="status">
      <span className="thinking__glyph" aria-hidden="true">
        {GLYPHS[i % GLYPHS.length]}
      </span>
      <span className="thinking__word">Opening Finder…</span>
    </p>
  );
}

function FeaturedCertCard({ cert }) {
  return (
    <div className="cert-featured">
      <img className="cert-featured__badge" src={cert.badge} alt={`${cert.title} badge`} />
      <div className="cert-featured__body">
        <span className="cert-featured__issuer">{cert.issuer}</span>
        <h3 className="cert-featured__title">{cert.title}</h3>
        <a className="link cert-view" href={cert.link} target="_blank" rel="noreferrer">
          View Credential <span className="cert-view__arrow">→</span>
        </a>
      </div>
    </div>
  );
}

function CertRow({ cert }) {
  return (
    <div className="cert-row">
      {cert.icon ? (
        <img className="cert-row__icon" src={cert.icon} alt={`${cert.issuer} logo`} />
      ) : (
        <span className="cert-row__icon cert-row__icon--initial" aria-hidden="true">
          {cert.issuer[0]}
        </span>
      )}
      <span className="cert-row__title">{cert.title}</span>
      <span className="cert-row__issuer">{cert.issuer}</span>
      <a className="link cert-view cert-row__link" href={cert.link} target="_blank" rel="noreferrer">
        View <span className="cert-view__arrow">→</span>
      </a>
    </div>
  );
}

function Certificates() {
  return (
    <section className="section section--alt" id="certificates">
      <h2 className="section__title">Certifications</h2>
      <div className="cert-featured-row">
        {featuredCertificates.map((c) => (
          <FeaturedCertCard cert={c} key={c.title} />
        ))}
      </div>
      <div className="cert-list">
        {certificates.map((c) => (
          <CertRow cert={c} key={c.title} />
        ))}
      </div>
      <UniInvolvement />
    </section>
  );
}

// Sits under the certifications, in the same section, to keep the page short.
function UniInvolvement() {
  return (
    <div className="uni" id="uni-involvement">
      <h3 className="uni__title">Uni involvement</h3>
      <div className="uni-list">
        {uniInvolvement.map((u) => (
          <div className="uni-row" key={u.title}>
            <img className="uni-row__icon" src={u.icon} alt={`${u.title} logo`} />
            <span className="uni-row__title">{u.title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Newsletter() {
  useEffect(() => {
    window.ml_webform_success_44623520 = function () {
      const $ = window.ml_jQuery || window.jQuery;
      if (!$) return;
      $('.ml-subscribe-form-44623520 .row-success').show();
      $('.ml-subscribe-form-44623520 .row-form').hide();
    };

    const script = document.createElement('script');
    script.src = 'https://groot.mailerlite.com/js/w/webforms.min.js?v83147fa8ce2d95cb73ece7f28b469519';
    script.async = true;
    document.body.appendChild(script);

    fetch('https://assets.mailerlite.com/jsonp/2563553/forms/195230173296067815/takel').catch(() => {});

    return () => {
      document.body.removeChild(script);
      delete window.ml_webform_success_44623520;
    };
  }, []);

  return (
    <div id="mlb2-44623520" className="ml-form-embedContainer ml-subscribe-form ml-subscribe-form-44623520">
      <div className="ml-form-align-center">
        <div className="ml-form-embedWrapper embedForm">
          <div className="ml-form-embedBody ml-form-embedBodyDefault row-form">
            <div className="ml-form-embedContent">
              <h4>Get notified when Sanguine ships</h4>
            </div>
            <form
              className="ml-block-form"
              action="https://assets.mailerlite.com/jsonp/2563553/forms/195230173296067815/subscribe"
              method="post"
              target="_blank"
            >
              <div className="ml-form-formContent">
                <div className="ml-form-fieldRow ml-last-item">
                  <div className="ml-field-group ml-field-email ml-validate-email ml-validate-required">
                    <input
                      aria-label="email"
                      aria-required="true"
                      type="email"
                      className="form-control"
                      name="fields[email]"
                      placeholder="Email"
                      autoComplete="email"
                    />
                  </div>
                </div>
              </div>
              <input type="hidden" name="ml-submit" value="1" />
              <div className="ml-form-embedSubmit">
                <button type="submit" className="primary">
                  Notify me →
                </button>
                <button disabled style={{ display: 'none' }} type="button" className="loading">
                  <div className="ml-form-embedSubmitLoad" />
                  <span className="sr-only">Loading...</span>
                </button>
              </div>
              <input type="hidden" name="anticsrf" value="true" />
            </form>
          </div>
          <div className="ml-form-successBody row-success" style={{ display: 'none' }}>
            <div className="ml-form-successContent">
              <h4>Thank you!</h4>
              <p>You have successfully joined our subscriber list.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Contact() {
  return (
    <section className="section section--alt contact" id="contact" aria-label="Contact">
      <div className="contact__inner">
        <div className="contact__bar">
          <p className="contact__id">
            <span className="contact__name">Mahir Abdullah</span>
            <span className="contact__place">Dallas, TX</span>
          </p>
          <div className="contact__links">
            <a className="contact__icon" href={`mailto:${contacts.email}`}>
              <MailIcon />
              Email
            </a>
            <a className="contact__icon" href={contacts.github} target="_blank" rel="noreferrer" aria-label="GitHub">
              <GitHubIcon />
            </a>
            <a className="contact__icon" href={contacts.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
              <LinkedInIcon />
            </a>
          </div>
        </div>
        <div className="contact__notify">
          <p className="contact__label">Sanguine, my music app. Get a note when it ships</p>
          <Newsletter />
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [intro] = useState(shouldPlayIntro);
  const [revealed, setRevealed] = useState(!intro);
  const [introDone, setIntroDone] = useState(!intro);
  const [open, setOpen] = useState(null);
  const reveal = useCallback(() => setRevealed(true), []);
  const finish = useCallback(() => setIntroDone(true), []);
  const close = useCallback(() => setOpen(null), []);

  return (
    <>
      {!introDone && <Intro onReveal={reveal} onDone={finish} />}
      <Cursor />
      <div className={`page${intro ? ' page--intro' : ''}${revealed ? ' is-revealed' : ''}`}>
        <Nav />
        <main>
          <Hero />
          <About onOpen={setOpen} />
          <Projects onOpen={setOpen} />
          <Certificates />
          <Hobbies />
          <Contact />
        </main>
      </div>
      <ProjectModal
        project={open}
        onClose={close}
        renderHero={(p) => (p.notes === 'sanguine' ? <SanguineHero /> : p.notes === 'billsnag' ? <BillSnagHero /> : null)}
        renderDetails={(p) =>
          p.notes === 'sanguine' ? <SanguineNotes /> : p.notes === 'billsnag' ? <BillSnagNotes /> : <ProjectDetails project={p} />
        }
        eyebrow={(p) => (p.graded ? `${p.graded.event} · ${p.graded.grade}` : [categoryLabel[p.category], p.node].filter(Boolean).join(' · '))}
      />
    </>
  );
}
