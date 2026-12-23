export interface DiffLine {
  type: "ctx" | "add" | "del";
  oldLn: number | null;
  newLn: number | null;
  content: string;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  newStart: number;
  lines: DiffLine[];
}

export interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
}

const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

export function parseUnifiedPatch(patch: string | null | undefined): DiffHunk[] {
  if (!patch) return [];
  const rawLines = patch.split("\n");
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  let oldLn = 0;
  let newLn = 0;

  for (const raw of rawLines) {
    const match = HUNK_RE.exec(raw);
    if (match) {
      oldLn = Number(match[1]);
      newLn = Number(match[2]);
      current = { header: raw, oldStart: oldLn, newStart: newLn, lines: [] };
      hunks.push(current);
      continue;
    }
    if (!current) continue;
    if (raw.startsWith("\\ No newline at end of file")) continue;

    if (raw.startsWith("+")) {
      current.lines.push({ type: "add", oldLn: null, newLn: newLn++, content: raw.slice(1) });
    } else if (raw.startsWith("-")) {
      current.lines.push({ type: "del", oldLn: oldLn++, newLn: null, content: raw.slice(1) });
    } else if (raw.startsWith(" ")) {
      current.lines.push({ type: "ctx", oldLn: oldLn++, newLn: newLn++, content: raw.slice(1) });
    } else if (raw.length > 0) {
      current.lines.push({ type: "ctx", oldLn: oldLn++, newLn: newLn++, content: raw });
    }
  }

  return hunks;
}

export function buildSplitRows(lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].type === "ctx") {
      rows.push({ left: lines[i], right: lines[i] });
      i++;
      continue;
    }
    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (i < lines.length && lines[i].type === "del") {
      dels.push(lines[i]);
      i++;
    }
    while (i < lines.length && lines[i].type === "add") {
      adds.push(lines[i]);
      i++;
    }
    const maxLen = Math.max(dels.length, adds.length);
    for (let k = 0; k < maxLen; k++) {
      rows.push({ left: dels[k] ?? null, right: adds[k] ?? null });
    }
  }
  return rows;
}
