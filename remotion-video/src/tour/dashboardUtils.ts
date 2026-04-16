import type {
  ChartDatum,
  DashboardSummary,
  DashboardTourSlice,
  DimensionCoverage,
  EvalSummaryPayload,
} from "./types";

/**
 * 从维度覆盖列表中提取一级分组名称，按后端的 group_sort_order 排序（与 Dashboard.tsx 一致）。
 */
export function primaryGroupTabOrder(coverage: DimensionCoverage[]): string[] {
  const orderMin = new Map<string, number>();
  for (const d of coverage) {
    const prev = orderMin.get(d.group_name);
    if (prev === undefined || d.group_sort_order < prev) {
      orderMin.set(d.group_name, d.group_sort_order);
    }
  }
  return [...orderMin.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "zh-Hans-CN"))
    .map(([name]) => name);
}

/**
 * 将某评测模式下的样本量与均值格式化为表格单元格文案（与 Dashboard.tsx 一致）。
 */
export function formatModeCell(
  block: import("./types").EvalModeBlock | undefined,
  kind: "f1" | "exact" | "score",
): string {
  if (!block || block.n === 0) return "—";
  if (kind === "f1" && block.avg_f1 != null) return `n=${block.n} · ${block.avg_f1}`;
  if (kind === "exact" && block.avg_exact_rate != null) return `n=${block.n} · ${block.avg_exact_rate}`;
  if (kind === "score" && block.avg_score != null) return `n=${block.n} · ${block.avg_score}`;
  return "—";
}

/**
 * 由原始 summary + evalSummary 构建看板分镜数据。
 */
export function buildDashboardSlice(
  summary: DashboardSummary,
  evalSummary: EvalSummaryPayload | null,
  preferredGroup: string | null,
): DashboardTourSlice {
  const primaryTabs = primaryGroupTabOrder(summary.dimension_coverage);
  const activeGroup =
    preferredGroup && primaryTabs.includes(preferredGroup)
      ? preferredGroup
      : primaryTabs[0] ?? "—";

  const filteredCoverage = summary.dimension_coverage.filter((d) => d.group_name === activeGroup);

  const chartData: ChartDatum[] = filteredCoverage.map((d) => ({
    name: d.code,
    items: d.standard_item_count,
    lessons: d.lessons_with_standard,
  }));

  const dimCount = filteredCoverage.length;
  const totalLessonsCovered = filteredCoverage.reduce((a, d) => a + d.lessons_with_standard, 0);
  const peakLessons = chartData.length ? Math.max(0, ...chartData.map((c) => c.lessons)) : 0;

  const evalProductRow = evalSummary?.by_product.find((r) => r.group_name === activeGroup);
  const evalDimsForGroup =
    evalSummary?.by_dimension.filter((d) => d.group_name === activeGroup) ?? [];

  return {
    summary,
    evalSummary,
    activeGroup,
    primaryTabs,
    filteredCoverage,
    chartData,
    peakLessons,
    totalLessonsCovered,
    evalProductRow,
    evalDimsForGroup,
    dimCount,
  };
}
