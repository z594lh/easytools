/**
 * 首页工具目录：根据清单渲染卡片，支持搜索与分类筛选。
 */

import { TOOLS, CATEGORIES, CATEGORY_ORDER, ICONS } from "./tools.js?v=20261209";

const state = {
  category: "all",
  query: "",
};

const els = {
  grid: document.getElementById("tool-grid"),
  count: document.getElementById("catalog-count"),
  chips: document.getElementById("category-chips"),
  empty: document.getElementById("catalog-empty"),
  search: document.getElementById("tool-search"),
  clear: document.getElementById("clear-search"),
};

const presentCategories = CATEGORY_ORDER.filter((category) =>
  TOOLS.some((tool) => tool.category === category)
);

function matchesQuery(tool) {
  if (!state.query) return true;
  const haystack = [
    tool.name,
    tool.description,
    CATEGORIES[tool.category],
    ...(tool.keywords || []),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(state.query);
}

function createIcon(tool) {
  const icon = document.createElement("div");
  icon.className = "tool-icon";
  icon.dataset.category = tool.category;
  icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[tool.icon] || ""}</svg>`;
  return icon;
}

function createCard(tool) {
  const live = tool.status === "live";
  const card = document.createElement(live ? "a" : "div");
  card.className = `tool-card ${live ? "is-live" : "is-soon"}`;
  if (live) {
    card.href = tool.href;
  } else {
    card.setAttribute("aria-disabled", "true");
  }

  const top = document.createElement("div");
  top.className = "tool-card-top";
  const arrow = document.createElement("span");
  arrow.className = "tool-arrow";
  arrow.textContent = "→";
  top.append(createIcon(tool), arrow);

  const title = document.createElement("h3");
  title.textContent = tool.name;

  const description = document.createElement("p");
  description.textContent = tool.description;

  const meta = document.createElement("div");
  meta.className = "tool-meta";
  const category = document.createElement("span");
  category.className = "tool-cat";
  category.textContent = CATEGORIES[tool.category] || "工具";
  meta.appendChild(category);
  if (live) {
    const available = document.createElement("span");
    available.className = "tool-status is-live";
    available.textContent = "可用";
    meta.appendChild(available);
  } else {
    const badge = document.createElement("span");
    badge.className = "tool-status";
    badge.textContent = "即将上线";
    meta.appendChild(badge);
  }

  card.append(top, title, description, meta);
  return card;
}

function renderChips() {
  const chips = [
    { id: "all", label: "全部", count: TOOLS.length },
    ...presentCategories.map((category) => ({
      id: category,
      label: CATEGORIES[category],
      count: TOOLS.filter((tool) => tool.category === category).length,
    })),
  ];

  els.chips.innerHTML = "";
  for (const chip of chips) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.dataset.category = chip.id;
    button.setAttribute("aria-pressed", String(chip.id === state.category));
    button.append(document.createTextNode(chip.label));

    const count = document.createElement("span");
    count.textContent = String(chip.count);
    button.appendChild(count);

    button.addEventListener("click", () => {
      state.category = chip.id;
      render();
    });
    els.chips.appendChild(button);
  }
}

function render() {
  const visible = TOOLS.filter((tool) => {
    if (state.category !== "all" && tool.category !== state.category) return false;
    return matchesQuery(tool);
  });

  els.grid.innerHTML = "";
  for (const tool of visible) {
    els.grid.appendChild(createCard(tool));
  }

  const filtered = Boolean(state.query) || state.category !== "all";
  els.count.textContent = filtered
    ? `找到 ${visible.length} 个工具`
    : `共 ${TOOLS.length} 个工具`;

  els.empty.hidden = visible.length > 0;

  els.chips.querySelectorAll(".chip").forEach((chip) => {
    const active = chip.dataset.category === state.category;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
}

function bindEvents() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim().toLowerCase();
    render();
  });

  els.clear.addEventListener("click", () => {
    state.category = "all";
    state.query = "";
    els.search.value = "";
    render();
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

    if (event.key === "/" && !typing) {
      event.preventDefault();
      els.search.focus();
    }
    if (event.key === "Escape" && document.activeElement === els.search) {
      els.search.value = "";
      state.query = "";
      render();
    }
  });
}

renderChips();
bindEvents();
render();
initHeroCarousel();

/* ---------------- Hero 工具预览轮播 ---------------- */

function initHeroCarousel() {
  const carousel = document.getElementById("hero-carousel");
  if (!carousel) return;

  const slides = [...carousel.querySelectorAll(".hero-slide")];
  const dots = [...document.querySelectorAll(".hero-dot")];
  if (slides.length < 2) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let index = 0;
  let paused = false;
  let timer = 0;

  function show(next) {
    index = (next + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const active = i === index;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
      slide.tabIndex = active ? 0 : -1;
    });
    dots.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === index);
      dot.setAttribute("aria-pressed", String(i === index));
    });
  }

  function start() {
    if (reduceMotion) return;
    window.clearInterval(timer);
    timer = window.setInterval(() => {
      if (!paused && !document.hidden) show(index + 1);
    }, 5200);
  }

  dots.forEach((dot, i) => {
    dot.addEventListener("click", () => {
      show(i);
      start();
    });
  });

  const visual = carousel.closest(".hero-visual");
  visual.addEventListener("mouseenter", () => {
    paused = true;
  });
  visual.addEventListener("mouseleave", () => {
    paused = false;
  });
  visual.addEventListener("focusin", () => {
    paused = true;
  });
  visual.addEventListener("focusout", (event) => {
    if (!visual.contains(event.relatedTarget)) paused = false;
  });
  document.addEventListener("visibilitychange", () => {
    paused = document.hidden;
  });

  show(0);
  start();
}
