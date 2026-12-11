/**
 * 规则面板：五个标签页共用一套可折叠、可拖拽排序的规则卡片。
 */

import {
  RULE_TITLES,
  POSITION_CHOICES,
  DATE_FORMATS,
  CASE_CHOICES,
} from "./rules.js";

const CHEVRON_ICON =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6.2 8 10.2l4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const DRAG_ICON =
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="6" cy="4" r="1.1" fill="currentColor"/><circle cx="10" cy="4" r="1.1" fill="currentColor"/><circle cx="6" cy="8" r="1.1" fill="currentColor"/><circle cx="10" cy="8" r="1.1" fill="currentColor"/><circle cx="6" cy="12" r="1.1" fill="currentColor"/><circle cx="10" cy="12" r="1.1" fill="currentColor"/></svg>';

const TRASH_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.4 4.6h9.2M6.3 4.6V3.1h3.4v1.5M4.7 4.6l.5 8.3h5.6l.5-8.3M6.7 6.8v4M9.3 6.8v4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const INFO_ICON =
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="5" r="0.85" fill="currentColor"/></svg>';

export const RULE_ICONS = Object.freeze({
  unified_name:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4.5h10M4 9h7M4 13.5h5"/><path d="M12.4 11.3v4.2M10.3 13.4h4.2"/></svg>',
  insert_number:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h1.6v5M3 9h3.2"/><path d="M8.4 4h1.2v5H8.4"/><path d="M12.6 4.6c.5-.5 1.5-.5 2 0s.4 1.2-.1 1.7L12.6 9h2.4"/><path d="M3 13.6h12"/></svg>',
  replace_text:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5h6.5M6.2 4v1.5M4.2 11.2c1.2-1.6 4.4-1.6 5.6 0"/><path d="M10.6 12.6 14 9.2l1.4 1.4-3.4 3.4H10.6z"/></svg>',
  insert_text:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.4 4.2h9.2M8 4.2v8.4M5.6 12.6h4.8"/><path d="M13.4 9.6v4.4M11.2 11.8h4.4"/></svg>',
  insert_date:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="4" width="12.4" height="11" rx="2"/><path d="M2.8 7.4h12.4M6.2 2.8v2.4M11.8 2.8v2.4"/><path d="M5.8 10.4h2M10.2 10.4h2M5.8 13h2"/></svg>',
  keep_chars:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.4h12M4.6 7.4h8.8M6.2 10.4h5.6M7.4 13.4h3.2"/></svg>',
  remove_chars:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.6h6.4M6.2 3.1v1.5M4.4 10.4c1.2-1.9 4.2-1.9 5.4 0"/><path d="M11.2 9.4l3.6 3.6M14.8 9.4l-3.6 3.6"/></svg>',
  replace_case:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 12.4 5.9 5l3.3 7.4M3.7 10.2h4.4"/><path d="M11.2 12.4V7.6h2.1a2 2 0 0 1 0 4h-2.1M13.3 11.6a2.1 2.1 0 0 1 0 4.2h-2.1"/></svg>',
  smart:
    '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.6l1.5 3.6 3.9.3-3 2.6.9 3.8L9 11l-3.3 1.9.9-3.8-3-2.6 3.9-.3z"/><path d="M14.4 12.6l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/></svg>',
});

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconButton(className, icon, title, onClick) {
  const button = el("button", className);
  button.type = "button";
  button.title = title;
  button.innerHTML = icon;
  button.addEventListener("click", onClick);
  return button;
}

function infoIcon(title) {
  const span = el("span", "field-info");
  span.innerHTML = INFO_ICON;
  span.title = title;
  return span;
}

function textInput(value, { placeholder = "", onInput } = {}) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = String(value ?? "");
  input.spellcheck = false;
  if (placeholder) input.placeholder = placeholder;
  input.addEventListener("input", () => onInput?.(input.value));
  return input;
}

