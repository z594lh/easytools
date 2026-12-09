/**
 * 本地文件系统能力：File System Access API 封装。
 * Chrome / Edge 下可原地重命名或复制；其他浏览器由页面降级为 ZIP 下载。
 */

export function supportsFSA() {
  return (
    typeof window !== "undefined" &&
    typeof window.showDirectoryPicker === "function" &&
    Boolean(window.isSecureContext)
  );
}

export async function pickDirectory() {
  if (!supportsFSA()) throw new Error("当前浏览器不支持直接访问本地文件夹");
  return window.showDirectoryPicker({ id: "easytools-rename", mode: "readwrite" });
}

export function matchPatterns(name, patterns) {
  const text = String(patterns ?? "").trim();
  if (!text || text === "*" || text === "*.*") return true;
  const parts = text.split(/[;,\s]+/).filter(Boolean);
  if (!parts.length) return true;
  const lower = name.toLowerCase();
  return parts.some((part) => {
    const pattern = /[*?]/.test(part) ? part : `*.${part.replace(/^\./, "")}`;
    const escaped = pattern
      .toLowerCase()
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".");
    return new RegExp(`^${escaped}$`).test(lower);
  });
}

/**
 * 遍历文件夹，返回满足筛选条件的文件以及每个文件夹下的全部文件名
 * （用于“目标文件是否已存在”的校验）。
 */
export async function scanDirectory(rootHandle, { recursive = false, patterns = "*.*" } = {}) {
  const files = [];
  const namesByFolder = new Map();

  async function walk(directory, path) {
    const names = new Set();
    for await (const entry of directory.values()) {
      if (entry.kind === "directory") {
        if (recursive) {
          await walk(entry, path ? `${path}/${entry.name}` : entry.name);
        }
        continue;
      }
      names.add(entry.name.toLowerCase());
      if (matchPatterns(entry.name, patterns)) {
        files.push({
          parentHandle: directory,
          folderKey: path || ".",
          pathLabel: path,
          oldName: entry.name,
        });
      }
    }
    namesByFolder.set(path || ".", names);
  }

  await walk(rootHandle, "");
  files.sort((a, b) => `${a.pathLabel}/${a.oldName}`.localeCompare(`${b.pathLabel}/${b.oldName}`, "zh-Hans-CN"));
  return { files, namesByFolder };
}

function temporaryName() {
  return `.__easytools_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function fileExists(parentHandle, name) {
  try {
    await parentHandle.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

async function copyFile(parentHandle, fromName, toName, { overwrite = false } = {}) {
  if (!overwrite && (await fileExists(parentHandle, toName))) {
    throw new Error("目标文件已存在");
  }
  const sourceHandle = await parentHandle.getFileHandle(fromName);
  const file = await sourceHandle.getFile();
  const targetHandle = await parentHandle.getFileHandle(toName, { create: true });
  const writable = await targetHandle.createWritable();
  await file.stream().pipeTo(writable);
}

async function moveFile(parentHandle, fromName, toName) {
  const sourceHandle = await parentHandle.getFileHandle(fromName);
  if (typeof sourceHandle.move === "function") {
    await sourceHandle.move(toName);
    return;
  }
  if (fromName.toLowerCase() === toName.toLowerCase()) {
    throw new Error("当前浏览器不支持直接修改文件名大小写，请使用最新版 Chrome / Edge");
  }
  await copyFile(parentHandle, fromName, toName, { overwrite: true });
  await parentHandle.removeEntry(fromName);
}

/**
 * 执行原地重命名或复制。
 * items: [{ recordId, parentHandle, folderKey, oldName, newName }]
 * 返回 { done: 已成功的 item[], errors: [{ name, message }] }
 */
export async function executeRename(items, { copy = false } = {}) {
  const done = [];
  const errors = [];

  if (!items.length) return { done, errors };

  if (copy) {
    for (const item of items) {
      try {
        await copyFile(item.parentHandle, item.oldName, item.newName);
        done.push(item);
      } catch (error) {
        errors.push({ name: item.oldName, message: error?.message || String(error) });
      }
    }
    return { done, errors };
  }

  const sources = new Set(
    items.map((item) => `${item.folderKey}\u0000${item.oldName.toLowerCase()}`)
  );
  const needsStaging = items.some((item) => {
    if (item.newName === item.oldName) return false;
    return sources.has(`${item.folderKey}\u0000${item.newName.toLowerCase()}`);
  });

  if (!needsStaging) {
    for (const item of items) {
      try {
        await moveFile(item.parentHandle, item.oldName, item.newName);
        done.push(item);
      } catch (error) {
        errors.push({ name: item.oldName, message: error?.message || String(error) });
      }
    }
    return { done, errors };
  }

  // 整批改名可能互相占用目标名（如 A→B、B→A），先统一移到临时名再落位
  const staged = [];
  for (const item of items) {
    const tempName = temporaryName();
    try {
      await moveFile(item.parentHandle, item.oldName, tempName);
      staged.push({ item, tempName });
    } catch (error) {
      errors.push({ name: item.oldName, message: error?.message || String(error) });
    }
  }

  for (const { item, tempName } of staged) {
    try {
      await moveFile(item.parentHandle, tempName, item.newName);
      done.push(item);
    } catch (error) {
      errors.push({ name: item.oldName, message: error?.message || String(error) });
      try {
        await moveFile(item.parentHandle, tempName, item.oldName);
      } catch {
        /* 回滚失败时保留临时文件，错误信息中已提示 */
      }
    }
  }

  return { done, errors };
}

/** 撤销“另存为副本”：删除已生成的副本文件。 */
export async function removeCopiedFiles(items) {
  const done = [];
  const errors = [];
  for (const item of items) {
    try {
      await item.parentHandle.removeEntry(item.newName);
      done.push(item);
    } catch (error) {
      errors.push({ name: item.newName, message: error?.message || String(error) });
    }
  }
  return { done, errors };
}
