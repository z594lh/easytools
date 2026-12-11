/**
 * 文件预览表格：勾选、新文件名预览与手动编辑。
 */

const PENCIL_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10.6 2.9a1.6 1.6 0 0 1 2.3 0l.2.2a1.6 1.6 0 0 1 0 2.3l-7 7-3 .7.7-3z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M9.6 4.1l2.3 2.3" stroke="currentColor" stroke-width="1.3"/></svg>';

export function renderFileTable(tbody, records, rows, { onToggle, onManualName }) {
  tbody.innerHTML = "";
  const fragment = document.createDocumentFragment();

  for (const record of records) {
    const info = rows.get(record.id) || {
      newName: record.oldName,
      status: "ok",
      message: "",
      note: "",
    };

    const row = document.createElement("div");
    row.className = "file-row";
    if (info.status === "error") row.classList.add("row-error");
    else if (info.status === "unchanged") row.classList.add("row-muted");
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
    newName.title = record.manualName ? "手动指定，双击修改" : "双击手动修改，清空后恢复自动生成";
    newName.addEventListener("dblclick", () => {
      if (!record.checked) return;
      startEdit(newCell, record, info.newName, onManualName);
    });
    newCell.appendChild(newName);

    const noteText = info.status === "error" ? info.message : info.note;
    if (noteText) {
      const note = document.createElement("span");
      note.className = `file-note${info.status === "error" ? " is-error" : ""}`;
      note.textContent = noteText;
      note.title = noteText;
      newCell.appendChild(note);
    }

    const editCell = document.createElement("div");
    editCell.className = "cell-edit";
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "row-edit";
    editButton.title = "手动编辑新文件名";
    editButton.disabled = !record.checked;
    editButton.innerHTML = PENCIL_ICON;
    editButton.addEventListener("click", () => {
      startEdit(newCell, record, info.newName, onManualName);
    });
    editCell.appendChild(editButton);

    row.append(checkCell, oldCell, arrow, newCell, editCell);
    fragment.appendChild(row);
  }

  tbody.appendChild(fragment);
}

function startEdit(cell, record, currentName, onManualName) {
  if (cell.querySelector(".name-editor")) return;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "name-editor";
  input.value = record.manualName ?? currentName ?? "";
  input.spellcheck = false;
  cell.innerHTML = "";
  cell.appendChild(input);
  input.focus();
  input.select();

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    const value = save ? input.value.trim() : record.manualName ?? null;
    onManualName(record, value || null);
  };

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    }
  });
  input.addEventListener("blur", () => finish(true));
}
