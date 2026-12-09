/**
 * 批量重命名规则引擎（纯函数，无 DOM 依赖）。
 * 规则行为与桌面版 rename_core.py 保持一致，便于两端结果统一。
 */

export const RULE_TITLES = Object.freeze({
  insert_text: "插入字符",
  insert_number: "插入编号",
  replace: "替换内容",
  remove: "删除字符",
  smart: "智能识别",
  custom: "自定义格式",
});

export const RULE_ORDER = ["insert_text", "insert_number", "replace", "remove", "smart", "custom"];

export const POSITION_CHOICES = [
  ["末尾", "end"],
  ["开头", "start"],
  ["指定位置", "index"],
];

export const REMOVE_MODE_CHOICES = [
  ["指定位置", "range"],
  ["指定文本", "chars"],
];

export const SMART_CHOICES = [
  ["清除多余空格", "collapse_spaces"],
  ["删除所有空格", "remove_spaces"],
  ["全部大写", "upper"],
  ["全部小写", "lower"],
  ["单词首字母大写", "title"],
  ["全角转半角", "full_to_half"],
  ["删除所有数字", "remove_digits"],
  ["删除所有汉字", "remove_chinese"],
];

export const DEFAULT_PARAMS = {
  insert_text: { text: "", position: "end", index: 1 },
  insert_number: { start: 1, digits: 2, step: 1, position: "end", index: 1 },
  replace: { find: "", replace: "", regex: false, case_sensitive: true },
  remove: { mode: "range", start: 1, count: 1, chars: "" },
  smart: { action: "collapse_spaces" },
  custom: {
    name: "",
    seq_enabled: true,
    start: 1,
    digits: 3,
    step: 1,
    position: "end",
    index: 1,
    ext_mode: "keep",
    ext: "",
  },
};

const RESERVED_NAMES = new Set([
  "CON", "PRN", "AUX", "NUL",
  ...Array.from({ length: 9 }, (_, i) => `COM${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `LPT${i + 1}`),
]);

const INVALID_CHARS_RE = /[<>:"/\\|?*]/;
const TRAILING_RE = /[ .]+$/;

let ruleCounter = 0;

/** 创建一条规则（params 会与默认值合并）。 */
export function createRule(kind, params = {}) {
  if (!DEFAULT_PARAMS[kind]) throw new Error(`未知规则类型：${kind}`);
  ruleCounter += 1;
  return {
    id: `r${ruleCounter}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    enabled: true,
    params: { ...DEFAULT_PARAMS[kind], ...params },
  };
}

export function ruleTitle(kind) {
  return RULE_TITLES[kind] || kind;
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

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function insertAt(stem, text, position, index) {
  if (position === "start") return text + stem;
  if (position === "end") return stem + text;
  const pos = Math.min(Math.max(0, toInt(index, 1) - 1), stem.length);
  return stem.slice(0, pos) + text + stem.slice(pos);
}

function fullToHalf(text) {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === 0x3000) out += " ";
    else if (code >= 0xff01 && code <= 0xff5e) out += String.fromCharCode(code - 0xfee0);
    else out += ch;
  }
  return out;
}

function smartTransform(stem, action) {
  switch (action) {
    case "collapse_spaces":
      return stem.replace(/\s+/g, " ").trim();
    case "remove_spaces":
      return stem.replace(/\s+/g, "");
    case "upper":
      return stem.toUpperCase();
    case "lower":
      return stem.toLowerCase();
    case "title":
      return stem.replace(/[A-Za-z]+/g, (word) => word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase());
    case "full_to_half":
      return fullToHalf(stem);
    case "remove_digits":
      return stem.replace(/\d+/g, "");
    case "remove_chinese":
      return stem.replace(/[\u4e00-\u9fff]+/g, "");
    default:
      return stem;
  }
}

function applyReplace(stem, params) {
  const find = String(params.find ?? "");
  if (!find) return stem;
  const replacement = String(params.replace ?? "");
  const caseSensitive = Boolean(params.case_sensitive);

  if (params.regex) {
    try {
      return stem.replace(new RegExp(find, caseSensitive ? "g" : "gi"), replacement);
    } catch {
      return stem;
    }
  }
  if (caseSensitive) return stem.split(find).join(replacement);
  return stem.replace(new RegExp(escapeRegExp(find), "gi"), () => replacement);
}

