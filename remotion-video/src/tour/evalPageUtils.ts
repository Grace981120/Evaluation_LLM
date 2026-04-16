import type { EvalDimension, EvalLesson, EvalPageTourSlice } from "./types";

/**
 * 与 EvalPage dimsByGroup useMemo 一致：按 group_name 分组、排序。
 */
export function groupDimensionsForEval(dims: EvalDimension[]): [string, EvalDimension[]][] {
  const m = new Map<string, EvalDimension[]>();
  for (const d of dims) {
    const k = d.group_name || "未分组";
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(d);
  }
  return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
}

/**
 * 选若干 id 用于画面示意（勾选框）。
 */
export function pickDemoSelection<T extends { id: number }>(items: T[], maxPick: number): number[] {
  return items.slice(0, maxPick).map((x) => x.id);
}

export function buildEvalPageSlice(
  lessons: EvalLesson[],
  dims: EvalDimension[],
  runs: import("./types").EvalRunRow[],
  scoringSnippet: string,
): EvalPageTourSlice {
  const dimsByGroup = groupDimensionsForEval(dims);
  const flatDims = dimsByGroup.flatMap(([, list]) => list);
  return {
    lessons,
    dimsByGroup,
    runs: runs.slice(0, 12),
    scoringPromptSnippet: scoringSnippet.slice(0, 280),
    demoSelectedLessonIds: pickDemoSelection(lessons, 2),
    demoSelectedDimIds: pickDemoSelection(flatDims, 3),
    runName: "批量评测",
  };
}
