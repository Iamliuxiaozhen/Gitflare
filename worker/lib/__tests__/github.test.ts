import { describe, expect, it } from "vitest";
import { ApiError, sanitizeReturnTo, validateRepoName } from "../constants";
import { assertPublicRepoObject } from "../github";

describe("security & privacy guards", () => {
  it("validates repository names and blocks traversal", () => {
    expect(validateRepoName("gitflare")).toBe("gitflare");
    expect(validateRepoName("hello-world.git", true)).toBe("hello-world");
    expect(() => validateRepoName("..")).toThrow(ApiError);
    expect(() => validateRepoName("owner/repo")).toThrow(ApiError);
    expect(() => validateRepoName("")).toThrow(ApiError);
  });

  it("sanitizes OAuth returnTo against open redirects", () => {
    expect(sanitizeReturnTo("/gitflare/pull/4")).toBe("/gitflare/pull/4");
    expect(sanitizeReturnTo("https://evil.example")).toBe("/");
    expect(sanitizeReturnTo("//evil.example/phish")).toBe("/");
    expect(sanitizeReturnTo("/\\evil")).toBe("/");
  });

  it("returns 404 when a repo object is private or null", () => {
    expect(() => assertPublicRepoObject({ private: false })).not.toThrow();
    expect(() => assertPublicRepoObject({ isPrivate: false })).not.toThrow();
    expect(() => assertPublicRepoObject({ private: true })).toThrowError("Repository not found");
    expect(() => assertPublicRepoObject({ isPrivate: true })).toThrowError("Repository not found");
    expect(() => assertPublicRepoObject(null)).toThrowError("Repository not found");
  });
});
