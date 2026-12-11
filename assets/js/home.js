/**
 * 首页工具目录：渲染已上线工具，并响应顶栏搜索。
 */

import { TOOLS, CATEGORIES, ICONS } from "./tools.js";

const liveTools = TOOLS.filter((tool) => tool.status === "live");

const grid = document.getElementById("tool-grid");
const count = document.getElementById("catalog-count");
const empty = document.getElementById("catalog-empty");

let query = "";

function matches(tool) {
  if (!query) return true;
  return [
    tool.name,
    tool.description,
    CATEGORIES[tool.category],
    ...(tool.keywords || []),
  ]
    .join(" ")
    .toLowerCase()
    .includes(query);
}

function createCard(tool) {
  const card = document.createElement("a");
  card.className = "tool-card";
  card.href = tool.href;
  card.innerHTML = `
    <span class="tool-icon" data-category="${tool.category}" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[tool.icon] || ""}</svg>
    </span>
    <div class="tool-body">
      <div class="tool-card-head">
        <h3>${tool.name}</h3>
        <span class="tool-arrow" aria-hidden="true">→</span>
      </div>
      <p>${tool.description}</p>
      <div class="tool-meta">
        <span class="tool-cat">${CATEGORIES[tool.category] || "工具"}</span>
        <span class="tool-live">可用</span>
      </div>
    </div>`;
  return card;
}

function render() {
  const visible = liveTools.filter(matches);

  grid.innerHTML = "";
  for (const tool of visible) {
    grid.appendChild(createCard(tool));
  }

  count.textContent = query
    ? `找到 ${visible.length} 个工具`
    : `共 ${liveTools.length} 个工具`;
  empty.hidden = visible.length > 0;
}

window.addEventListener("tools:query", (event) => {
  query = (event.detail?.query || "").trim().toLowerCase();
  render();
});

document.getElementById("clear-search").addEventListener("click", () => {
  window.dispatchEvent(new CustomEvent("tools:reset-search"));
});

render();
