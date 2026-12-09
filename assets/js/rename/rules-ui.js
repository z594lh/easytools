/**
 * 规则列表面板：把规则对象渲染为可直接编辑的卡片。
 */

import {
  RULE_TITLES,
  POSITION_CHOICES,
  REMOVE_MODE_CHOICES,
  SMART_CHOICES,
} from "./rules.js";

const FIELDS = {
  insert_text: [
    { key: "text", label: "插入字符", type: "text" },
    { key: "position", label: "插入位置", type: "select", choices: POSITION_CHOICES },
    { key: "index", label: "位置序号", type: "number", min: 1, dependsOn: { key: "position", value: "index" } },
  ],
  insert_number: [
    { key: "start", label: "起始值", type: "number", min: 0 },
    { key: "digits", label: "位数", type: "number", min: 1 },
    { key: "step", label: "递增", type: "number", min: 0 },
    { key: "position", label: "插入位置", type: "select", choices: POSITION_CHOICES },
    { key: "index", label: "位置序号", type: "number", min: 1, dependsOn: { key: "position", value: "index" } },
  ],
  replace: [
    { key: "find", label: "查找内容", type: "text" },
    { key: "replace", label: "替换为", type: "text" },
    { key: "regex", label: "使用正则表达式", type: "check" },
    { key: "case_sensitive", label: "区分大小写", type: "check" },
  ],
  remove: [
    { key: "mode", label: "删除方式", type: "select", choices: REMOVE_MODE_CHOICES },
    { key: "start", label: "起始位置", type: "number", min: 1, dependsOn: { key: "mode", value: "range" } },
    { key: "count", label: "删除字符数", type: "number", min: 0, dependsOn: { key: "mode", value: "range" } },
    { key: "chars", label: "要删除的文本", type: "text", dependsOn: { key: "mode", value: "chars" } },
  ],
  smart: [
    { key: "action", label: "处理方式", type: "select", choices: SMART_CHOICES },
  ],
  custom: [
    { key: "name", label: "固定文件名", type: "text", placeholder: "留空则只用序号" },
    { key: "seq_enabled", label: "插入自增序号", type: "check" },
    { key: "start", label: "起始编号", type: "number", min: 0, dependsOn: { key: "seq_enabled", value: true } },
    { key: "digits", label: "编号位数", type: "number", min: 1, dependsOn: { key: "seq_enabled", value: true } },
    { key: "step", label: "每次递增", type: "number", min: 0, dependsOn: { key: "seq_enabled", value: true } },
    { key: "position", label: "序号位置", type: "select", choices: POSITION_CHOICES, dependsOn: { key: "seq_enabled", value: true } },
    { key: "index", label: "位置序号", type: "number", min: 1, dependsOn: { key: "position", value: "index" } },
    {
      key: "ext_mode",
      label: "扩展名",
      type: "select",
      choices: [["保留原扩展名", "keep"], ["自定义扩展名", "custom"]],
    },
    { key: "ext", label: "自定义扩展名", type: "text", placeholder: "例如 jpg", dependsOn: { key: "ext_mode", value: "custom" } },
  ],
};

const RULE_HINTS = {
  insert_text: "位置序号仅在“指定位置”时生效",
  insert_number: "位数不足时自动补零；序号按勾选文件的顺序递增",
  replace: "不使用正则时按普通文本替换；文件名扩展名不参与替换",
  remove: "按完整文本删除，所有出现的位置都会被移除；扩展名不参与",
  smart: "在现有文件名基础上自动清理或转换大小写",
  custom: "示例：固定文件名留空、编号位数 3 → 001、002、003；序号按勾选顺序递增",
};

function dependsMet(dep, params) {
  if (!dep) return true;
  return params[dep.key] === dep.value;
}

export function renderRuleList(container, rules, handlers) {
  container.innerHTML = "";
  if (!rules.length) {
    const empty = document.createElement("div");
    empty.className = "rule-empty";
    empty.textContent = "尚未添加规则\n新文件名将与原名保持一致";
    container.appendChild(empty);
    return;
  }
  rules.forEach((rule, index) => {
    container.appendChild(createRuleCard(rule, index, rules.length, handlers));
  });
}

