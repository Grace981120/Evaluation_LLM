import { buildDashboardSlice } from "./dashboardUtils";
import { buildEvalPageSlice } from "./evalPageUtils";
import { getDefaultTourData } from "./defaultTourData";
import type {
  DashboardSummary,
  EvalDimension,
  EvalLesson,
  EvalRunRow,
  EvalSummaryPayload,
  TourData,
} from "./types";

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${b}${p}`;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(`GET ${url} -> ${r.status} ${t.slice(0, 200)}`);
  }
  return r.json() as Promise<T>;
}

/**
 * 从运行中的后端拉取看板 + 评测页所需数据（数据库经 API 暴露）。
 * 失败时抛出，由调用方回退 {@link getDefaultTourData}。
 *
 * @param baseUrl - 例如 http://127.0.0.1:8000（勿尾斜杠）
 * @param signal - 可选取消
 */
export async function fetchTourData(baseUrl: string, signal?: AbortSignal): Promise<TourData> {
  const s = signal ?? new AbortController().signal;

  const [summary, lessons, dimensions, runs, scoringRes, evalSummaryRaw] = await Promise.all([
    getJson<DashboardSummary>(joinUrl(baseUrl, "/api/dashboard/summary"), s),
    getJson<EvalLesson[]>(joinUrl(baseUrl, "/api/courses/lessons/all"), s),
    getJson<EvalDimension[]>(joinUrl(baseUrl, "/api/dimensions"), s),
    getJson<EvalRunRow[]>(joinUrl(baseUrl, "/api/eval/runs"), s),
    getJson<{ text: string }>(joinUrl(baseUrl, "/api/eval/default-scoring-prompt"), s).catch(
      () => ({ text: "" }),
    ),
    getJson<EvalSummaryPayload>(
      joinUrl(
        baseUrl,
        "/api/dashboard/eval-summary?builtin_prompt_only=true&match_active_version=true",
      ),
      s,
    ).catch(() => null),
  ]);
  const evalSummary = evalSummaryRaw;

  const dashboard = buildDashboardSlice(summary, evalSummary, null);
  const evalPage = buildEvalPageSlice(lessons, dimensions, runs, scoringRes.text ?? "");

  return { source: "api", dashboard, evalPage };
}

/**
 * 供 calculateMetadata 使用：优先 REMOTION_API_BASE，其次默认本机 8000。
 */
export async function loadTourDataWithFallback(signal: AbortSignal): Promise<TourData> {
  const base =
    typeof process !== "undefined" && process.env.REMOTION_API_BASE
      ? process.env.REMOTION_API_BASE.trim()
      : "http://127.0.0.1:8000";
  try {
    return await fetchTourData(base, signal);
  } catch (e) {
    console.warn("[ProductTour] 无法从 API 拉取数据，使用内置 fallback。请启动 backend 并设置 REMOTION_API_BASE。", e);
    return getDefaultTourData();
  }
}
