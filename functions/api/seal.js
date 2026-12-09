/**
 * 默认印章存取接口（Cloudflare Pages Functions）。
 * POST /api/seal
 *   { action: "get",  code }
 *   { action: "save", code, image: "data:image/png;base64,..." }
 *
 * 安全码只作为“取回自己印章”的口令，服务端仅保存它的 SHA-256。
 * 需要绑定 KV：binding = "SEAL_KV"。
 */

const KEY_PREFIX = "seal:";
const MAX_IMAGE_CHARS = 1_500_000;
const IMAGE_PATTERN = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function hashCode(code) {
  const buffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(code)
  );
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function onRequestPost({ request, env }) {
  if (!env.SEAL_KV) {
    return json(
      { ok: false, error: "服务器尚未绑定印章存储（KV），请联系管理员配置。" },
      503
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "请求格式不正确" }, 400);
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (code.length < 6 || code.length > 64) {
    return json({ ok: false, error: "安全码长度需要 6–64 位" }, 400);
  }

  const key = KEY_PREFIX + (await hashCode(code));

  if (body.action === "get") {
    const image = await env.SEAL_KV.get(key);
    if (!image) {
      return json({ ok: false, error: "没有找到该安全码对应的印章" }, 404);
    }
    return json({ ok: true, image });
  }

  if (body.action === "save") {
    const image = typeof body.image === "string" ? body.image : "";
    if (!IMAGE_PATTERN.test(image)) {
      return json({ ok: false, error: "印章图片格式不正确，请上传 PNG 或 JPG" }, 400);
    }
    if (image.length > MAX_IMAGE_CHARS) {
      return json({ ok: false, error: "印章图片过大，请压缩到 1MB 以内" }, 413);
    }
    await env.SEAL_KV.put(key, image);
    return json({ ok: true });
  }

  return json({ ok: false, error: "未知操作" }, 400);
}

export async function onRequestGet() {
  return json({ ok: false, error: "请使用 POST 请求" }, 405);
}
