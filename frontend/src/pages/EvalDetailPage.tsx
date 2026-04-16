import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  apiGet,
  apiPatch,
  apiPost,
  mergeKeypointToGold,
  promoteKeypoint,
  refreshPredictionMatches,
} from "../api";
import { PageHeader, SectionTitle } from "../components/PageShell";

type JobItem = {
  id: number;
  lesson_id: number;
  dimension_id: number;
  status: string;
  last_error: string | null;
};
type RunDetail = {
  id: number;
  name: string;
  model_name: string;
  status: string;
  metrics_mode: string;
  eval_mode?: string;
  aggregated_metrics: Record<string, unknown> | null;
  job_items: JobItem[];
  config?: Record<string, unknown> | null;
};
type Pred = {
  id: number;
  lesson_id: number;
  dimension_id: number;
  parsed_json: {
    keypoints?: unknown[];
    score_result?: Record<string, unknown>;
    gold_match?: {
      exact_match?: boolean;
      candidate_text?: string;
      reference_text?: string;
      input_source?: string;
    };
  } | null;
  matches: {
    id: number;
    gold_id: number | null;
    pred_key_index: number | null;
    auto_match_level: string;
    auto_reason: string;
    final_match_level: string;
    final_notes: string;
    review_status: string;
  }[];
};
type Std = {
  id: number;
  title: string;
  evidence_text: string;
};

const levels = ["full", "partial", "wrong", "miss"];

/**
 * 单次 Run 详情：进度看板、匹配终裁、将 keypoint 写入标准答案并重算（教评流程）。
 */
