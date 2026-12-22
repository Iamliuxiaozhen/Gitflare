import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson, parseCookieHeader } from "../session";

describe("AES-256-GCM stateless session crypto", () => {
  const secret = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  it("round-trips encrypted session payloads", async () => {
    const payload = {
      accessToken: "ghu_test_token_123",
      refreshToken: "ghr_refresh_456",
      expiresAt: Date.now() + 3600_000,
      user: { id: 1, login: "octocat", name: "Octo", avatarUrl: "https://example.com/a.png" },
    };
    const token = await encryptJson(payload, secret);
    expect(token).not.toContain("ghu_test_token_123");
    const decrypted = await decryptJson<typeof payload>(token, secret);
    expect(decrypted).toEqual(payload);
  });

  it("rejects tampered ciphertext and wrong secrets", async () => {
    const token = await encryptJson({ hello: "world" }, secret);
    const tampered = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    expect(await decryptJson(tampered, secret)).toBeNull();
    expect(await decryptJson(token, "wrong-secret")).toBeNull();
  });

  it("parses cookie headers cleanly", () => {
    const parsed = parseCookieHeader("foo=bar; forge_session=abc%2B123; theme=dark");
    expect(parsed).toEqual({ foo: "bar", forge_session: "abc+123", theme: "dark" });
  });
});
