/** The two founders. Names and profile links are the ones in CONTRIBUTORS.md, which is already public. */
const TEAM: { name: string; role: string; github: string; linkedin: string }[] = [
  { name: 'Jagadeesh Babu Damarasingu', role: 'Founding member · app design and screens', github: 'https://github.com/JagadeeshBabuDamarasingu', linkedin: 'https://www.linkedin.com/in/jagadeesh-babu-damarasingu' },
  { name: 'Sai Venu Kiran Bolla', role: 'Founding member · backend and voice', github: 'https://github.com/saivenukiran', linkedin: 'https://www.linkedin.com/in/saivenukiran/' },
];

const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45z" />
  </svg>
);
const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
  </svg>
);

/**
 * The footer on every page, in the usual order: who Kaabil is (brand and one line), where to go, who built it (names, roles, and
 * a bare icon for each profile), then a thin bar with the copyright and what Kaabil is not.
 */
export function SiteFooter() {
  return (
    <footer className="site-foot" aria-label="About Kaabil">
      <div className="site-foot-grid">
        <div className="site-foot-about">
          <a className="site-foot-brand" href="/">kaabil<small>PROTOTYPE</small></a>
          <p>Kaabil Hain Hum is a voice companion that reminds your parent about their medicine and keeps the family informed.</p>
        </div>

        <nav aria-label="Footer links">
          <p className="site-foot-title">Explore</p>
          <ul className="site-foot-nav">
            <li><a href="/">Home</a></li>
            <li><a href="/about">About this prototype</a></li>
            <li><a href="/account">Sign in or create an account</a></li>
          </ul>
        </nav>

        <div className="site-foot-built">
          <p className="site-foot-title">Built by</p>
          <ul className="site-foot-team">
            {TEAM.map((p) => (
              <li key={p.name}>
                <span className="site-foot-person">
                  <b>{p.name}</b>
                  <span>{p.role}</span>
                </span>
                <span className="site-foot-links">
                  <a href={p.linkedin} {...external} aria-label={`${p.name} on LinkedIn`} title="LinkedIn"><LinkedInIcon /></a>
                  <a href={p.github} {...external} aria-label={`${p.name} on GitHub`} title="GitHub"><GitHubIcon /></a>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="site-foot-bottom">
        <p className="site-foot-legal">© 2026 Kaabil Hain Hum. All rights reserved.</p>
        <p className="site-foot-fine">A prototype. Not a medical device: it gives no medical or dosing advice. Fictional data only.</p>
      </div>
    </footer>
  );
}
