/**
 * 默认印章存取：调用 Pages Functions（/api/seal），安全码仅用于定位印章。
 */

const ENDPOINT = "/api/seal";

async function request(payload) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("网络请求失败，请稍后重试");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    /* 非 JSON 响应 */
  }

  if (!response.ok || !data || data.ok !== true) {
    const message =
      (data && data.error) || `印章服务暂不可用（${response.status}）`;
    throw new Error(message);
  }
  return data;
}

export async function loadDefaultSeal(code) {
  const data = await request({ action: "get", code });
  if (typeof data.image !== "string") {
    throw new Error("返回的印章数据无效");
  }
  return data.image;
}

export async function saveDefaultSeal(code, image) {
  await request({ action: "save", code, image });
}