function makeIconButton(label, title, onClick, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "icon-btn";
  button.textContent = label;
  button.title = title;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

function createRuleCard(rule, index, total, handlers) {
  const card = document.createElement("div");
  card.className = `rule-card${rule.enabled ? "" : " is-disabled"}`;

  const head = document.createElement("div");
  head.className = "rule-head";

  const enableLabel = document.createElement("label");
  enableLabel.className = "rule-enable";
  const enableInput = document.createElement("input");
  enableInput.type = "checkbox";
  enableInput.checked = rule.enabled;
  enableInput.title = "启用 / 停用此规则";
  enableInput.addEventListener("change", () => {
    rule.enabled = enableInput.checked;
    card.classList.toggle("is-disabled", !rule.enabled);
    handlers.onPreview();
  });
  enableLabel.appendChild(enableInput);

  const title = document.createElement("span");
  title.className = "rule-title";
  title.textContent = `${index + 1}. ${RULE_TITLES[rule.kind] || rule.kind}`;

  const spacer = document.createElement("span");
  spacer.className = "rule-spacer";

  const controls = document.createElement("div");
  controls.className = "rule-controls";
  controls.append(
    makeIconButton("↑", "上移", () => handlers.onMove(rule, -1), index === 0),
    makeIconButton("↓", "下移", () => handlers.onMove(rule, 1), index === total - 1),
    makeIconButton("×", "删除规则", () => handlers.onRemove(rule))
  );

  head.append(enableLabel, title, spacer, controls);

  const fields = document.createElement("div");
  fields.className = "rule-fields";

  const checkRow = document.createElement("div");
  checkRow.className = "rule-checks";

  const dependents = [];
  let syncDeps = () => {};
  let checkRowAdded = false;

  for (const spec of FIELDS[rule.kind] || []) {
    if (spec.type === "check") {
      const label = document.createElement("label");
      label.className = "check-inline";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = Boolean(rule.params[spec.key]);
      input.addEventListener("change", () => {
        rule.params[spec.key] = input.checked;
        handlers.onPreview();
        syncDeps();
      });
      label.append(input, document.createTextNode(spec.label));
      checkRow.appendChild(label);
      if (!checkRowAdded) {
        fields.appendChild(checkRow);
        checkRowAdded = true;
      }
      continue;
    }

    const row = document.createElement("div");
    row.className = "field-row";

    const label = document.createElement("label");
    label.className = "field-label";
    label.textContent = spec.label;

    let input;
    if (spec.type === "select") {
      input = document.createElement("select");
      for (const [text, value] of spec.choices) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = text;
        input.appendChild(option);
      }
      input.value = rule.params[spec.key];
      input.addEventListener("change", () => {
        rule.params[spec.key] = input.value;
        handlers.onPreview();
        syncDeps();
      });
    } else {
      input = document.createElement("input");
      input.type = spec.type === "number" ? "number" : "text";
      if (spec.placeholder) input.placeholder = spec.placeholder;
      if (spec.type === "number") {
        input.min = String(spec.min ?? 0);
        input.step = "1";
        input.inputMode = "numeric";
        input.value = String(rule.params[spec.key] ?? 0);
        input.addEventListener("input", () => {
          const value = Number.parseInt(input.value, 10);
          if (Number.isNaN(value)) return;
          rule.params[spec.key] = Math.max(spec.min ?? 0, value);
          handlers.onPreview();
          syncDeps();
        });
      } else {
        input.spellcheck = false;
        input.value = String(rule.params[spec.key] ?? "");
        input.addEventListener("input", () => {
          rule.params[spec.key] = input.value;
          handlers.onPreview();
          syncDeps();
        });
      }
    }

    row.append(label, input);
    fields.appendChild(row);
    if (spec.dependsOn) dependents.push({ row, spec });
  }

  syncDeps = () => {
    for (const { row, spec } of dependents) {
      row.hidden = !dependsMet(spec.dependsOn, rule.params);
    }
  };
  syncDeps();

  const hint = RULE_HINTS[rule.kind];
  if (hint) {
    const hintEl = document.createElement("div");
    hintEl.className = "rule-hint";
    hintEl.textContent = hint;
    fields.appendChild(hintEl);
  }

  card.append(head, fields);
  return card;
}
