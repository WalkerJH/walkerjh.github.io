const NAV_ITEMS = [
  { label: "About", href: "/" },
  { label: "Projects", href: "/projects/" },
  { label: "Resume", href: "/resume/" },
];

const EXTERNAL_LINKS = [
  { label: "↗ GitHub", href: "https://github.com/WalkerJH" },
  { label: "↗ LinkedIn", href: "https://www.linkedin.com/in/walker-herring" },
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
      <aside>
        <nav aria-label="Primary">
          <ul>${navLinks}</ul>
        </nav>
        <footer>${externalLinks}</footer>
      </aside>
    `;

    const nav = this.querySelector("nav");
    nav.addEventListener("click", (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const link = event.target.closest("a");
      if (!link || link.getAttribute("aria-current") === "page") return;

      link.dataset.pressed = "";
    });

    window.addEventListener("pageshow", () => {
      for (const el of nav.querySelectorAll("[data-pressed]")) {
        delete el.dataset.pressed;
      }
    });
  }
}

customElements.define("site-nav", SiteNav);
