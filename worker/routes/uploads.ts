import { Hono } from "hono";
import { ApiError, MAX_UPLOAD_BYTES, getR2PublicOrigin } from "../lib/constants";
import type { AppEnv } from "../lib/env";
import { detectSafeImageMime } from "../lib/magic-bytes";

const uploads = new Hono<AppEnv>();

uploads.post("/", async (c) => {
  const session = c.get("session");
  if (!session) {
    throw new ApiError(401, "Sign in with GitHub to upload images");
  }
  const publicOrigin = getR2PublicOrigin(c.env);
  if (!c.env.UPLOADS || !publicOrigin) {
    throw new ApiError(503, "R2 image uploads are not configured (set UPLOADS binding and R2_PUBLIC_ORIGIN)");
  }

  const form = await c.req.parseBody();
  const file = form["file"];
  if (!(file instanceof File)) {
    throw new ApiError(400, "Missing multipart file field");
  }

  if (file.size === 0) {
    throw new ApiError(400, "Uploaded file is empty");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(413, "File exceeds 5MB maximum upload size");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectSafeImageMime(bytes);
  if (!detected) {
    throw new ApiError(415, "Only real PNG, JPEG, GIF, and WebP images are allowed (SVG/HTML blocked)");
  }

  const now = new Date();
  const ym = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const key = `uploads/${ym}/${crypto.randomUUID()}.${detected.ext}`;

  await c.env.UPLOADS.put(key, bytes, {
    httpMetadata: {
      contentType: detected.mime,
      cacheControl: "public, max-age=31536000, immutable",
    },
    customMetadata: {
      uploadedBy: session.user.login,
      originalName: file.name.slice(0, 120),
    },
  });

  return c.json(
    {
      key,
      url: `${publicOrigin}/${key}`,
      mime: detected.mime,
      size: bytes.byteLength,
    },
    201
  );
});

export default uploads;