function numberInput(value, { min = 0, max, onInput } = {}) {
  const input = document.createElement("input");
  input.type = "number";
  input.className = "num-input";
  input.value = String(value ?? min);
  input.min = String(min);
  input.step = "1";
  if (max !== undefined) input.max = String(max);
  let last = value;
  input.addEventListener("input", () => {
    const num = Number.parseInt(input.value, 10);
    if (!Number.isFinite(num)) return;
    last = Math.max(min, max !== undefined ? Math.min(max, num) : num);
    onInput?.(last);
  });
  input.addEventListener("blur", () => {
    if (input.value === "") input.value = String(last ?? min);
  });
  return input;
}

function selectControl(choices, value, onChange) {
  const select = document.createElement("select");
  for (const [text, optionValue] of choices) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = text;
    select.appendChild(option);
  }
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function fieldRow(label, control, { className = "" } = {}) {
  const row = el("div", `field-row${className ? ` ${className}` : ""}`);
  const labelEl = el("label", "field-label", label);
  row.append(labelEl, control);
  return row;
}

function checkLabel(text, checked, onChange) {
  const label = el("label", "check-inline");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = Boolean(checked);
  input.addEventListener("change", () => onChange(input.checked));
  label.append(input, document.createTextNode(text));
  return label;
}

function positionControl(params, onChange) {
  return selectControl(POSITION_CHOICES, params.position || "end", (value) => {
    params.position = value;
    onChange();
  });
}

function customPositionBlock(rule, params, onChange) {
  const block = el("div", "custom-position");
  block.hidden = params.position !== "custom";
  const group = `anchor-${rule.id}`;

  const makeRadio = (mode) => {
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = group;
    radio.checked = (params.anchorMode || "index") === mode;
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      params.anchorMode = mode;
      onChange();
    });
    return radio;
  };

  const indexInput = numberInput(params.index, {
    min: 1,
    onInput: (value) => {
      params.index = value;
      onChange();
    },
  });
  indexInput.classList.add("anchor-num");

  const fromRight = document.createElement("input");
  fromRight.type = "checkbox";
  fromRight.checked = Boolean(params.fromRight);
  fromRight.addEventListener("change", () => {
    params.fromRight = fromRight.checked;
    onChange();
  });
  const fromRightLabel = el("label", "check-inline from-right");
  fromRightLabel.append(fromRight, document.createTextNode("从右往左"));

  const indexRow = el("div", "anchor-row");
  indexRow.append(
    makeRadio("index"),
    el("span", "anchor-text", "指定位置后：第"),
    indexInput,
    el("span", "anchor-text", "个字符后"),
    fromRightLabel
  );

  const afterWrap = el("div", "anchor-char");
  const afterInput = textInput(params.afterChar, {
    placeholder: "输入字符",
    onInput: (value) => {
      params.afterChar = value;
      onChange();
    },
  });
  afterWrap.append(afterInput, infoIcon("在指定字符首次出现的位置之后插入"));
  const afterRow = el("div", "anchor-row");
  afterRow.append(makeRadio("after"), el("span", "anchor-text", "指定字符后：字符"), afterWrap);

  const beforeWrap = el("div", "anchor-char");
  const beforeInput = textInput(params.beforeChar, {
    placeholder: "输入字符",
    onInput: (value) => {
      params.beforeChar = value;
      onChange();
    },
  });
  beforeWrap.append(beforeInput, infoIcon("在指定字符首次出现的位置之前插入"));
  const beforeRow = el("div", "anchor-row");
  beforeRow.append(makeRadio("before"), el("span", "anchor-text", "指定字符前：字符"), beforeWrap);

  block.append(indexRow, afterRow, beforeRow);
  return block;
}

/* ------------------------------------------------------------ 各规则表单 */

