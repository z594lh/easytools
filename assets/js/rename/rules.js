/**
 * 批量重命名规则引擎（纯函数，无 DOM 依赖）。
 * 规则按列表顺序自上而下执行，全部作用于主文件名，扩展名保持不变。
 */

export const PANELS = Object.freeze([
  {
    id: "insert",
    label: "插入",
    kinds: ["insert_number", "insert_text", "insert_date"],
  },
  {
    id: "replace",
    label: "替换",
    kinds: ["replace_text", "replace_case"],
  },
  {
    id: "remove",
    label: "删除",
    kinds: ["remove_chars", "keep_chars"],
  },
  {
    id: "smart",
    label: "智能识别",
    kinds: ["smart"],
  },
  {
    id: "custom",
    label: "自定义",
    kinds: [
      "unified_name",
      "insert_number",
      "replace_text",
      "insert_text",
      "insert_date",
      "keep_chars",
      "remove_chars",
      "replace_case",
    ],
  },
]);

export const RULE_TITLES = Object.freeze({
  insert_text: "插入字符",
  insert_number: "插入编号",
  insert_date: "插入日期",
  replace_text: "替换字符",
  replace_case: "替换大小写",
  remove_chars: "删除字符",
  keep_chars: "保留字符",
  smart: "智能识别",
  unified_name: "统一名称",
});

export const POSITION_CHOICES = Object.freeze([
  ["首位", "start"],
  ["末位", "end"],
  ["自定义", "custom"],
  ["覆盖原名", "replace"],
]);

export const DATE_FORMATS = Object.freeze([
  ["yyyy-mm-dd", "yyyy-mm-dd"],
  ["yyyyMMdd", "yyyyMMdd"],
  ["yy-mm-dd", "yy-mm-dd"],
  ["dd-mm-yyyy", "dd-mm-yyyy"],
  ["mm-dd-yyyy", "mm-dd-yyyy"],
  ["yyyy年mm月dd日", "yyyy年mm月dd日"],
]);

export const CASE_CHOICES = Object.freeze([
  ["不改变", "none"],
  ["全部大写", "upper"],
  ["全部小写", "lower"],
  ["首字母大写", "title"],
]);

const PANEL_OF = Object.freeze({
  insert_text: "insert",
  insert_number: "insert",
  insert_date: "insert",
  replace_text: "replace",
  replace_case: "replace",
  remove_chars: "remove",
  keep_chars: "remove",
  smart: "smart",
  unified_name: "custom",
});

