import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../../index";

const MOCK_ENV = {
  GITHUB_OWNER: "octocat",
  SITE_NAME: "Gitflare",
  R2_PUBLIC_ORIGIN: "https://assets.gitflare.example",
  APP_ORIGIN: "https://gitflare.example",
  GITHUB_APP_CLIENT_ID: "",
  GITHUB_APP_CLIENT_SECRET: "",
  GITHUB_PUBLIC_READ_TOKEN: "",
  SESSION_SECRET: "test-secret",
  UPLOADS: {} as R2Bucket,
};

describe("Git Smart HTTP read-only proxy", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects git-receive-pack (push) with 403 and site name", async () => {
    const res1 = await app.request(
      "https://gitflare.example/hello-world.git/info/refs?service=git-receive-pack",
      { method: "GET" },
      MOCK_ENV
    );
    expect(res1.status).toBe(403);
    expect(await res1.text()).toContain("Gitflare");

    const res2 = await app.request(
      "https://gitflare.example/hello-world.git/git-receive-pack",
      { method: "POST" },
      MOCK_ENV
    );
    expect(res2.status).toBe(403);
  });

  it("proxies git-upload-pack to configured github.com/{owner} without forwarding cookies", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("001e# service=git-upload-pack\n0000", {
        status: 200,
        headers: { "content-type": "application/x-git-upload-pack-advertisement" },
      })
    );

    const res = await app.request(
      "https://gitflare.example/octocat/hello-world.git/info/refs?service=git-upload-pack",
      {
        method: "GET",
        headers: {
          "Git-Protocol": "version=2",
          Cookie: "forge_session=top-secret-cookie",
        },
      },
      MOCK_ENV
    );

    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [upstreamUrl, init] = fetchSpy.mock.calls[0];
    expect(upstreamUrl).toBe("https://github.com/octocat/hello-world.git/info/refs?service=git-upload-pack");
    const sentHeaders = init?.headers as Headers;
    expect(sentHeaders.get("git-protocol")).toBe("version=2");
    expect(sentHeaders.get("cookie")).toBeNull();
    expect(sentHeaders.get("authorization")).toBeNull();
  });

  it("rejects mismatched owner prefix with 404", async () => {
    const res = await app.request(
      "https://gitflare.example/someone-else/hello-world.git/info/refs?service=git-upload-pack",
      { method: "GET" },
      MOCK_ENV
    );
    expect(res.status).toBe(404);
  });

  it("returns 503 when GITHUB_OWNER is not configured", async () => {
    const res = await app.request(
      "https://gitflare.example/hello-world.git/info/refs?service=git-upload-pack",
      { method: "GET" },
      { ...MOCK_ENV, GITHUB_OWNER: "" }
    );
    expect(res.status).toBe(503);
  });
});
