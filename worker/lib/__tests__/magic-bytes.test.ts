import { describe, expect, it } from "vitest";
import { detectSafeImageMime } from "../magic-bytes";

describe("detectSafeImageMime", () => {
  it("accepts real PNG magic bytes", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(detectSafeImageMime(png)).toEqual({ mime: "image/png", ext: "png" });
  });

  it("accepts real JPEG magic bytes", () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(detectSafeImageMime(jpg)).toEqual({ mime: "image/jpeg", ext: "jpg" });
  });

  it("accepts real GIF89a magic bytes", () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
    expect(detectSafeImageMime(gif)).toEqual({ mime: "image/gif", ext: "gif" });
  });

  it("accepts real WebP RIFF/WEBP magic bytes", () => {
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectSafeImageMime(webp)).toEqual({ mime: "image/webp", ext: "webp" });
  });

  it("blocks SVG payloads to prevent same-site XSS on assets subdomain", () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectSafeImageMime(svg)).toBeNull();
  });

  it("blocks HTML and short payloads", () => {
    const html = new TextEncoder().encode("<!doctype html><script>evil()</script>");
    expect(detectSafeImageMime(html)).toBeNull();
    expect(detectSafeImageMime(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});
