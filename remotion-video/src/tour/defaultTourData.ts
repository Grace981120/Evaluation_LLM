import { buildDashboardSlice } from "./dashboardUtils";
import { buildEvalPageSlice } from "./evalPageUtils";
import type {
  DashboardSummary,
  EvalSummaryPayload,
  TourData,
} from "./types";

/** 离线 / API 失败时的看板与评测示意数据 */
const FALLBACK_SUMMARY: DashboardSummary = {
  course_count: 8,
  lesson_count: 14,
  standard_item_count: 42,
  dimension_coverage: [
    {
      dimension_id: 1,
      group_id: 1,
      group_name: "AI教评",
      group_sort_order: 0,
      code: "B33",
      name: "跨学科联系",
      lessons_with_standard: 3,
      standard_item_count: 9,
    },
    {
      dimension_id: 2,
      group_id: 1,
      group_name: "AI教评",
      group_sort_order: 0,
      code: "B32",
      name: "学科历史",
      lessons_with_standard: 2,
      standard_item_count: 5,
    },
    {
      dimension_id: 3,
      group_id: 1,
      group_name: "AI教评",
      group_sort_order: 0,
      code: "F51",
      name: "AI 摘要",
      lessons_with_standard: 4,
      standard_item_count: 12,
    },
    {
      dimension_id: 4,
      group_id: 2,
      group_name: "师范生",
      group_sort_order: 1,
      code: "C41",
      name: "课后任务",
      lessons_with_standard: 1,
      standard_item_count: 3,
    },
  ],
};

const FALLBACK_EVAL_SUMMARY: EvalSummaryPayload = {
  filters: { builtin_prompt_only: true, match_active_version: true },
  by_product: [
    {
      group_name: "AI教评",
      modes: {
        teaching: { n: 6, avg_f1: 0.52, avg_exact_rate: null, avg_score: null },
        gold_match: { n: 4, avg_f1: null, avg_exact_rate: 0.81, avg_score: null },
        score_llm: { n: 3, avg_f1: null, avg_exact_rate: null, avg_score: 4.2 },
      },
    },
  ],
  by_dimension: [
    {
      dimension_id: 1,
      code: "B33",
      name: "跨学科联系",
      group_name: "AI教评",
      modes: {
        teaching: { n: 2, avg_f1: 0.5, avg_exact_rate: null, avg_score: null },
        gold_match: { n: 0, avg_f1: null, avg_exact_rate: null, avg_score: null },
        score_llm: { n: 0, avg_f1: null, avg_exact_rate: null, avg_score: null },
      },
    },
  ],
};

/**
 * 无后端时的默认 TourData（source=fallback）。
 */
export function getDefaultTourData(): TourData {
  const dashboard = buildDashboardSlice(FALLBACK_SUMMARY, FALLBACK_EVAL_SUMMARY, "AI教评");
  const evalPage = buildEvalPageSlice(
    [
      { id: 1, label: "第5节", course_id: 1, course_name: "融合新闻学", has_asr: true },
      { id: 2, label: "第3节", course_id: 1, course_name: "融合新闻学", has_asr: true },
    ],
    [
      { id: 1, code: "B33", name: "跨学科联系", group_id: 1, group_name: "AI教评" },
      { id: 2, code: "F51", name: "AI 摘要", group_id: 1, group_name: "AI教评" },
    ],
    [
      {
        id: 12,
        name: "批量评测",
        model_name: "qwen-plus",
        status: "completed",
        eval_mode: "teaching",
        aggregated_metrics: { f1: 0.5 },
        created_at: "",
      },
    ],
    "## Role\n作为资深教学督导…",
  );
  return { source: "fallback", dashboard, evalPage };
}
