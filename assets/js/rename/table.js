/**
 * 文件预览表格渲染，包含勾选与双击手动改名。
 */

const STATUS_TEXT = {
  ok: "待重命名",
  unchanged: "未变化",
  unchecked: "未选择",
};

export function renderFileTable(tbody, records, rows, { onToggle, onManualName }) {
  tbody.innerHTML = "";
  const fragment = document.createDocumentFragment();

  for (const record of records) {
    const info = rows.get(record.id) || {
      newName: record.oldName,
      status: "ok",
      message: "",
    };

    const row = document.createElement("div");
    row.className = "file-row";
    if (info.status === "error") row.classList.add("row-error");
    else if (info.status === "unchanged" || info.status === "unchecked") row.classList.add("row-muted");
    if (!record.checked) row.classList.add("row-unchecked");
    row.dataset.id = record.id;

    const checkCell = document.createElement("div");
    checkCell.className = "cell-check";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(record.checked);
    checkbox.setAttribute("aria-label", `选择 ${record.oldName}`);
    checkbox.addEventListener("change", () => {
      record.checked = checkbox.checked;
      onToggle();
    });
    checkCell.appendChild(checkbox);

    const oldCell = document.createElement("div");
    oldCell.className = "cell-name";
    const oldName = document.createElement("span");
    oldName.className = "file-name";
    oldName.textContent = record.oldName;
    oldName.title = record.oldName;
    oldCell.appendChild(oldName);
    if (record.pathLabel) {
      const path = document.createElement("span");
      path.className = "file-path";
      path.textContent = record.pathLabel;
      path.title = record.pathLabel;
      oldCell.appendChild(path);
    }

    const arrow = document.createElement("div");
    arrow.className = "cell-arrow";
    arrow.textContent = "→";

    const newCell = document.createElement("div");
    newCell.className = "cell-name cell-new";
    const newName = document.createElement("span");
    newName.className = "file-name new-name";
    newName.textContent = info.newName || "";
    attachEditor(newName, record, onManualName);
    newCell.appendChild(newName);

    const status = document.createElement("div");
    status.className = "cell-status";
    const statusText = info.status === "ok" ? STATUS_TEXT.ok : info.message || "";
    if (info.status === "error") status.classList.add("status-error");
    else if (info.status === "ok") status.classList.add("status-ok");
    else status.classList.add("status-muted");
    status.textContent = statusText;
    status.title = statusText;

    row.append(checkCell, oldCell, arrow, newCell, status);
    fragment.appendChild(row);
  }

  tbody.appendChild(fragment);
}

function attachEditor(span, record, onManualName) {
  span.title = "双击手动修改，清空后恢复自动生成";
  span.addEventListener("dblclick", () => {
    if (span.getAttribute("contenteditable") === "true") return;
    const original = span.textContent;
    let cancelled = false;

    span.setAttribute("contenteditable", "true");
    span.classList.add("is-editing");
    span.focus();

    const range = document.createRange();
    range.selectNodeContents(span);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);

    const finish = (commit) => {
      span.removeEventListener("keydown", onKeyDown);
      span.removeEventListener("blur", onBlur);
      span.removeAttribute("contenteditable");
      span.classList.remove("is-editing");
      if (!commit) {
        span.textContent = original;
        return;
      }
      onManualName(record, span.textContent.trim() || null);
    };

    const onKeyDown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        span.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        cancelled = true;
        span.blur();
      }
    };

    const onBlur = () => finish(!cancelled);

    span.addEventListener("keydown", onKeyDown);
    span.addEventListener("blur", onBlur);
  });
}
