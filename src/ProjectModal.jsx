import { useEffect, useRef } from 'react';
import { Gallery } from './Media.jsx';

// Field-notes view for one project, on a native <dialog> so focus stays
// inside and Esc closes it. Phones get it as a full-height sheet (CSS).
export default function ProjectModal({ project, onClose, renderDetails, renderHero, eyebrow }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (project && !d.open) {
      d.showModal();
      // The dialog element is reused, so start every project at the top.
      d.scrollTop = 0;
      document.documentElement.classList.add('has-modal');
    }
    if (!project && d.open) d.close();
  }, [project]);

  useEffect(() => {
    const d = ref.current;
    const handle = () => {
      document.documentElement.classList.remove('has-modal');
      onClose();
    };
    d.addEventListener('close', handle);
    return () => d.removeEventListener('close', handle);
  }, [onClose]);

  const name = project ? project.short || project.node || project.title : '';

  return (
    <dialog
      ref={ref}
      className="fieldnotes"
      aria-labelledby="fieldnotes-title"
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
    >
      {project && (
        <div className="fieldnotes__inner">
          <div className="fieldnotes__bar">
            <span className="fieldnotes__crumb">Field notes / {name}</span>
            <button type="button" className="fieldnotes__close" onClick={() => ref.current.close()} aria-label="Close">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {project.media ? (
            <div className="fieldnotes__hero">
              <Gallery key={project.title} media={project.media} title={name} />
            </div>
          ) : (
            renderHero?.(project) && <div className="fieldnotes__hero">{renderHero(project)}</div>
          )}
          <div className="fieldnotes__body">
            <p className="fieldnotes__eyebrow">{eyebrow(project)}</p>
            <h2 id="fieldnotes-title" className="fieldnotes__title">
              {project.title}
            </h2>
            {project.award && <p className="fieldnotes__award">{project.award}</p>}
            <p className="fieldnotes__metric">
              <strong>{project.metric.value}</strong> {project.metric.label}
            </p>
            {renderDetails(project)}
          </div>
        </div>
      )}
    </dialog>
  );
}
