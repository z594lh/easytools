/**
 * 页面对话框与轻提示。
 * 统一使用 index.html 中的 <dialog id="app-dialog">，不依赖原生 confirm。
 */

function getParts() {
  const dialog = document.getElementById("app-dialog");
  if (!dialog) throw new Error("页面缺少对话框容器");
  return {
    dialog,
    title: dialog.querySelector("#dialog-title"),
    body: dialog.querySelector("#dialog-body"),
    actions: dialog.querySelector("#dialog-actions"),
  };
}

/**
 * 打开对话框。
 * buttons: [{ label, value, primary, danger }]
 * 返回被点击按钮的 value（函数形式会即时求值）。
 */
function openDialog({ title, message = "", input = null, buttons }) {
  const { dialog, title: titleEl, body: bodyEl, actions } = getParts();

  titleEl.textContent = title;
  bodyEl.textContent = message;
  bodyEl.querySelectorAll("input").forEach((node) => node.remove());
  actions.innerHTML = "";

  let inputEl = null;
  if (input) {
    inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "dialog-input";
    inputEl.value = input.value ?? "";
    inputEl.spellcheck = false;
    bodyEl.appendChild(inputEl);
  }

  return new Promise((resolve) => {
    const finish = (value) => {
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
      resolve(typeof value === "function" ? value() : value);
    };

    const onCancel = (event) => {
      event.preventDefault();
      const cancelButton = buttons.find((btn) => btn.value === false || btn.value === null);
      finish(cancelButton ? cancelButton.value : null);
    };

    for (const btn of buttons) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = `btn${btn.primary ? " btn-primary" : ""}${btn.danger ? " btn-danger" : ""}`;
      element.textContent = btn.label;
      element.addEventListener("click", () => finish(btn.value));
      actions.appendChild(element);
    }

    dialog.addEventListener("cancel", onCancel);
    dialog.showModal();
    if (inputEl) {
      setTimeout(() => {
        inputEl.focus();
        inputEl.select();
      }, 30);
    }
  });
}

export function showAlert(title, message, { okText = "知道了" } = {}) {
  return openDialog({
    title,
    message,
    buttons: [{ label: okText, value: true, primary: true }],
  });
}

export function askConfirm(title, message, { okText = "确定", cancelText = "取消", danger = false } = {}) {
  return openDialog({
    title,
    message,
    buttons: [
      { label: cancelText, value: false },
      { label: okText, value: true, primary: true, danger },
    ],
  }).then((value) => value === true);
}

export function toast(message, { error = false, duration = 2800 } = {}) {
  let host = document.querySelector(".toast-host");
  if (!host) {
    host = document.createElement("div");
    host.className = "toast-host";
    document.body.appendChild(host);
  }
  const element = document.createElement("div");
  element.className = `toast${error ? " toast-error" : ""}`;
  element.textContent = message;
  host.appendChild(element);
  setTimeout(() => {
    element.style.transition = "opacity .2s ease";
    element.style.opacity = "0";
    setTimeout(() => element.remove(), 240);
  }, duration);
}
