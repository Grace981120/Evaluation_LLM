/**
 * 与前端 Dashboard / Eval API 对齐的类型（供 ProductTour 使用）。
 */

export type DimensionCoverage = {
  dimension_id: number;
  group_id: number;
  group_name: string;
  group_sort_order: number;
  code: string;
  name: string;
  lessons_with_standard: number;
  standard_item_count: number;
};

export type DashboardSummary = {
  course_count: number;
  lesson_count: number;
  standard_item_count: number;
  dimension_coverage: DimensionCoverage[];
};

export type EvalModeBlock = {
  n: number;
  avg_f1: number | null;
  avg_exact_rate: number | null;
  avg_score: number | null;
};

export type EvalSummaryPayload = {
  filters: { builtin_prompt_only: boolean; match_active_version: boolean };
  by_product: { group_name: string; modes: Record<string, EvalModeBlock> }[];
  by_dimension: {
    dimension_id: number;
    code: string;
    name: string;
    group_name: string;
    modes: Record<string, EvalModeBlock>;
  }[];
};

export type EvalRunRow = {
  id: number;
  name: string;
  model_name: string;
  status: string;
  eval_mode?: string;
  metrics_mode?: string;
  aggregated_metrics: Record<string, unknown> | null;
  created_at: string;
  failure_hint?: string | null;
};

export type EvalLesson = {
  id: number;
  label: string;
  course_id: number;
  course_name?: string;
  has_asr: boolean;
};

export type EvalDimension = {
  id: number;
  code: string;
  name: string;
  group_id: number;
  group_name: string;
};

export type ChartDatum = {
  name: string;
  items: number;
  lessons: number;
};

/**
 * 看板分镜用：已由 fetch 侧算好 activeGroup、图表与表行。
 */
export type DashboardTourSlice = {
  summary: DashboardSummary;
  evalSummary: EvalSummaryPayload | null;
  activeGroup: string;
  primaryTabs: string[];
  filteredCoverage: DimensionCoverage[];
  chartData: ChartDatum[];
  peakLessons: number;
  totalLessonsCovered: number;
  evalProductRow: EvalSummaryPayload["by_product"][number] | undefined;
  evalDimsForGroup: EvalSummaryPayload["by_dimension"];
  dimCount: number;
};

/**
 * 评测页分镜用。
 */
export type EvalPageTourSlice = {
  lessons: EvalLesson[];
  dimsByGroup: [string, EvalDimension[]][];
  runs: EvalRunRow[];
  /** 评分默认稿前几行（仅作示意，评测分镜教评模式可不展示大块） */
  scoringPromptSnippet: string;
  /** 示意：勾选课节 id */
  demoSelectedLessonIds: number[];
  /** 示意：勾选指标 id */
  demoSelectedDimIds: number[];
  runName: string;
};

export type TourData = {
  /** api：来自 REMOTION_API_BASE；fallback：离线默认 */
  source: "api" | "fallback";
  dashboard: DashboardTourSlice;
  evalPage: EvalPageTourSlice;
};
