const NAV_ITEMS = [
  { label: "Home", href: "/" },
  { label: "Projects", href: "/projects/" },
  { label: "Resume", href: "/resume/" },
];

const EXTERNAL_LINKS = [
  { label: "GitHub", href: "https://github.com/WalkerJH" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/walker-herring" },
];

function normalizePath(pathname) {
  const cleaned = pathname.replace(/\/index\.html$/, "/").replace(/\/+$/, "");
  return cleaned === "" ? "/" : `${cleaned}/`;
}

class SiteNav extends HTMLElement {
  connectedCallback() {
    const currentPath = normalizePath(window.location.pathname);

    const navLinks = NAV_ITEMS.map(({ label, href }) => {
      const isCurrent = normalizePath(href) === currentPath;
      const ariaCurrent = isCurrent ? ' aria-current="page"' : "";
      return `<li><a href="${href}"${ariaCurrent}>${label}</a></li>`;
    }).join("");

    const externalLinks = EXTERNAL_LINKS.map(
      ({ label, href }) =>
        `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`
    ).join("");

    this.innerHTML = `
      <aside class="sidebar">
        <h1><a href="/">Walker Herring</a></h1>
        <nav aria-label="Primary">
          <ul class="nav-links">${navLinks}</ul>
        </nav>
        <div class="sidebar-footer">${externalLinks}</div>
      </aside>
    `;
  }
}

customElements.define("site-nav", SiteNav);