function buildFields(rule, handlers) {
  const params = rule.params;
  const body = el("div", "rule-body");
  const notify = () => handlers.onChange();

  switch (rule.kind) {
    case "insert_text": {
      const input = textInput(params.text, {
        placeholder: "输入要插入的文字",
        onInput: (value) => {
          params.text = value;
          notify();
        },
      });
      const textRow = el("div", "field-row");
      const label = el("label", "field-label", "插入字符");
      const wrap = el("div", "field-control");
      wrap.append(input, infoIcon("插入到文件名中的文字"));
      textRow.append(label, wrap);

      const posRow = fieldRow("插入位置", positionControl(params, notify));
      const custom = customPositionBlock(rule, params, notify);
      posRow.querySelector("select").addEventListener("change", () => {
        custom.hidden = params.position !== "custom";
      });
      body.append(textRow, posRow, custom);
      break;
    }

    case "insert_number": {
      const grid = el("div", "field-grid");
      grid.append(
        fieldRow("初始值", numberInput(params.start, {
          min: 0,
          onInput: (value) => {
            params.start = value;
            notify();
          },
        })),
        fieldRow("位数", numberInput(params.digits, {
          min: 1,
          onInput: (value) => {
            params.digits = value;
            notify();
          },
        })),
        fieldRow("递增量", numberInput(params.step, {
          min: 0,
          onInput: (value) => {
            params.step = value;
            notify();
          },
        })),
        fieldRow("位置", positionControl(params, notify))
      );

      const custom = customPositionBlock(rule, params, notify);
      grid.querySelector("select").addEventListener("change", () => {
        custom.hidden = params.position !== "custom";
      });
      body.append(grid, custom, el("div", "rule-hint", "按勾选文件的顺序递增，位数不足自动补零"));
      break;
    }

    case "insert_date": {
      const dateInput = document.createElement("input");
      dateInput.type = "date";
      dateInput.value = params.date || "";
      dateInput.addEventListener("change", () => {
        params.date = dateInput.value;
        notify();
      });

      const formatSelect = selectControl(DATE_FORMATS, params.format, (value) => {
        params.format = value;
        notify();
      });

      const posRow = fieldRow("插入位置", positionControl(params, notify));
      const custom = customPositionBlock(rule, params, notify);
      posRow.querySelector("select").addEventListener("change", () => {
        custom.hidden = params.position !== "custom";
      });

      body.append(
        fieldRow("选择日期", dateInput),
        fieldRow("日期格式", formatSelect),
        posRow,
        custom
      );
      break;
    }

    case "replace_text": {
      const findWrap = el("div", "field-control");
      findWrap.append(
        textInput(params.find, {
          placeholder: "要查找的文字",
          onInput: (value) => {
            params.find = value;
            notify();
          },
        })
      );

      const replaceInput = textInput(params.replace, {
        placeholder: "留空表示删除",
        onInput: (value) => {
          params.replace = value;
          notify();
        },
      });
      const replaceWrap = el("div", "field-control");
      replaceWrap.append(replaceInput, infoIcon("会替换文件名中所有匹配的内容"));

      body.append(fieldRow("查找字符", findWrap), fieldRow("替换为", replaceWrap));
      break;
    }

    case "replace_case": {
      const select = selectControl(CASE_CHOICES, params.mode || "none", (value) => {
        params.mode = value;
        notify();
      });
      select.classList.add("field-wide");
      body.appendChild(select);
      break;
    }

    case "remove_chars": {
      const grid = el("div", "check-grid");
      const flags = [
        ["letters", "所有英文字母"],
        ["digits", "所有数字"],
        ["symbols", "所有符号"],
        ["chinese", "所有中文字符"],
      ];
      for (const [key, label] of flags) {
        grid.appendChild(
          checkLabel(label, params[key], (checked) => {
            params[key] = checked;
            notify();
          })
        );
      }

      const textWrap = el("div", "check-with-input");
      const customInput = textInput(params.text, {
        placeholder: "输入要移除的字符",
        onInput: (value) => {
          params.text = value;
          notify();
        },
      });

      const customLabel = el("label", "check-inline");
      const customCheck = document.createElement("input");
      customCheck.type = "checkbox";
      customCheck.checked = Boolean(params.text);
      customCheck.addEventListener("change", () => {
        if (!customCheck.checked) {
          params.text = "";
          customInput.value = "";
          customInput.disabled = true;
          notify();
        } else {
          customInput.disabled = false;
          customInput.focus();
        }
      });
      customInput.disabled = !customCheck.checked;
      customInput.addEventListener("input", () => {
        if (!customCheck.checked) customCheck.checked = true;
      });
      customLabel.append(customCheck, document.createTextNode("移除指定字符"));
      textWrap.append(customLabel, customInput);

      body.append(grid, textWrap);
      break;
    }

    case "keep_chars": {
      const group = `keep-${rule.id}`;
      const rangeInput = textInput(params.range, {
        placeholder: "示例 1-5",
        onInput: (value) => {
          params.range = value;
          notify();
        },
      });
      rangeInput.classList.add("mini-input");

      const fromRight = document.createElement("input");
      fromRight.type = "checkbox";
      fromRight.checked = Boolean(params.fromRight);
      fromRight.addEventListener("change", () => {
        params.fromRight = fromRight.checked;
        notify();
      });
      const fromRightLabel = el("label", "check-inline from-right");
      fromRightLabel.append(fromRight, document.createTextNode("从右往左"));

      const rangeRadio = document.createElement("input");
      rangeRadio.type = "radio";
      rangeRadio.name = group;
      rangeRadio.checked = params.mode !== "chars";

      const rangeLine = el("div", "radio-line");
      rangeLine.append(
        rangeRadio,
        document.createTextNode("保留第"),
        rangeInput,
        document.createTextNode("个字符"),
        fromRightLabel
      );

      const charsInput = textInput(params.chars, {
        placeholder: "输入要保留的字符",
        onInput: (value) => {
          params.chars = value;
          notify();
        },
      });
      const charsRadio = document.createElement("input");
      charsRadio.type = "radio";
      charsRadio.name = group;
      charsRadio.checked = params.mode === "chars";

      const charsLine = el("div", "radio-line");
      charsLine.append(charsRadio, document.createTextNode("保留指定字符"), charsInput);

      const sync = () => {
        const isRange = params.mode !== "chars";
        rangeInput.disabled = !isRange;
        fromRight.disabled = !isRange;
        charsInput.disabled = isRange;
      };

      rangeRadio.addEventListener("change", () => {
        if (!rangeRadio.checked) return;
        params.mode = "range";
        sync();
        notify();
      });
      charsRadio.addEventListener("change", () => {
        if (!charsRadio.checked) return;
        params.mode = "chars";
        sync();
        notify();
      });
      sync();

      body.append(rangeLine, charsLine, el("div", "rule-hint", "支持 1-5 这样的范围；勾选从右往左时从末尾计数"));
      break;
    }

    case "smart": {
      const group = `smart-${rule.id}`;
      const titleRadio = document.createElement("input");
      titleRadio.type = "radio";
      titleRadio.name = group;
      titleRadio.checked = params.source !== "invoice";
      const titleLine = el("label", "radio-line radio-only");
      titleLine.append(titleRadio, document.createTextNode("内容标题"));

      const invoiceRadio = document.createElement("input");
      invoiceRadio.type = "radio";
      invoiceRadio.name = group;
      invoiceRadio.checked = params.source === "invoice";
      const invoiceLine = el("label", "radio-line radio-only");
      invoiceLine.append(invoiceRadio, document.createTextNode("发票信息"));
      const invoiceHint = el("span", "radio-hint", "（仅发票类型PDF文件可用）");
      invoiceLine.appendChild(invoiceHint);

      titleRadio.addEventListener("change", () => {
        if (!titleRadio.checked) return;
        params.source = "title";
        notify();
      });
      invoiceRadio.addEventListener("change", () => {
        if (!invoiceRadio.checked) return;
        params.source = "invoice";
        notify();
      });

      const posRow = fieldRow("插入位置", positionControl(params, notify));
      const custom = customPositionBlock(rule, params, notify);
      posRow.querySelector("select").addEventListener("change", () => {
        custom.hidden = params.position !== "custom";
      });

      body.append(titleLine, invoiceLine, posRow, custom, el("div", "rule-hint", "读取 PDF 元数据与首页文字，非 PDF 文件保持原名"));
      break;
    }

    case "unified_name": {
      const input = textInput(params.name, {
        placeholder: "请输入公共文件名",
        onInput: (value) => {
          params.name = value;
          notify();
        },
      });
      const wrap = el("div", "field-control");
      wrap.append(input, infoIcon("统一替换原文件名，扩展名保持不变"));
      body.appendChild(wrap);
      break;
    }

    default:
      break;
  }

  return body;
}

