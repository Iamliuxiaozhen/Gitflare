import { describe, expect, it } from "vitest";
import { buildSplitRows, parseUnifiedPatch } from "../diff-parser";

describe("diff-parser", () => {
  const samplePatch = [
    "@@ -10,5 +10,6 @@ function demo() {",
    " const a = 1;",
    "-const b = 2;",
    "+const b = 20;",
    "+const c = 30;",
    " return a + b;",
  ].join("\n");

  it("parses unified patch hunks and tracks old/new line numbers", () => {
    const hunks = parseUnifiedPatch(samplePatch);
    expect(hunks).toHaveLength(1);
    expect(hunks[0].lines).toEqual([
      { type: "ctx", oldLn: 10, newLn: 10, content: "const a = 1;" },
      { type: "del", oldLn: 11, newLn: null, content: "const b = 2;" },
      { type: "add", oldLn: null, newLn: 11, content: "const b = 20;" },
      { type: "add", oldLn: null, newLn: 12, content: "const c = 30;" },
      { type: "ctx", oldLn: 12, newLn: 13, content: "return a + b;" },
    ]);
  });

  it("pairs deletions and additions for side-by-side Split view", () => {
    const hunks = parseUnifiedPatch(samplePatch);
    const split = buildSplitRows(hunks[0].lines);
    expect(split).toHaveLength(4);
    expect(split[0].left?.oldLn).toBe(10);
    expect(split[0].right?.newLn).toBe(10);
    expect(split[1].left?.content).toBe("const b = 2;");
    expect(split[1].right?.content).toBe("const b = 20;");
    expect(split[2].left).toBeNull();
    expect(split[2].right?.content).toBe("const c = 30;");
    expect(split[3].left?.oldLn).toBe(12);
    expect(split[3].right?.newLn).toBe(13);
  });
});
