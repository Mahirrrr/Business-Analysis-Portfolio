import { useEffect, useMemo, useRef, useState } from 'react';

// Recreates Claude's "ask the user a question" card: header tabs per question,
// numbered options with a title and a grey description, a free-text "Other"
// row, keyboard numbers, and a final step that shows the answer. The answers
// pick which projects show underneath.

const ROLE = {
  id: 'role',
  header: 'Role',
  question: 'What are you hiring for?',
  options: [
    { id: 'analyst', label: 'Data or BI analyst', description: 'Dashboards, SQL, reporting, statistics, Excel models.' },
    { id: 'ai', label: 'AI or machine learning', description: 'RAG, fine-tuning, agents, model evaluation, classic ML.' },
    { id: 'engineering', label: 'Data engineering', description: 'Pipelines, dbt, Databricks, Airflow, automation.' },
    { id: 'business', label: 'Business, product or consulting', description: 'Strategy, operations, requirements, industry problems.' },
  ],
};

const FOLLOW_UP = {
  analyst: {
    header: 'Tools',
    question: 'Which tools matter most for the role?',
    options: [
      { id: 'bi', label: 'Power BI or Tableau', description: 'Star schemas, DAX, published dashboards.', tags: ['powerbi', 'tableau', 'dashboards'] },
      { id: 'sql', label: 'SQL and dbt', description: 'Warehouse SQL, tested dbt models, reconciliations.', tags: ['sql', 'dbt'] },
      { id: 'py', label: 'Python and statistics', description: 'Experiments, forecasting, significance tests.', tags: ['stats', 'forecasting', 'experimentation', 'python'] },
      { id: 'excel', label: 'Excel and VBA', description: 'Workbooks, Power Query, scenario models.', tags: ['excel'] },
    ],
  },
  ai: {
    header: 'Focus',
    question: 'What kind of AI work is it?',
    options: [
      { id: 'rag', label: 'RAG and LLM apps', description: 'Retrieval, grounding, evaluation against real answers.', tags: ['rag', 'llm-eval'] },
      { id: 'ft', label: 'Fine-tuning', description: 'LoRA on open models, training loops in PyTorch.', tags: ['finetune', 'pytorch'] },
      { id: 'agents', label: 'Agents and tool calling', description: 'Voice agents, MCP servers, multimodal calls.', tags: ['agents', 'multimodal'] },
      { id: 'ml', label: 'Classic machine learning', description: 'Ranking, regression, gradient boosting on tabular data.', tags: ['ml'] },
    ],
  },
  engineering: {
    header: 'Stack',
    question: 'Which part of the stack?',
    options: [
      { id: 'dbt', label: 'dbt and DuckDB', description: 'Modeled, tested transformations over millions of rows.', tags: ['dbt'] },
      { id: 'spark', label: 'Databricks and Spark', description: 'Medallion lakehouse, Delta Lake, data-quality gates.', tags: ['databricks'] },
      { id: 'orch', label: 'Orchestration and monitoring', description: 'Airflow schedules, uptime checks, runbooks.', tags: ['airflow', 'operations'] },
      { id: 'lowcode', label: 'Low-code automation', description: 'Alteryx, Power Automate, Power Apps, SharePoint.', tags: ['lowcode', 'alteryx'] },
    ],
  },
  business: {
    header: 'Industry',
    question: 'Which industry is the team in?',
    options: [
      { id: 'fin', label: 'Finance and banking', description: 'Bank risk, SEC filings, cost models.', tags: ['finance', 'banking', 'real-estate'] },
      { id: 'sc', label: 'Supply chain and operations', description: 'Freight, siting, routing, fuel prices.', tags: ['supply-chain', 'operations', 'energy', 'optimization'] },
      { id: 'pub', label: 'Healthcare or public sector', description: 'Aid audits, claims, fairness.', tags: ['public-sector', 'healthcare', 'insurance'] },
      { id: 'startup', label: 'Startups and product', description: 'Shipping fast, marketplaces, experiments.', tags: ['startup', 'product', 'marketplace', 'experimentation', 'hackathon'] },
    ],
  },
};

export const ROLE_OPTIONS = ROLE.options;
export const FOLLOW_OPTIONS = Object.fromEntries(Object.entries(FOLLOW_UP).map(([k, v]) => [k, v.options]));

