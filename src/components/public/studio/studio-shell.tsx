import { Suspense, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { FloatingThemeToggle } from "~/components/public/floating-theme-toggle";
import { RouteProgress } from "~/components/loaders/route-progress";
import { CONTACT_LINKS } from "~/components/portfolio/lib/content";
import "~/styles/studio.css";

export default function StudioShell({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="public-site studio-site">
      <a className="studio-skip" href="#studio-content">
        Skip to content
      </a>
      <RouteProgress />
      <header className="studio-nav studio-container">
        <Link className="studio-brand" to="/" aria-label="Bipul, home">
          <span className="studio-brand-mark" aria-hidden="true">
            b.
          </span>
          <span>
            Bipul
            <span className="studio-brand-sub">
              Full-stack &amp; AI engineer
            </span>
          </span>
        </Link>
        <button
          className="studio-menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="studio-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
        <nav
          id="studio-navigation"
          className={`studio-nav-links${menuOpen ? " is-open" : ""}`}
          aria-label="Main navigation"
          onClick={() => setMenuOpen(false)}
        >
          <Link to="/projects" activeProps={{ "aria-current": "page" }}>
            Work
          </Link>
          <Link to="/blog" activeProps={{ "aria-current": "page" }}>
            Notes
          </Link>
          <Link
            to="/"
            hash="about"
            activeOptions={{ exact: true, includeHash: true }}
          >
            About
          </Link>
          <a className="studio-nav-contact" href={CONTACT_LINKS[0].href}>
            Let's talk <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>
      <div id="studio-content" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="studio-container studio-loading" role="status">
              Opening the studio…
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
      <footer className="studio-footer studio-container">
        <Link aria-label="Home" className="studio-brand" to="/">
          b.
        </Link>
        <div className="studio-footer__who">
          <strong>Md. Shahiduzzaman Bipul</strong>
          <span>Full-stack &amp; AI engineer · Dhaka, Bangladesh</span>
        </div>
        <nav aria-label="Elsewhere" className="studio-footer__links">
          {CONTACT_LINKS.slice(0, 3).map((link) => (
            <a href={link.href} key={link.label} rel={link.href.startsWith("http") ? "noreferrer" : undefined} target={link.href.startsWith("http") ? "_blank" : undefined}>
              {link.label === "Email me" ? "Email" : link.label}
            </a>
          ))}
        </nav>
        <span className="studio-footer__copy">© {new Date().getFullYear()}</span>
        <a className="studio-footer__top" href="#studio-content">
          Back to top ↑
        </a>
      </footer>
      <FloatingThemeToggle />
    </div>
  );
}
