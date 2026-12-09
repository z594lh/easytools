/**
 * 执行层：原地重命名 / 生成副本 / 撤销 / ZIP 下载。
 * 只负责调用能力模块并更新状态，界面刷新通过回调交给 app.js。
 */

import { executeRename, removeCopiedFiles } from "./fsa.js";
import { createZip } from "./zip.js";
import { askConfirm, showAlert, toast } from "./dialog.js";

function formatErrors(errors, limit = 8) {
  const lines = errors.slice(0, limit).map((item) => `${item.name}：${item.message}`);
  if (errors.length > limit) lines.push(`……共 ${errors.length} 个错误`);
  return lines.join("\n");
}

function actionableRecords(state) {
  return state.records.filter((record) => {
    return record.checked && state.rows.get(record.id)?.status === "ok";
  });
}

function conflictCount(state) {
  return state.records.filter((record) => {
    return record.checked && state.rows.get(record.id)?.status === "error";
  }).length;
}

export async function runFolder(state, { refresh, setBusy }) {
  const targets = actionableRecords(state);
  if (!targets.length) {
    await showAlert("无法执行", "当前没有可处理的文件，请检查勾选状态或冲突提示。");
    return;
  }

  const copy = state.saveMode === "copy";
  const verb = copy ? "创建副本" : "重命名";
  const conflicts = conflictCount(state);
  let message = `即将${verb} ${targets.length} 个文件。`;
  if (conflicts) message += `\n另有 ${conflicts} 个文件存在冲突，将被跳过。`;
  message += copy
    ? "\n\n原文件会保留，副本生成在相同文件夹。是否继续？"
    : "\n\n文件名会直接在原文件夹中修改。是否继续？";

  const confirmed = await askConfirm(`确认${verb}`, message, {
    okText: verb,
  });
  if (!confirmed) return;

  const items = targets.map((record) => ({
    recordId: record.id,
    parentHandle: record.parentHandle,
    folderKey: record.folderKey,
    oldName: record.oldName,
    newName: state.rows.get(record.id).newName,
  }));

  setBusy(true);
  let result;
  try {
    result = await executeRename(items, { copy });
  } catch (error) {
    setBusy(false);
    await showAlert(`${verb}失败`, error?.message || String(error));
    return;
  }

  for (const item of result.done) {
    const record = state.records.find((rec) => rec.id === item.recordId);
    const names = state.namesByFolder.get(item.folderKey);
    if (names) {
      if (!copy) names.delete(item.oldName.toLowerCase());
      names.add(item.newName.toLowerCase());
    }
    if (record && !copy) {
      record.oldName = item.newName;
      record.manualName = null;
    } else if (record && copy) {
      // 副本已生成，原文件不参与后续处理，避免重复生成
      record.checked = false;
    }
  }

  if (result.done.length) {
    state.lastUndo = {
      type: copy ? "copy" : "rename",
      items: result.done.map((item) => ({ ...item })),
    };
  }

  setBusy(false);
  refresh();

  if (result.errors.length) {
    await showAlert(
      "部分完成",
      `成功 ${result.done.length} 个，失败 ${result.errors.length} 个。\n\n${formatErrors(result.errors)}`
    );
  } else {
    toast(copy ? `已创建 ${result.done.length} 个副本` : `已重命名 ${result.done.length} 个文件`);
  }
}

export async function undoLast(state, { refresh, setBusy }) {
  const undo = state.lastUndo;
  if (!undo) return;

  const isCopy = undo.type === "copy";
  const title = isCopy ? "撤销副本" : "撤销重命名";
  const message = isCopy
    ? "将删除本次生成的副本文件，原文件不受影响。是否继续？"
    : "将把文件名恢复为本次操作之前的状态。是否继续？";
  const confirmed = await askConfirm(title, message, { okText: "撤销" });
  if (!confirmed) return;

  setBusy(true);
  let result;
  try {
    if (isCopy) {
      result = await removeCopiedFiles(undo.items);
    } else {
      const reversed = undo.items.map((item) => ({
        ...item,
        oldName: item.newName,
        newName: item.oldName,
      }));
      result = await executeRename(reversed, { copy: false });
    }
  } catch (error) {
    setBusy(false);
    await showAlert("撤销失败", error?.message || String(error));
    return;
  }

  for (const item of result.done) {
    const names = state.namesByFolder.get(item.folderKey);
    if (isCopy) {
      if (names) names.delete(item.newName.toLowerCase());
    } else {
      const record = state.records.find((rec) => rec.id === item.recordId);
      if (record) record.oldName = item.newName;
      if (names) {
        names.delete(item.oldName.toLowerCase());
        names.add(item.newName.toLowerCase());
      }
    }
  }

  state.lastUndo = null;
  setBusy(false);
  refresh();

  if (result.errors.length) {
    await showAlert(
      "部分撤销成功",
      `成功 ${result.done.length} 个，失败 ${result.errors.length} 个。\n\n${formatErrors(result.errors)}`
    );
  } else {
    toast(isCopy ? `已删除 ${result.done.length} 个副本` : `已撤销 ${result.done.length} 个文件`);
  }
}

function timestamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export async function downloadZip(state, { setBusy, onProgress }) {
  const targets = actionableRecords(state);
  if (!targets.length) {
    await showAlert("无法下载", "当前没有可打包的文件，请检查勾选状态或冲突提示。");
    return;
  }

  const entries = [];
  for (const record of targets) {
    if (!record.file) {
      await showAlert("文件已失效", `请重新选择文件：${record.oldName}`);
      return;
    }
    entries.push({ name: state.rows.get(record.id).newName, blob: record.file });
  }

  setBusy(true);
  try {
    const blob = await createZip(entries, {
      onProgress: (done, total) => onProgress?.(`正在打包 ${done}/${total}…`),
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `批量重命名_${timestamp()}.zip`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`已生成 ${entries.length} 个文件的压缩包`);
  } catch (error) {
    await showAlert("打包失败", error?.message || String(error));
  } finally {
    setBusy(false);
  }
}