function applyRemove(stem, params) {
  if (params.mode === "chars") {
    const needle = String(params.chars ?? "");
    if (!needle) return stem;
    return stem.split(needle).join("");
  }
  const start = Math.max(1, toInt(params.start, 1));
  const count = Math.max(0, toInt(params.count, 0));
  return stem.slice(0, start - 1) + stem.slice(start - 1 + count);
}

function normalizeExtension(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return text.startsWith(".") ? text : `.${text}`;
}

/** 自定义命名：固定名称 + 可选自增序号 + 扩展名策略。 */
function buildCustomName(originalExt, params, seq) {
  const base = String(params.name ?? "");
  const seqText = params.seq_enabled ? padNumber(seq, toInt(params.digits, 1)) : "";

  let stem;
  if (!seqText) {
    stem = base;
  } else if (params.position === "start") {
    stem = seqText + base;
  } else if (params.position === "index") {
    const pos = Math.min(Math.max(0, toInt(params.index, 1) - 1), base.length);
    stem = base.slice(0, pos) + seqText + base.slice(pos);
  } else {
    stem = base + seqText;
  }

  const ext = params.ext_mode === "custom" ? normalizeExtension(params.ext) : originalExt;
  return { stem, ext };
}

/**
 * 对单个文件应用规则列表。
 * counters 用于保存每条编号规则的当前序号（按规则 id 区分）。
 */
export function applyRules(stem, ext, rules, counters) {
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const p = rule.params || {};
    switch (rule.kind) {
      case "insert_text":
        stem = insertAt(stem, String(p.text ?? ""), p.position || "end", p.index);
        break;
      case "insert_number": {
        const seq = counters.has(rule.id) ? counters.get(rule.id) : toInt(p.start, 1);
        stem = insertAt(stem, padNumber(seq, toInt(p.digits, 1)), p.position || "end", p.index);
        counters.set(rule.id, seq + Math.max(0, toInt(p.step, 1)));
        break;
      }
      case "replace":
        stem = applyReplace(stem, p);
        break;
      case "remove":
        stem = applyRemove(stem, p);
        break;
      case "smart":
        stem = smartTransform(stem, p.action || "collapse_spaces");
        break;
      case "custom": {
        const seq = counters.has(rule.id) ? counters.get(rule.id) : toInt(p.start, 1);
        if (p.seq_enabled) counters.set(rule.id, seq + Math.max(0, toInt(p.step, 1)));
        ({ stem, ext } = buildCustomName(ext, p, seq));
        break;
      }
      default:
        break;
    }
  }
  return stem + ext;
}

function folderKeyOf(folderKey, name) {
  return `${folderKey}\u0000${name.toLowerCase()}`;
}

/**
 * 计算整批文件的新文件名并校验冲突。
 *
 * records: [{ id, oldName, folderKey, checked, manualName, pathLabel }]
 * options:
 *   exists(folderKey, name) -> boolean   目标文件是否已存在（FSA 模式传入）
 *   allowPermutation                     允许 A→B、B→A 这类整批互换（原地重命名时为 true）
 *
 * 返回 Map<id, { newName, status: 'ok'|'unchanged'|'unchecked'|'error', message }>
 */
export function planNames(records, rules, options = {}) {
  const exists = typeof options.exists === "function" ? options.exists : null;
  const allowPermutation = options.allowPermutation !== false;
  const activeRules = rules.filter((rule) => rule.enabled);
  const rows = new Map();
  const counters = new Map();

  for (const record of records) {
    if (!record.checked) {
      rows.set(record.id, { newName: record.oldName, status: "unchecked", message: "未选择" });
      continue;
    }
    let newName = record.manualName;
    if (!newName) {
      const { stem, ext } = splitName(record.oldName);
      newName = applyRules(stem, ext, activeRules, counters);
    }
    rows.set(record.id, { newName, status: "ok", message: "" });
  }

  // 同一文件夹内所有被勾选文件的原名，用于判断“整批互换”是否合法
  const sources = new Set();
  for (const record of records) {
    if (record.checked) sources.add(folderKeyOf(record.folderKey, record.oldName));
  }

  const seen = new Map();

  for (const record of records) {
    if (!record.checked) continue;
    const row = rows.get(record.id);
    if (!row || row.status !== "ok") continue;

    const problem = nameProblems(row.newName);
    if (problem) {
      row.status = "error";
      row.message = problem;
      continue;
    }
    if (row.newName === record.oldName) {
      row.status = "unchanged";
      row.message = "未变化";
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
