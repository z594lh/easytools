/**
 * 站点外壳：渲染顶栏、侧边栏，并处理搜索、最近使用与移动端抽屉。
 */

import {
  TOOLS,
  CATEGORIES,
  CATEGORY_ORDER,
  ICONS,
  CATEGORY_ICONS,
} from "./tools.js";

const RECENT_KEY = "easytools.recentTools";
const COLLAPSE_KEY = "easytools.sidebarCollapsed";

const normalize = (path) => path.replace(/\/+$/, "") || "/";
const currentPath = normalize(window.location.pathname);
const liveTools = TOOLS.filter((tool) => tool.status === "live");
const currentTool =
  liveTools.find((tool) => normalize(tool.href) === currentPath) || null;
const isHome = !currentTool;

const topbar = document.getElementById("topbar");
const sidebar = document.getElementById("sidebar");
const scrim = document.getElementById("sidebar-scrim");

function readJson(key) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 忽略隐私模式下的写入失败 */
  }
}

function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key, value) {
  try {
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* 忽略 */
  }
}

function icon(inner, className = "") {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

function recordRecent(tool) {
  if (!tool) return;
  const ids = readJson(RECENT_KEY).filter((id) => typeof id === "string");
  const next = [tool.id, ...ids.filter((id) => id !== tool.id)].slice(0, 4);
  writeJson(RECENT_KEY, next);
}

function renderTopbar() {
  topbar.innerHTML = `
    <button class="topbar-menu" id="menu-toggle" type="button" aria-label="收起侧栏" aria-expanded="true">
      ${icon(
        '<path d="M4 6h16M4 12h16M4 18h16"/>'
      )}
    </button>
    <a class="topbar-brand" href="/">
      <span class="brand-mark" aria-hidden="true">
        ${icon('<path d="M4 7h16M4 12h10M4 17h7"/>')}
      </span>
      <span class="brand-name">EasyTools</span>
      <span class="brand-sub">常用小工具</span>
    </a>
    <div class="topbar-search">
      <div class="search-box">
        ${icon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>')}
        <input id="global-search" type="text" placeholder="搜索工具，例如：重命名、PDF" autocomplete="off" spellcheck="false" aria-label="搜索工具">
        <kbd>/</kbd>
      </div>
      <div class="search-results" id="search-results" hidden></div>
    </div>
    <div class="topbar-right">
      <a class="topbar-link" href="https://github.com/z594lh/easytools" target="_blank" rel="noreferrer" aria-label="GitHub 仓库">
        ${icon(
          '<path d="M12 2.8a9.2 9.2 0 0 0-2.9 17.9c.46.08.63-.2.63-.44v-1.7c-2.56.56-3.1-1.08-3.1-1.08-.42-1.06-1.02-1.35-1.02-1.35-.84-.57.06-.56.06-.56.92.07 1.4.95 1.4.95.82 1.4 2.15 1 2.68.77.08-.6.32-1 .58-1.23-2.04-.23-4.19-1.02-4.19-4.54 0-1 .36-1.82.95-2.46-.1-.23-.41-1.17.09-2.43 0 0 .77-.25 2.52.94a8.7 8.7 0 0 1 4.58 0c1.75-1.19 2.52-.94 2.52-.94.5 1.26.19 2.2.09 2.43.59.64.95 1.46.95 2.46 0 3.53-2.15 4.31-4.2 4.54.33.28.62.84.62 1.7v2.52c0 .24.17.53.63.44A9.2 9.2 0 0 0 12 2.8z"/>'
        )}
      </a>
    </div>`;
}

function renderSidebar() {
  const recent = readJson(RECENT_KEY)
    .map((id) => liveTools.find((tool) => tool.id === id))
    .filter((tool) => tool && tool.id !== currentTool?.id);

  const categories = CATEGORY_ORDER.filter((category) =>
    liveTools.some((tool) => tool.category === category)
  );

  const recentHtml = recent.length
    ? `<div class="side-section">
        <div class="side-section-title">最近使用</div>
        <div class="side-items">
          ${recent
            .map(
              (tool) => `<a class="side-link side-link-sub${
                tool.id === currentTool?.id ? " is-active" : ""
              }" href="${tool.href}">${tool.name}</a>`
            )
            .join("")}
        </div>
      </div>`
    : "";

  const categoryHtml = categories
    .map((category) => {
      const tools = liveTools.filter((tool) => tool.category === category);
      const iconInner = CATEGORY_ICONS[category] || "";
      return `<div class="side-section">
        <button class="side-cat" type="button" aria-expanded="true">
          ${icon(iconInner, "cat-icon")}
          <span class="cat-label">${CATEGORIES[category]}</span>
          ${icon('<path d="m6 9 6 6 6-6"/>', "chevron")}
        </button>
        <div class="side-items">
          ${tools
            .map(
              (tool) => `<a class="side-link${
                tool.id === currentTool?.id ? " is-active" : ""
              }" href="${tool.href}">${tool.name}</a>`
            )
            .join("")}
        </div>
      </div>`;
    })
    .join("");

  sidebar.innerHTML = `
    <a class="side-all${isHome ? " is-active" : ""}" href="/">
      ${icon(
        '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>'
      )}
      <span>全部工具</span>
      <span class="count">${liveTools.length}</span>
    </a>
    ${recentHtml}
    ${categoryHtml}`;
}

function setupSidebar() {
  sidebar.querySelectorAll(".side-cat").forEach((button) => {
    button.addEventListener("click", () => {
      const expanded = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", String(!expanded));
      const items = button.nextElementSibling;
      if (items) items.hidden = expanded;
    });
  });

  sidebar.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.matchMedia("(max-width: 980px)").matches) {
        document.body.classList.remove("is-drawer-open");
        updateMenuState();
      }
    });
  });
}

let menuButton;
const mobileQuery = window.matchMedia("(max-width: 980px)");

function updateMenuState() {
  if (!menuButton) return;
  const open = mobileQuery.matches
    ? document.body.classList.contains("is-drawer-open")
    : !document.body.classList.contains("is-sidebar-collapsed");
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "收起侧栏" : "打开侧栏");
}

function setupMenu() {
  menuButton = document.getElementById("menu-toggle");

  if (!mobileQuery.matches && readFlag(COLLAPSE_KEY)) {
    document.body.classList.add("is-sidebar-collapsed");
  }
  updateMenuState();

  menuButton.addEventListener("click", () => {
    if (mobileQuery.matches) {
      document.body.classList.toggle("is-drawer-open");
    } else {
      const collapsed = document.body.classList.toggle("is-sidebar-collapsed");
      writeFlag(COLLAPSE_KEY, collapsed);
    }
    updateMenuState();
  });

  scrim.addEventListener("click", () => {
    document.body.classList.remove("is-drawer-open");
    updateMenuState();
  });

  mobileQuery.addEventListener("change", () => {
    document.body.classList.remove("is-drawer-open");
    if (!mobileQuery.matches && readFlag(COLLAPSE_KEY)) {
      document.body.classList.add("is-sidebar-collapsed");
    } else if (!mobileQuery.matches) {
      document.body.classList.remove("is-sidebar-collapsed");
    }
    updateMenuState();
  });
}

function matchesQuery(tool, query) {
  const haystack = [
    tool.name,
    tool.description,
    CATEGORIES[tool.category],
    ...(tool.keywords || []),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function setupSearch() {
  const input = document.getElementById("global-search");
  const results = document.getElementById("search-results");
  const onHome = document.body.classList.contains("home-page");
  let matches = [];
  let activeIndex = -1;

  const close = () => {
    results.hidden = true;
    activeIndex = -1;
  };

  const render = () => {
    const query = input.value.trim().toLowerCase();

    if (onHome) {
      window.dispatchEvent(
        new CustomEvent("tools:query", { detail: { query } })
      );
      close();
      return;
    }

    if (!query) {
      matches = [];
      close();
      return;
    }

    matches = liveTools.filter((tool) => matchesQuery(tool, query)).slice(0, 6);
    results.innerHTML = matches.length
      ? matches
          .map(
            (tool, index) => `<a class="search-result${
              index === activeIndex ? " is-active" : ""
            }" href="${tool.href}">
              <span class="search-result-icon">${icon(
                ICONS[tool.icon] || ""
              )}</span>
              <span class="search-result-name">${tool.name}</span>
              <span class="search-result-cat">${CATEGORIES[tool.category]}</span>
            </a>`
          )
          .join("")
      : `<div class="search-empty">没有找到匹配的工具</div>`;
    results.hidden = false;
  };

  input.addEventListener("input", () => {
    activeIndex = -1;
    render();
  });

  input.addEventListener("focus", () => {
    if (!onHome && input.value.trim()) render();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      close();
      input.blur();
      return;
    }
    if (onHome) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!matches.length) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      activeIndex =
        (activeIndex + step + matches.length) % matches.length;
      render();
      return;
    }

    if (event.key === "Enter") {
      const target = matches[activeIndex] || matches[0];
      if (target) window.location.href = target.href;
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".topbar-search")) close();
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable);

    if (event.key === "/" && !typing) {
      event.preventDefault();
      input.focus();
    }
  });

  window.addEventListener("tools:reset-search", () => {
    input.value = "";
    close();
    if (onHome) {
      window.dispatchEvent(
        new CustomEvent("tools:query", { detail: { query: "" } })
      );
    }
  });
}

recordRecent(currentTool);
renderTopbar();
renderSidebar();
setupSidebar();
setupMenu();
setupSearch();
