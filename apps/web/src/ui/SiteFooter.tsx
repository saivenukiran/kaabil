/** The two founders. Names and profile links are the ones in CONTRIBUTORS.md, which is already public. */
const TEAM: { name: string; role: string; github: string; linkedin: string }[] = [
  { name: 'Jagadeesh Babu Damarasingu', role: 'Founding member · app design and screens', github: 'https://github.com/JagadeeshBabuDamarasingu', linkedin: 'https://www.linkedin.com/in/jagadeesh-babu-damarasingu' },
  { name: 'Sai Venu Kiran Bolla', role: 'Founding member · backend and voice', github: 'https://github.com/saivenukiran', linkedin: 'https://www.linkedin.com/in/saivenukiran/' },
];

const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** The footer on every page: the way home, what Kaabil is not, the two people who built it, and the licence line. */
export function SiteFooter() {
  return (
    <footer className="site-foot" aria-label="About Kaabil">
      <div className="site-foot-grid">
        <div className="site-foot-about">
          <a className="site-foot-brand" href="#welcome">kaabil</a>
          <p>Kaabil Hain Hum is a voice companion that reminds your parent about their medicine and keeps the family informed.</p>
          <p className="site-foot-fine">A prototype. Not a medical device: it gives no medical or dosing advice. Fictional data only.</p>
        </div>

        <div>
          <p className="site-foot-title">Built by</p>
          <ul className="site-foot-team">
            {TEAM.map((p) => (
              <li key={p.name}>
                <b>{p.name}</b>
                <span>{p.role}</span>
                <span className="site-foot-links">
                  <a href={p.linkedin} {...external} aria-label={`${p.name} on LinkedIn`}>LinkedIn</a>
                  <a href={p.github} {...external} aria-label={`${p.name} on GitHub`}>GitHub</a>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <nav aria-label="Footer links">
          <p className="site-foot-title">Kaabil</p>
          <ul className="site-foot-nav">
            <li><a href="#welcome">Home</a></li>
            <li><a href="#roadmap">About this prototype</a></li>
            <li><a href="#account">Sign in or create an account</a></li>
          </ul>
        </nav>
      </div>
      <p className="site-foot-legal">© 2026 Kaabil Hain Hum. All rights reserved.</p>
    </footer>
  );
}