export function EvalDetailPage() {
  const { runId } = useParams();
  const id = Number(runId);
  const [run, setRun] = useState<RunDetail | null>(null);
  const [preds, setPreds] = useState<Pred[]>([]);
  const [goldMap, setGoldMap] = useState<Record<string, Std[]>>({});
  const [promote, setPromote] = useState<{ predId: number; idx: number } | null>(null);
  const [promoteForm, setPromoteForm] = useState({
    title: "教评补充",
    evidence_text: "",
    replace_dimension: false,
    rerun_generation: false,
  });
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [mergeGoldId, setMergeGoldId] = useState<number | "">("");

  const load = () => {
    if (!id) return;
    void apiGet<RunDetail>(`/api/eval/runs/${id}`).then(setRun);
    void apiGet<Pred[]>(`/api/eval/runs/${id}/predictions`).then(async (ps) => {
      setPreds(ps);
      const gm: Record<string, Std[]> = {};
      for (const p of ps) {
        const key = `${p.lesson_id}-${p.dimension_id}`;
        if (!gm[key]) {
          gm[key] = await apiGet<Std[]>(
            `/api/courses/lessons/${p.lesson_id}/standards?dimension_id=${p.dimension_id}`,
          );
        }
      }
      setGoldMap(gm);
    });
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [id]);

  if (!run) return <div className="text-slate-500">加载…</div>;

  const byStatus = (st: string) => run.job_items.filter((j) => j.status === st);
  const failedItems = byStatus("failed");
  const failureSummary = aggregateFailures(failedItems);

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Run #${run.id} · ${run.name}`}
        actions={
          <>
            <Link to="/eval" className="btn-ghost rounded-full px-4 py-2 text-sm">
              ← 返回列表
            </Link>
            <a
              className="btn-ghost rounded-full px-4 py-2 text-sm"
              href={`/api/reports/runs/${run.id}.md`}
              target="_blank"
              rel="noreferrer"
            >
              下载 MD
            </a>
            <a
              className="btn-ghost rounded-full px-4 py-2 text-sm"
              href={`/api/reports/runs/${run.id}.pdf`}
              target="_blank"
              rel="noreferrer"
            >
              下载 PDF
            </a>
            <button
              type="button"
              className="btn-primary rounded-full px-4 py-2 text-sm"
              onClick={() => apiPost(`/api/eval/runs/${run.id}/retry-failed`, {}).then(load)}
            >
              重试失败项
            </button>
          </>
        }
      />

      {failedItems.length > 0 && (
        <div
          className="glass-panel border border-amber-200/90 bg-amber-50/95 p-4 text-sm text-amber-950 shadow-sm"
          role="alert"
        >
          <div className="font-semibold">
            本 Run 有 {failedItems.length} 条任务失败，状态为 completed_with_errors（其余任务可能已成功）
          </div>
          <p className="mt-1 text-xs text-amber-900/90">
            常见原因：未配置环境变量 <code className="rounded bg-white/60 px-1">DASHSCOPE_API_KEY</code>
            、课节缺少 ASR、未填「自定义课堂文本」、指标未激活提示词、课节维度下无标准答案、大模型接口报错等。
          </p>
          <ul className="mt-3 space-y-2 text-xs">
            {failureSummary.length === 0 ? (
              <li className="rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-amber-950">
                未记录到具体错误文案（可能为旧版本后端写入）。请查看下方看板「失败」列；仍无说明时请在后端日志中搜索该 Run，或点击「重试失败项」用当前后端再跑一遍。
              </li>
            ) : (
              failureSummary.map((s) => (
                <li
                  key={s.message}
                  className="rounded-lg border border-amber-100/80 bg-white/70 px-3 py-2 text-amber-950"
                >
                  <span className="font-semibold tabular-nums text-amber-800">×{s.count} </span>
                  <span className="whitespace-pre-wrap break-words">{s.message}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-4">
        {run.eval_mode === "score_llm" ? (
          <>
            <MiniKpi label="平均分 total_score" v={run.aggregated_metrics?.avg_total_score} />
            <MiniKpi label="评分条数" v={run.aggregated_metrics?.score_count} />
            <div className="glass-panel p-4 text-xs text-slate-500 md:col-span-2">
              评分模式展示裁判返回的 total_score 与 dimensions；CSV 行可带 contestant_output
            </div>
          </>
        ) : run.eval_mode === "gold_match" ? (
          <>
            <MiniKpi label="全文一致率" v={run.aggregated_metrics?.exact_match_rate} />
            <MiniKpi label="一致条数" v={run.aggregated_metrics?.exact_match_count} />
            <MiniKpi label="总条数" v={run.aggregated_metrics?.total} />
            <div className="glass-panel p-4 text-xs text-slate-500">
              候选文本与参考答案规范化后完全相等记为一致；可「刷新配对」以应用最新库内 standard
            </div>
          </>
        ) : (
          <>
            <MiniKpi label="Precision" v={run.aggregated_metrics?.precision} />
            <MiniKpi label="Recall" v={run.aggregated_metrics?.recall} />
            <MiniKpi label="F1" v={run.aggregated_metrics?.f1} />
            <div className="glass-panel p-4 text-xs text-slate-500">
              指标随人工终裁与「写入标准」后的重跑动态更新
            </div>
          </>
        )}
      </div>

      <section>
        <SectionTitle title="批量进度看板" className="mb-3" />
        <div className="grid gap-3 md:grid-cols-4">
          <Kanban title="排队" items={byStatus("queued")} />
          <Kanban title="进行中" items={byStatus("running")} />
          <Kanban title="完成" items={byStatus("completed")} />
          <Kanban title="失败" items={byStatus("failed")} err />
        </div>
      </section>

      <section className="space-y-6">
        <SectionTitle
          title={
            run.eval_mode === "score_llm"
              ? "评分结果"
              : run.eval_mode === "gold_match"
                ? "标准答案全文匹配"
                : "匹配明细与人工终裁"
          }
        />
        {preds.map((p) => {
          const gk = `${p.lesson_id}-${p.dimension_id}`;
          const golds = goldMap[gk] || [];
          const kps = p.parsed_json?.keypoints ?? [];
          const scoreRes = p.parsed_json?.score_result;
          const gm = p.parsed_json?.gold_match;

          if (run.eval_mode === "score_llm") {
            return (
              <div key={p.id} className="glass-panel p-6">
                <div className="mb-4 text-sm text-slate-600">
                  Prediction #{p.id} · lesson {p.lesson_id} · dim {p.dimension_id}
                </div>
                <pre className="max-h-96 overflow-auto rounded-2xl border border-slate-200/80 bg-white/70 p-4 text-xs text-slate-800">
                  {JSON.stringify(scoreRes ?? {}, null, 2)}
                </pre>
              </div>
            );
          }

          if (run.eval_mode === "gold_match") {
            return (
              <div key={p.id} className="glass-panel p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                  <span>
                    Prediction #{p.id} · lesson {p.lesson_id} · dim {p.dimension_id}
                    {gm?.input_source != null && (
                      <span className="ml-2 text-xs text-slate-400">· {gm.input_source}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="btn-ghost rounded-full px-3 py-1 text-xs"
                    onClick={() =>
                      void refreshPredictionMatches(p.id)
                        .then(() => load())
                        .catch((e) => alert(String(e)))
                    }
                  >
                    刷新配对（用最新标准答案）
                  </button>
                </div>
                <div className="mb-3">
                  <span
                    className={`pill ${gm?.exact_match ? "border-emerald-200 text-emerald-800" : "border-rose-200 text-rose-800"}`}
                  >
                    {gm?.exact_match ? "全文一致" : "全文不一致"}
                  </span>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-xs uppercase tracking-wider text-slate-400">候选文本</h3>
                    <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-200/80 bg-white/70 p-3 text-xs text-slate-800">
                      {gm?.candidate_text ?? "—"}
                    </pre>
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs uppercase tracking-wider text-slate-400">参考答案</h3>
                    <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-xs text-slate-800">
                      {gm?.reference_text ?? "—"}
                    </pre>
                  </div>
                </div>
                <table className="mt-4 w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">auto</th>
                      <th>final</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(p.matches ?? []).map((m) => (
                      <tr key={m.id} className="border-b border-slate-100">
                        <td className="py-2">
                          <span className="pill">{m.auto_match_level}</span>
                        </td>
                        <td>
                          <select
                            className="rounded-xl border border-slate-200/80 bg-white/90 px-2 py-1 text-slate-800"
                            value={m.final_match_level}
                            onChange={(e) => {
                              void apiPatch(`/api/eval/matches/${m.id}`, {
                                final_match_level: e.target.value,
                                final_notes: m.final_notes,
                                confirm: false,
                              }).then(load);
                            }}
                          >
                            {levels.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-ghost text-xs"
                            onClick={() =>
                              void apiPatch(`/api/eval/matches/${m.id}`, {
                                final_match_level: m.final_match_level,
                                final_notes: m.final_notes,
                                confirm: true,
                              }).then(load)
                            }
                          >
                            确认
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-slate-400">{(p.matches ?? [])[0]?.auto_reason}</p>
              </div>
            );
          }

          return (
            <div key={p.id} className="glass-panel p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>
                  Prediction #{p.id} · lesson {p.lesson_id} · dim {p.dimension_id}
                </span>
                <button
                  type="button"
                  className="btn-ghost rounded-full px-3 py-1 text-xs"
                  onClick={() =>
                    void refreshPredictionMatches(p.id)
                      .then(() => load())
                      .catch((e) => alert(String(e)))
                  }
                >
                  刷新配对（用最新标准答案）
                </button>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-xs uppercase tracking-wider text-slate-400">标准答案</h3>
                  <div className="max-h-64 space-y-2 overflow-auto text-sm">
                    {golds.map((g) => (
                      <div key={g.id} className="rounded-2xl bg-slate-50/90 p-2">
                        <div className="text-xs text-slate-400">id {g.id}</div>
                        <div className="text-indigo-700">{g.title}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {g.evidence_text.length > 200
                            ? `${g.evidence_text.slice(0, 200)}…`
                            : g.evidence_text}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h3 className="mb-2 text-xs uppercase tracking-wider text-slate-400">模型 keypoints</h3>
                  <div className="max-h-96 space-y-3 overflow-auto">
                    {kps.map((kp, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-emerald-200/60 bg-emerald-50/50 p-3"
                      >
                        <pre className="mb-2 max-h-40 overflow-auto text-xs text-emerald-900">
                          {JSON.stringify(kp, null, 2)}
                        </pre>
                        <button
                          type="button"
                          className="btn-ghost text-xs"
                          onClick={() => {
                            setPromote({ predId: p.id, idx });
                            const o = typeof kp === "object" && kp !== null ? (kp as Record<string, unknown>) : {};
                            const t0 = String(
                              o.title ?? o.summary ?? o.text ?? o.content ?? "",
                            ).trim();
                            const e = String(o.evidence_text ?? o.evidence ?? "");
                            setPromoteForm({
                              title: t0 || "教评补充",
                              evidence_text: e,
                              replace_dimension: false,
                              rerun_generation: false,
                            });
                            setMergeGoldId("");
                          }}
                        >
                          加入标准答案
                        </button>
                        <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-emerald-100 pt-2">
                          <select
                            className="input-app max-w-[200px] text-xs"
                            value={mergeGoldId}
                            onChange={(e) =>
                              setMergeGoldId(e.target.value ? Number(e.target.value) : "")
                            }
                          >
                            <option value="">并入已有 gold…</option>
                            {golds.map((g) => (
                              <option key={g.id} value={g.id}>
                                #{g.id} {g.title?.slice(0, 24) || "（无 title）"}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="btn-ghost text-xs"
                            disabled={mergeGoldId === ""}
                            onClick={() =>
                              void mergeKeypointToGold(p.id, {
                                pred_key_index: idx,
                                target_gold_id: mergeGoldId === "" ? undefined : Number(mergeGoldId),
                              })
                                .then(() => load())
                                .catch((err) => alert(String(err)))
                            }
                          >
                            追加到选中 gold
                          </button>
                          <button
                            type="button"
                            className="btn-ghost text-xs"
                            onClick={() =>
                              void mergeKeypointToGold(p.id, {
                                pred_key_index: idx,
                                target_gold_id: null,
                                new_title: "教评补充",
                              })
                                .then(() => load())
                                .catch((err) => alert(String(err)))
                            }
                          >
                            新建 gold 并入
                          </button>
                        </div>
                        {promote?.predId === p.id && promote.idx === idx && (
                          <div className="mt-3 space-y-2 border-t border-emerald-200/60 pt-3">
                            <input
                              className="input-app text-xs"
                              placeholder="title"
                              value={promoteForm.title}
                              onChange={(e) => setPromoteForm({ ...promoteForm, title: e.target.value })}
                            />
                            <textarea
                              className="input-app h-16 resize-y text-xs"
                              placeholder="evidence_text"
                              value={promoteForm.evidence_text}
                              onChange={(e) =>
                                setPromoteForm({ ...promoteForm, evidence_text: e.target.value })
                              }
                            />
                            <label className="flex items-center gap-2 text-xs text-slate-600">
                              <input
                                type="checkbox"
                                checked={promoteForm.replace_dimension}
                                onChange={(e) =>
                                  setPromoteForm({
                                    ...promoteForm,
                                    replace_dimension: e.target.checked,
                                  })
                                }
                              />
                              替换该课节本维度下原有标准（同实验室「替换该维度」）
                            </label>
                            <label className="flex items-center gap-2 text-xs text-slate-600">
                              <input
                                type="checkbox"
                                checked={promoteForm.rerun_generation}
                                onChange={(e) =>
                                  setPromoteForm({
                                    ...promoteForm,
                                    rerun_generation: e.target.checked,
                                  })
                                }
                              />
                              重跑生成模型（否则仅刷新配对）
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={promoteBusy}
                                className="btn-primary text-xs"
                                onClick={() => {
                                  setPromoteBusy(true);
                                  void promoteKeypoint(p.id, {
                                    pred_key_index: idx,
                                    title: promoteForm.title,
                                    evidence_text: promoteForm.evidence_text,
                                    time_refs: [],
                                    replace_dimension: promoteForm.replace_dimension,
                                    rerun_generation: promoteForm.rerun_generation,
                                  })
                                    .then(() => {
                                      setPromote(null);
                                      load();
                                    })
                                    .catch((err) => alert(String(err)))
                                    .finally(() => setPromoteBusy(false));
                                }}
                              >
                                {promoteForm.rerun_generation ? "提交并重算" : "提交并刷新配对"}
                              </button>
                              <button
                                type="button"
                                className="btn-ghost text-xs"
                                onClick={() => setPromote(null)}
                              >
                                取消
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <table className="mt-4 w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2">gold</th>
                    <th>pred#</th>
                    <th>auto</th>
                    <th>final</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {(p.matches ?? []).map((m) => (
                    <tr key={m.id} className="border-b border-slate-100">
                      <td className="py-2">{m.gold_id ?? "—"}</td>
                      <td>{m.pred_key_index ?? "—"}</td>
                      <td>
                        <span className="pill">{m.auto_match_level}</span>
                      </td>
                      <td>
                        <select
                          className="rounded-xl border border-slate-200/80 bg-white/90 px-2 py-1 text-slate-800"
                          value={m.final_match_level}
                          onChange={(e) => {
                            void apiPatch(`/api/eval/matches/${m.id}`, {
                              final_match_level: e.target.value,
                              final_notes: m.final_notes,
                              confirm: false,
                            }).then(load);
                          }}
                        >
                          {levels.map((l) => (
                            <option key={l} value={l}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-ghost text-xs"
                          onClick={() =>
                            void apiPatch(`/api/eval/matches/${m.id}`, {
                              final_match_level: m.final_match_level,
                              final_notes: m.final_notes,
                              confirm: true,
                            }).then(load)
                          }
                        >
                          确认
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-slate-400">{(p.matches ?? [])[0]?.auto_reason}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
}

/**
 * 将失败子任务的 last_error 按相同文案合并计数，用于页顶汇总。
 */
function aggregateFailures(items: JobItem[]): { message: string; count: number }[] {
  const map = new Map<string, number>();
  for (const j of items) {
    const msg = (j.last_error || "").trim();
    if (!msg) continue;
    map.set(msg, (map.get(msg) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([message, count]) => ({ message, count }))
    .sort((a, b) => b.count - a.count);
}

function MiniKpi({ label, v }: { label: string; v: unknown }) {
  return (
    <div className="glass-panel p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-semibold tabular-nums text-slate-800">
        {typeof v === "number" ? v : "—"}
      </div>
    </div>
  );
}

function Kanban({
  title,
  items,
  err,
}: {
  title: string;
  items: JobItem[];
  err?: boolean;
}) {
  return (
    <div className="glass-panel min-h-[140px] p-3">
      <div className="mb-2 text-xs font-medium text-slate-500">{title}</div>
      <ul className="space-y-1 text-xs">
        {items.map((i) => (
          <li
            key={i.id}
            className={`rounded-xl px-2 py-1 ${err ? "bg-red-50 text-red-700" : "bg-slate-50 text-slate-600"}`}
          >
            L{i.lesson_id}·D{i.dimension_id}
            {(i.last_error?.trim() || err) && (
              <div
                className={`mt-0.5 whitespace-pre-wrap break-words ${err ? "text-[11px] font-medium text-red-800" : "text-[10px] opacity-80"}`}
              >
                {i.last_error?.trim()
                  ? i.last_error
                  : err
                    ? "（无详细错误信息，请重试或查看后端日志）"
                    : ""}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
