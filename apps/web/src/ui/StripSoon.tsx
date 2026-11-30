/**
 * The medicine strip camera is not built yet. It is shown so people know it is coming, and says so plainly: it does not
 * pretend to read anything (reading a strip needs a vision model and a key, see the roadmap).
 */
export function StripSoon() {
  return (
    <div className="card soft strip-soon" role="group" aria-label="Capture the medicine strip, coming soon">
      <span className="strip-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8a2 2 0 0 1 2-2h1.5l1.2-1.6A1 1 0 0 1 9.5 4h5a1 1 0 0 1 .8.4L16.5 6H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
          <circle cx="12" cy="12.5" r="3.2" />
        </svg>
      </span>
      <span className="strip-text"><b>Capture the medicine strip</b><span>Take a photo of the strip and Kaabil will read the name and strength for you.</span></span>
      <span className="tag accent">Coming soon</span>
    </div>
  );
}