/* ------------------------------------------------------------ 规则列表 */

let draggingId = null;

function clearDropMarks(container) {
  container.querySelectorAll(".rule-card").forEach((card) => {
    card.classList.remove("drop-before", "drop-after");
  });
}

export function renderRuleList(container, rules, handlers) {
  container.innerHTML = "";
  if (!rules.length) {
    const empty = el("div", "rule-empty");
    empty.append(
      el("strong", "", "当前面板还没有规则"),
      el("span", "", "点击下方“添加规则”开始设置")
    );
    container.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  rules.forEach((rule, index) => {
    fragment.appendChild(createCard(rule, index, container, handlers));
  });
  container.appendChild(fragment);
}

function createCard(rule, index, container, handlers) {
  const card = el("article", `rule-card${rule.collapsed ? " is-collapsed" : ""}`);
  card.dataset.ruleId = rule.id;

  const head = el("div", "rule-head");
  const toggle = iconButton("rule-toggle", CHEVRON_ICON, "折叠 / 展开", () => {
    rule.collapsed = !rule.collapsed;
    card.classList.toggle("is-collapsed", rule.collapsed);
  });
  toggle.setAttribute("aria-expanded", String(!rule.collapsed));

  const badge = el("span", "rule-index", String(index + 1));
  const title = el("span", "rule-title", RULE_TITLES[rule.kind] || rule.kind);
  const spacer = el("span", "rule-spacer");
  const drag = iconButton("rule-drag", DRAG_ICON, "拖动排序", () => {});
  drag.draggable = true;
  drag.addEventListener("dragstart", (event) => {
    draggingId = rule.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", rule.id);
    card.classList.add("is-dragging");
  });
  drag.addEventListener("dragend", () => {
    draggingId = null;
    card.classList.remove("is-dragging");
    clearDropMarks(container);
  });

  const remove = iconButton("rule-remove", TRASH_ICON, "删除规则", () => {
    handlers.onRemove(rule);
  });

  head.append(toggle, badge, title, spacer, drag, remove);

  const body = buildFields(rule, handlers);

  card.addEventListener("dragover", (event) => {
    if (!draggingId || draggingId === rule.id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = card.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    card.classList.toggle("drop-after", after);
    card.classList.toggle("drop-before", !after);
  });
  card.addEventListener("dragleave", () => {
    card.classList.remove("drop-before", "drop-after");
  });
  card.addEventListener("drop", (event) => {
    if (!draggingId) return;
    event.preventDefault();
    const rect = card.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    const sourceId = draggingId;
    draggingId = null;
    clearDropMarks(container);
    if (sourceId !== rule.id) handlers.onReorder(sourceId, rule.id, after);
  });

  card.append(head, body);
  return card;
}

/* ------------------------------------------------------------ 添加菜单 */

export function renderAddMenu(container, kinds, onPick) {
  container.innerHTML = "";
  for (const kind of kinds) {
    const item = el("button", "rule-menu-item");
    item.type = "button";
    const icon = el("span", "rule-menu-icon");
    icon.innerHTML = RULE_ICONS[kind] || "";
    item.append(icon, el("span", "", RULE_TITLES[kind] || kind));
    item.addEventListener("click", () => onPick(kind));
    container.appendChild(item);
  }
}
