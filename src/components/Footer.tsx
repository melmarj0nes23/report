interface FooterProps {
  onNavigateReport: () => void;
  onNavigateTrack: () => void;
}

export function Footer({ onNavigateReport, onNavigateTrack }: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="footer-main-inner">
        <div className="footer-brand">
          <img
            src="/branding/civictech-service-dark.svg"
            alt="CivicTech Service"
            className="site-footer-logo"
          />
          <p className="site-footer-desc">
            Open-source civic issue reporting and LGU action worklist for Philippine cities. Report potholes, uncollected garbage, streetlight outages, and drainage issues with GPS accuracy and proof-of-repair transparency.
          </p>
          <ul className="footer-social" aria-label="BetterGov.ph social links">
            <li>
              <a
                href="https://www.linkedin.com/company/bettergovph/"
                target="_blank"
                rel="noreferrer"
                className="footer-social-link"
                aria-label="BetterGov.ph on LinkedIn"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
                  <rect x="2" y="9" width="4" height="12" />
                  <circle cx="4" cy="4" r="2" />
                </svg>
              </a>
            </li>
            <li>
              <a
                href="https://www.facebook.com/bettergovph"
                target="_blank"
                rel="noreferrer"
                className="footer-social-link"
                aria-label="BetterGov.ph on Facebook"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                </svg>
              </a>
            </li>
            <li>
              <a
                href="https://www.instagram.com/bettergovph"
                target="_blank"
                rel="noreferrer"
                className="footer-social-link"
                aria-label="BetterGov.ph on Instagram"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <path d="M17.5 6.5h.01" />
                </svg>
              </a>
            </li>
          </ul>
        </div>

        <div className="footer-cols">
          <div className="site-footer-col">
            <h3 className="site-footer-heading">CivicTech Service</h3>
            <ul>
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateReport();
                  }}
                >
                  Report an Issue
                </a>
              </li>
              <li>
                <a
                  href="/track"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateTrack();
                  }}
                >
                  Track a Ticket
                </a>
              </li>
            </ul>
          </div>

          <div className="site-footer-col">
            <h3 className="site-footer-heading">BetterGov.ph</h3>
            <ul>
              <li>
                <a href="https://civictech.ph/" target="_blank" rel="noreferrer">
                  CivicTech Journal ↗
                </a>
              </li>
              <li>
                <a href="https://bettergov.ph/" target="_blank" rel="noreferrer">
                  BetterGov.ph ↗
                </a>
              </li>
              <li>
                <a href="https://github.com/bettergovph" target="_blank" rel="noreferrer">
                  GitHub ↗
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="site-footer-legal">
        <div className="site-footer-legal-inner">
          <div className="footer-parent">
            <span className="footer-parent-label">A Project of</span>
            <a href="https://bettergov.ph/" target="_blank" rel="noreferrer">
              <img
                src="/branding/bettergovph-logo.svg"
                alt="BetterGov.ph"
                className="footer-parent-logo"
              />
            </a>
          </div>
          <div>
            © {new Date().getFullYear()} BetterGov.ph • Code licensed{' '}
            <a href="https://opensource.org/licenses/MIT" target="_blank" rel="noreferrer">
              MIT
            </a>
            {' '}• Built for Philippine LGUs
          </div>
        </div>
      </div>
    </footer>
  );
}