const words = (s) => s.toLowerCase().split(/[^a-z0-9+#.-]+/).filter((w) => w.length > 2);

function textScore(p, query) {
  const hay = [p.title, p.description, ...(p.skills || []), ...(p.tools || []), ...(p.tags || [])].join(' ').toLowerCase();
  return words(query).reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
}

// Score every project against the answers. Role counts once, the follow-up
// tags count more, typed text counts per matching word.
export function rankProjects(projects, answers) {
  const role = answers.role?.id;
  const follow = answers.follow;
  return projects
    .map((p) => {
      const tags = p.tags || [];
      let score = 0;
      if (role && role !== 'other' && tags.includes(role)) score += 2;
      if (follow?.tags) score += 3 * follow.tags.filter((t) => tags.includes(t)).length;
      if (answers.role?.text) score += 3 * textScore(p, answers.role.text);
      if (follow?.text) score += 3 * textScore(p, follow.text);
      return { p, score };
    })
    .filter((x) => x.score > (follow?.tags || follow?.text ? 2 : 0))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);
}

function Kbd({ children }) {
  return <span className="ask__key">{children}</span>;
}

export default function ProjectPicker({ answers, setAnswers }) {
  const [step, setStep] = useState(answers.done ? 2 : answers.role ? 1 : 0);
  const [focus, setFocus] = useState(0);
  const [other, setOther] = useState('');
  const [picked, setPicked] = useState(null);
  const [inView, setInView] = useState(false);
  const otherRef = useRef(null);
  const cardRef = useRef(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setInView(true), io.disconnect()), { threshold: 0.25 });
    io.observe(cardRef.current);
    return () => io.disconnect();
  }, []);

  const followQ = answers.role && answers.role.id !== 'other' ? FOLLOW_UP[answers.role.id] : null;
  const questions = useMemo(() => [ROLE, followQ ? { id: 'follow', ...followQ } : null].filter(Boolean), [followQ]);
  const q = questions[step];
  const optionCount = q ? q.options.length + 1 : 0; // + Other

  // The chosen row flashes for a beat before the next question slides in.
  const choose = (opt) => {
    if (picked) return;
    setPicked(opt.id);
    setTimeout(() => commit(opt), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  };

  const commit = (opt) => {
    setPicked(null);
    const key = step === 0 ? 'role' : 'follow';
    const next = { ...answers, [key]: opt };
    if (step === 0) delete next.follow;
    const hasFollow = step === 0 && opt.id !== 'other';
    if (!hasFollow) next.done = true;
    setAnswers(next);
    setOther('');
    setFocus(0);
    setStep(hasFollow ? 1 : 2);
    // The clicked row unmounts, so keep focus on the card for the next key.
    requestAnimationFrame(() => cardRef.current?.focus({ preventScroll: true }));
  };

  const chooseOther = () => {
    if (!other.trim()) return otherRef.current?.focus();
    choose({ id: 'other', label: other.trim(), text: other.trim() });
  };

  const back = () => {
    if (step === 0) return;
    setFocus(0);
    setStep((s) => (s === 2 && questions.length === 1 ? 0 : s - 1));
    setAnswers((a) => ({ ...a, done: false }));
  };

  const reset = () => {
    setAnswers({});
    setStep(0);
    setFocus(0);
    setOther('');
  };

  useEffect(() => {
    const el = cardRef.current;
    const onKey = (e) => {
      if (picked) return;
      // Listen when focus is in the card, or when the card is mostly on
      // screen and focus isn't somewhere that needs these keys itself (a
      // text field, the Pokémon screen). A click elsewhere on the page leaves
      // focus on that link or button, which used to switch the keys off
      // until a first answer moved focus into the card.
      const active = document.activeElement;
      const inCard = el.contains(active);
      let onControl = false;
      if (!inCard) {
        if (active?.closest?.('input, textarea, select, [contenteditable="true"], [role="application"], dialog')) return;
        const r = el.getBoundingClientRect();
        const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
        if (seen < Math.min(r.height, window.innerHeight) * 0.5) return;
        onControl = !!active?.closest?.('a, button');
      }
      if (document.activeElement === otherRef.current) {
        if (e.key === 'Enter') chooseOther();
        if (e.key === 'Escape') otherRef.current.blur();
        return;
      }
      if (step === 2 || !q) {
        if (e.key === 'Escape') back();
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= q.options.length) return choose(q.options[n - 1]);
      if (n === q.options.length + 1) return otherRef.current?.focus();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        setFocus((f) => (f + d + optionCount) % optionCount);
        // Take focus so Enter answers here rather than pressing whatever
        // link or button was clicked last.
        if (!inCard) el.focus({ preventScroll: true });
      } else if (e.key === 'Enter' && !onControl) {
        e.preventDefault();
        if (focus < q.options.length) choose(q.options[focus]);
        else otherRef.current?.focus();
      } else if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tabs = [...questions.map((x, i) => ({ label: x.header, i })), { label: 'Submit', i: questions.length }];

  return (
    <div className={`ask${inView ? ' is-in' : ''}`} ref={cardRef} tabIndex={-1}>
      <div className="ask__tabs" role="tablist" aria-label="Questions">
        {tabs.map((t) => {
          const answered = t.i < step || (t.i < questions.length && answers.done);
          const current = t.i === Math.min(step, questions.length);
          return (
            <button
              type="button"
              role="tab"
              aria-selected={current}
              key={t.label}
              className={`ask__tab${current ? ' is-current' : ''}${answered ? ' is-answered' : ''}`}
              onClick={() => t.i <= step && (setStep(t.i), setFocus(0))}
              disabled={t.i > step}
            >
              <span className="ask__box" aria-hidden="true">
                {answered && (
                  <svg viewBox="0 0 12 12">
                    <path d="M2.5 6.2 5 8.6l4.5-5" />
                  </svg>
                )}
              </span>
              {t.label}
            </button>
          );
        })}
      </div>

      {q && step < questions.length ? (
        <div className="ask__body" key={step}>
          <p className="ask__question">{q.question}</p>
          <div className="ask__options" role="listbox" aria-label={q.question}>
            {q.options.map((o, i) => {
              const chosen = picked ? picked === o.id : (step === 0 ? answers.role : answers.follow)?.id === o.id;
              return (
                <button
                  type="button"
                  role="option"
                  aria-selected={chosen}
                  key={o.id}
                  className={`ask__option${focus === i ? ' is-focus' : ''}${chosen ? ' is-chosen' : ''}${picked === o.id ? ' is-picked' : ''}`}
                  style={{ '--i': i }}
                  onMouseEnter={() => setFocus(i)}
                  onFocus={() => setFocus(i)}
                  onClick={() => choose(o)}
                >
                  <Kbd>{i + 1}</Kbd>
                  <span className="ask__text">
                    <span className="ask__label">{o.label}</span>
                    <span className="ask__desc">{o.description}</span>
                  </span>
                </button>
              );
            })}
            <div
              className={`ask__option ask__option--other${focus === q.options.length ? ' is-focus' : ''}`}
              style={{ '--i': q.options.length }}
              onMouseEnter={() => setFocus(q.options.length)}
            >
              <Kbd>{q.options.length + 1}</Kbd>
              <input
                ref={otherRef}
                className="ask__input"
                value={other}
                onChange={(e) => setOther(e.target.value)}
                onFocus={() => setFocus(q.options.length)}
                placeholder="Type something else…"
                aria-label="Other: type what you're looking for"
              />
              {other.trim() && (
                <button type="button" className="ask__send" onClick={chooseOther} aria-label="Submit answer">
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="ask__body ask__review" key="review">
          <p className="ask__question">Here's what you picked</p>
          <dl className="ask__answers">
            {questions.map((x) => {
              const a = x.id === 'role' ? answers.role : answers.follow;
              return (
                <div key={x.id} className="ask__answer">
                  <dt>{x.question}</dt>
                  <dd>{a?.label ?? 'Skipped'}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}

      <div className="ask__foot">
        <span className="ask__hint">
          {step < questions.length ? (
            <>
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to navigate · <Kbd>Enter</Kbd> to select · <Kbd>Esc</Kbd> to go back
            </>
          ) : (
            <>Your matches are in the folder below</>
          )}
        </span>
        <span className="ask__actions">
          {step > 0 && (
            <button type="button" className="ask__btn ask__btn--ghost" onClick={back}>
              Back
            </button>
          )}
          {step < questions.length ? (
            <button
              type="button"
              className="ask__btn ask__btn--ghost"
              onClick={() => {
                setAnswers((a) => ({ ...a, done: true }));
                setStep(questions.length);
              }}
            >
              Skip
            </button>
          ) : (
            <button type="button" className="ask__btn ask__btn--primary" onClick={reset}>
              Start over
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