export const DEFAULT_PARAMS = Object.freeze({
  insert_text: {
    text: "",
    position: "end",
    index: 1,
    fromRight: false,
    anchorMode: "index",
    afterChar: "",
    beforeChar: "",
  },
  insert_number: {
    start: 1,
    digits: 1,
    step: 1,
    position: "end",
    index: 1,
    fromRight: false,
    anchorMode: "index",
    afterChar: "",
    beforeChar: "",
  },
  insert_date: {
    date: todayIso(),
    format: "yyyy-mm-dd",
    position: "end",
    index: 1,
    fromRight: false,
    anchorMode: "index",
    afterChar: "",
    beforeChar: "",
  },
  replace_text: { find: "", replace: "" },
  replace_case: { mode: "none" },
  remove_chars: { letters: false, digits: false, symbols: false, chinese: false, text: "" },
  keep_chars: { mode: "range", range: "1-5", fromRight: false, chars: "" },
  smart: {
    source: "title",
    position: "replace",
    index: 1,
    fromRight: false,
    anchorMode: "index",
    afterChar: "",
    beforeChar: "",
  },
  unified_name: { name: "" },
});

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const RESERVED_NAMES = new Set([
  "CON", "PRN", "AUX", "NUL",
  ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`),
]);

const INVALID_CHARS_RE = /[<>:"/\\|?*]/;
const TRAILING_RE = /[ .]+$/;
const LETTER_RE = /[A-Za-z]/g;
const DIGIT_RE = /[0-9]/g;
const CHINESE_RE = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
const SYMBOL_RE = /[!-/:-@\[-`{-~\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65]/g;

let ruleSeq = 0;

/** 创建规则；panel 决定它显示在哪个标签页。 */
export function createRule(kind, panel = "", params = {}) {
  if (!DEFAULT_PARAMS[kind]) throw new Error(`未知规则类型：${kind}`);
  ruleSeq += 1;
  const panelId = PANELS.some((item) => item.id === panel) ? panel : PANEL_OF[kind] || "custom";
  return {
    id: `r${ruleSeq}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    panel: panelId,
    collapsed: false,
    params: { ...DEFAULT_PARAMS[kind], ...params },
  };
}

export function ruleTitle(kind) {
  return RULE_TITLES[kind] || kind;
}

export function rulePanel(kind) {
  return PANEL_OF[kind] || "custom";
}

/** 每个面板的默认规则，互不共享。 */
export function createDefaultRules() {
  return {
    insert: [createRule("insert_text", "insert")],
    replace: [createRule("replace_text", "replace")],
    remove: [createRule("remove_chars", "remove")],
    smart: [createRule("smart", "smart")],
    custom: [createRule("unified_name", "custom")],
  };
}

/** 拆分文件名与扩展名（.gitignore 视为无扩展名）。 */
export function splitName(name) {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return { stem: name, ext: "" };
  return { stem: name.slice(0, dot), ext: name.slice(dot) };
}

/** 返回文件名校验问题，空字符串表示合法。 */
export function nameProblems(name) {
  if (!name) return "文件名不能为空";
  if (INVALID_CHARS_RE.test(name)) return '包含非法字符 \\ / : * ? " < > |';
  if (TRAILING_RE.test(name)) return "不能以空格或点结尾";
  const { stem } = splitName(name);
  if (!stem) return "文件名不能为空";
  if (RESERVED_NAMES.has(name.split(".")[0].toUpperCase())) return "Windows 保留名称";
  if (name.length > 255) return "文件名过长";
  return "";
}

function toInt(value, fallback) {
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) ? num : fallback;
}

function padNumber(value, digits) {
  const text = String(value);
  const width = Math.max(1, digits);
  return text.length >= width ? text : "0".repeat(width - text.length) + text;
}

function insertCustom(stem, value, params) {
  const mode = params.anchorMode || "index";

  if (mode === "after" || mode === "before") {
    const needle = String((mode === "after" ? params.afterChar : params.beforeChar) ?? "");
    if (!needle) return stem;
    const at = stem.indexOf(needle);
    if (at < 0) return stem;
    const pos = mode === "after" ? at + needle.length : at;
    return stem.slice(0, pos) + value + stem.slice(pos);
  }

  const chars = Array.from(stem);
  const index = Math.max(1, toInt(params.index, 1));
  const boundary = params.fromRight
    ? Math.max(0, chars.length - index + 1)
    : Math.min(chars.length, index);
  chars.splice(boundary, 0, value);
  return chars.join("");
}

function place(stem, value, params) {
  switch (params.position) {
    case "start":
      return value + stem;
    case "replace":
      return value;
    case "custom":
      return insertCustom(stem, value, params);
    default:
      return stem + value;
  }
}

function two(value) {
  return String(value).padStart(2, "0");
}

/** 按格式输出日期；日期为空时使用今天。 */
export function formatDate(value, format) {
  let year;
  let month;
  let day;
  const matched = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (matched) {
    year = Number(matched[1]);
    month = Number(matched[2]);
    day = Number(matched[3]);
  } else {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
    day = now.getDate();
  }
  const mm = two(month);
  const dd = two(day);
  switch (format) {
    case "yyyyMMdd":
      return `${year}${mm}${dd}`;
    case "yy-mm-dd":
      return `${String(year).slice(-2)}-${mm}-${dd}`;
    case "dd-mm-yyyy":
      return `${dd}-${mm}-${year}`;
    case "mm-dd-yyyy":
      return `${mm}-${dd}-${year}`;
    case "yyyy年mm月dd日":
      return `${year}年${mm}月${dd}日`;
    default:
      return `${year}-${mm}-${dd}`;
  }
}

function replaceText(stem, find, replacement) {
  const needle = String(find ?? "");
  if (!needle) return stem;
  return stem.split(needle).join(String(replacement ?? ""));
}

function changeCase(stem, mode) {
  switch (mode) {
    case "upper":
      return stem.toUpperCase();
    case "lower":
      return stem.toLowerCase();
    case "title":
      return stem.replace(/[A-Za-z]+/g, (word) => word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase());
    default:
      return stem;
  }
}

function removeChars(stem, params) {
  let out = stem;
  if (params.letters) out = out.replace(LETTER_RE, "");
  if (params.digits) out = out.replace(DIGIT_RE, "");
  if (params.chinese) out = out.replace(CHINESE_RE, "");
  if (params.symbols) out = out.replace(SYMBOL_RE, "");
  const custom = String(params.text ?? "");
  if (custom) {
    const set = new Set(Array.from(custom));
    out = Array.from(out).filter((ch) => !set.has(ch)).join("");
  }
  return out;
}

function parseRange(expr, length, fromRight) {
  const matched = String(expr ?? "").trim().match(/^(\d+)(?:\s*[-~]\s*(\d+))?$/);
  if (!matched) return null;
  let from = Math.max(1, Number(matched[1]));
  let to = matched[2] ? Math.max(1, Number(matched[2])) : from;
  if (from > to) [from, to] = [to, from];
  if (fromRight) {
    const start = Math.max(0, length - to);
    const end = Math.min(length - 1, length - from);
    if (end < start) return null;
    return [start, end];
  }
  if (from > length) return null;
  return [from - 1, Math.min(length - 1, to - 1)];
}

function keepChars(stem, params) {
  const chars = Array.from(stem);
  if (params.mode === "chars") {
    const set = new Set(Array.from(String(params.chars ?? "")));
    if (!set.size) return stem;
    return chars.filter((ch) => set.has(ch)).join("");
  }
  const range = parseRange(params.range, chars.length, Boolean(params.fromRight));
  if (!range) return stem;
  return chars.slice(range[0], range[1] + 1).join("");
}

/** 智能识别取值：内容标题或发票信息，取不到时返回空字符串。 */
export function smartValue(record, params = {}) {
  const meta = record?.meta;
  if (!meta || meta.error) return "";
  if (params.source === "invoice") return String(meta.invoice || "");
  return String(meta.title || "");
}

/**
 * 依次应用规则。
 * record 用于智能识别读取已提取的 PDF 信息；counters 保存每条编号规则的下一个序号。
 */
export function applyRules(stem, rules, context = {}) {
  const counters = context.counters || new Map();
  const record = context.record || null;
  let value = stem;

  for (const rule of rules) {
    const params = rule.params || {};
    switch (rule.kind) {
      case "insert_text":
        value = place(value, String(params.text ?? ""), params);
        break;
      case "insert_number": {
        const seq = counters.has(rule.id) ? counters.get(rule.id) : toInt(params.start, 1);
        value = place(value, padNumber(seq, toInt(params.digits, 1)), params);
        counters.set(rule.id, seq + Math.max(0, toInt(params.step, 1)));
        break;
      }
      case "insert_date":
        value = place(value, formatDate(params.date, params.format), params);
        break;
      case "replace_text":
        value = replaceText(value, params.find, params.replace);
        break;
      case "replace_case":
        value = changeCase(value, params.mode);
        break;
      case "remove_chars":
        value = removeChars(value, params);
        break;
      case "keep_chars":
        value = keepChars(value, params);
        break;
      case "unified_name": {
        const name = String(params.name ?? "");
        if (name) value = name;
        break;
      }
      case "smart": {
        const smart = smartValue(record, params);
        if (smart) value = place(value, smart, params);
        break;
      }
      default:
        break;
    }
  }
  return value;
}

function folderKeyOf(folderKey, name) {
  return `${folderKey}\u0000${name.toLowerCase()}`;
}

/**
 * 计算整批文件的新文件名并校验冲突。
 *
 * records: [{ id, oldName, folderKey, checked, manualName, meta }]
 * rules: 已按“仅应用当前面板”过滤后的规则数组
 * options.exists(folderKey, name)  目标文件是否已存在
 * options.allowPermutation         允许 A→B、B→A 这类整批互换
 *
 * 返回 Map<id, { newName, status, message, note }>
 */
export function planNames(records, rules, options = {}) {
  const exists = typeof options.exists === "function" ? options.exists : null;
  const allowPermutation = options.allowPermutation !== false;
  const rows = new Map();
  const counters = new Map();
  const smartRule = rules.find((rule) => rule.kind === "smart") || null;

  for (const record of records) {
    if (!record.checked) {
      rows.set(record.id, { newName: record.oldName, status: "unchecked", message: "未选择", note: "" });
      continue;
    }

    const { stem, ext } = splitName(record.oldName);
    const autoName = applyRules(stem, rules, { counters, record });
    const newName = record.manualName || autoName + ext;

    let note = "";
    if (smartRule && !smartValue(record, smartRule.params)) {
      note = record.meta ? "未识别到有效内容" : "仅支持 PDF 文件";
    }
    rows.set(record.id, { newName, status: "ok", message: "", note });
  }

  const sources = new Set();
  for (const record of records) {
    if (record.checked) sources.add(folderKeyOf(record.folderKey, record.oldName));
  }

  const seen = new Map();
  for (const record of records) {
    if (!record.checked) continue;
    const row = rows.get(record.id);
    if (!row) continue;

    const problem = nameProblems(row.newName);
    if (problem) {
      row.status = "error";
      row.message = problem;
      continue;
    }
    if (row.newName === record.oldName) {
      row.status = "unchanged";
      row.message = row.note || "未变化";
      continue;
    }

    const targetKey = folderKeyOf(record.folderKey, row.newName);
    if (seen.has(targetKey)) {
      const other = seen.get(targetKey);
      row.status = "error";
      row.message = "文件名重复";
      other.status = "error";
      other.message = "文件名重复";
      continue;
    }
    seen.set(targetKey, row);

    if (exists && exists(record.folderKey, row.newName)) {
      const ownKey = folderKeyOf(record.folderKey, record.oldName);
      const allowed = allowPermutation && (targetKey === ownKey || sources.has(targetKey));
      if (!allowed) {
        row.status = "error";
        row.message = "目标文件已存在";
      }
    }
  }

  return rows;
}
