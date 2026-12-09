const GITHUB_USER = "WalkerJH";
const API_URL = `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100`;
const CACHE_KEY = `github-repos:${GITHUB_USER}`;
const CACHE_TTL_MS = 10 * 60 * 1000;

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function isWithinLastTwoMonths(date) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 2);
  return date >= cutoff;
}

function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { timestamp, data } = JSON.parse(raw);
    if (Date.now() - timestamp > CACHE_TTL_MS) return null;
    return data;
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ timestamp: Date.now(), data })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

async function fetchRepos() {
  const cached = readCache();
  if (cached) return cached;

  const response = await fetch(API_URL, {
    headers: { Accept: "application/vnd.github+json" },
  });

  if (!response.ok) {
    throw new Error(`GitHub API responded with ${response.status}`);
  }

  const repos = await response.json();
  writeCache(repos);
  return repos;
}

function createProjectCard(repo) {
  const li = document.createElement("li");
  li.className = "project-card";

  const pushedDate = new Date(repo.pushed_at);

  const header = document.createElement("div");
  header.className = "project-header";

  const title = document.createElement("h3");
  title.textContent = repo.name;
  header.append(title);

  if (isWithinLastTwoMonths(pushedDate)) {
    const badge = document.createElement("span");
    badge.className = "badge-active";
    badge.textContent = "Active";
    header.append(badge);
  }

  li.append(header);

  if (repo.description) {
    const desc = document.createElement("p");
    desc.className = "project-description";
    desc.textContent = repo.description;
    li.append(desc);
  }

  const footer = document.createElement("div");
  footer.className = "project-footer";

  const meta = document.createElement("div");
  meta.className = "project-meta";

  if (repo.language) {
    const lang = document.createElement("span");
    lang.className = "project-language";
    lang.textContent = repo.language;
    meta.append(lang);
  }

  const updated = document.createElement("time");
  updated.dateTime = repo.pushed_at;
  updated.textContent = `Updated ${DATE_FORMATTER.format(pushedDate)}`;
  meta.append(updated);

  const sourceLink = document.createElement("a");
  sourceLink.className = "project-source";
  sourceLink.href = repo.html_url;
  sourceLink.target = "_blank";
  sourceLink.rel = "noopener noreferrer";
  sourceLink.textContent = "Source Code";

  footer.append(meta, sourceLink);
  li.append(footer);

  return li;
}

async function renderProjects() {
  const statusEl = document.getElementById("projects-status");
  const listEl = document.getElementById("projects-list");

  try {
    // A cache hit renders instantly, so drop the skeletons before it flashes.
    if (readCache()) {
      listEl.replaceChildren();
    }

    const repos = await fetchRepos();
    const sorted = [...repos].sort(
      (a, b) => new Date(b.pushed_at) - new Date(a.pushed_at)
    );

    if (sorted.length === 0) {
      listEl.replaceChildren();
      listEl.removeAttribute("aria-busy");
      statusEl.classList.remove("visually-hidden");
      statusEl.textContent = "No public repositories found.";
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const repo of sorted) {
      fragment.append(createProjectCard(repo));
    }

    listEl.replaceChildren(fragment);
    listEl.removeAttribute("aria-busy");
    statusEl.hidden = true;
  } catch (error) {
    console.error("Failed to load GitHub repositories:", error);
    listEl.replaceChildren();
    listEl.removeAttribute("aria-busy");
    statusEl.classList.remove("visually-hidden");
    statusEl.innerHTML = `Unable to load projects right now. View them directly on <a href="https://github.com/${GITHUB_USER}?tab=repositories" target="_blank" rel="noopener noreferrer">GitHub</a>.`;
  }
}

renderProjects();
