import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, apiPost, importEvalCsv } from "../api";
import { PageHeader, SectionTitle } from "../components/PageShell";

type Run = {
  id: number;
  name: string;
  model_name: string;
  status: string;
  eval_mode?: string;
  metrics_mode?: string;
  aggregated_metrics: Record<string, unknown> | null;
  created_at: string;
  /** 列表接口附带：首个失败子任务的 last_error，便于不入详情也能看到原因摘要 */
  failure_hint?: string | null;
};
type Lesson = {
  id: number;
  label: string;
  course_id: number;
  course_name?: string;
  has_asr: boolean;
};
type Dim = { id: number; code: string; name: string; group_id: number; group_name: string };

const EVAL_MODES = [
  { value: "teaching", label: "AI教评评测" },
  { value: "gold_match", label: "精准匹配标准答案" },
  { value: "score_llm", label: "大模型评分" },
] as const;

/**
 * 创建评测 Run：三种模式；方法二为课节 ASR / 课节 Standard；CSV 批量导入。
 */
export function EvalPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [dims, setDims] = useState<Dim[]>([]);
  const [selL, setSelL] = useState<number[]>([]);
  const [selD, setSelD] = useState<number[]>([]);
  const [name, setName] = useState("批量评测");
  const [evalMode, setEvalMode] = useState<string>("teaching");
  const [promptUser, setPromptUser] = useState("");
  const [goldContestantSource, setGoldContestantSource] = useState<"asr" | "standard">("asr");
  const [scoreContestantSource, setScoreContestantSource] = useState<"asr" | "standard">("asr");
  const [contestantPromptOverride, setContestantPromptOverride] = useState("");
  const [scoringPrompt, setScoringPrompt] = useState("");
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvLog, setCsvLog] = useState<string | null>(null);
  const [csvEvalMode, setCsvEvalMode] = useState<string>("score_llm");
  const csvFileRef = useRef<HTMLInputElement>(null);
  const scoringDefaultLoadedRef = useRef(false);

  const load = () => apiGet<Run[]>("/api/eval/runs").then(setRuns);

  const dimsByGroup = useMemo(() => {
    const m = new Map<string, Dim[]>();
    for (const d of dims) {
      const k = d.group_name || "未分组";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
  }, [dims]);

  useEffect(() => {
    load();
    apiGet<Lesson[]>("/api/courses/lessons/all").then(setLessons);
    apiGet<Dim[]>("/api/dimensions").then(setDims);
  }, []);

  useEffect(() => {
    if (scoringDefaultLoadedRef.current) return;
    scoringDefaultLoadedRef.current = true;
    void apiGet<{ text: string }>("/api/eval/default-scoring-prompt").then((r) => {
      const t = r.text || "";
      setScoringPrompt((prev) => (prev.trim() === "" ? t : prev));
    });
  }, []);

  const startRun = () => {
    const contestantSource =
      evalMode === "gold_match" ? goldContestantSource : scoreContestantSource;
    const scoringPromptTrim = scoringPrompt.trim();

    void apiPost("/api/eval/runs", {
      name,
      lesson_ids: selL,
      dimension_ids: selD,
      metrics_mode: "final_or_auto",
      eval_mode: evalMode,
      prompt_user: promptUser.trim() || null,
      scoring_prompt_text: evalMode === "score_llm" ? scoringPromptTrim || null : null,
      contestant_source: contestantSource,
      gold_match_input_source: evalMode === "gold_match" ? "lesson_asr" : "lesson_asr",
      contestant_prompt_body: contestantPromptOverride.trim() || null,
    }).then(() => load());
  };

  return (
    <div className="space-y-8">
      <PageHeader title="大模型评测" />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-panel space-y-4 p-6">
          <SectionTitle title="新建评测 Run" />
          <input
            className="input-app"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="名称"
          />

          <div>
            <div className="mb-2 text-sm font-medium text-slate-700">评测模式</div>
            <div className="space-y-3">
              {EVAL_MODES.map((m) => (
                <label
                  key={m.value}
                  className={`flex cursor-pointer gap-3 rounded-2xl border p-3 transition-colors ${
                    evalMode === m.value
                      ? "border-indigo-300 bg-indigo-50/80"
                      : "border-slate-200/80 bg-white/60 hover:bg-white/90"
                  }`}
                >
                  <input
                    type="radio"
                    name="eval_mode"
                    value={m.value}
                    checked={evalMode === m.value}
                    onChange={() => setEvalMode(m.value)}
                    className="mt-1"
                  />
                  <span className="font-medium text-slate-800">{m.label}</span>
                </label>
              ))}
            </div>
          </div>

          {evalMode === "gold_match" && (
            <div>
              <div className="mb-1 text-xs font-medium text-slate-500">评测输入文本</div>
              <select
                className="input-app"
                value={goldContestantSource}
                onChange={(e) => setGoldContestantSource(e.target.value as "asr" | "standard")}
              >
                <option value="asr">课节 ASR</option>
                <option value="standard">课节 Standard</option>
              </select>
              <p className="mt-1 text-xs text-slate-500">
                与参考答案做规范化全文比对；表格行导入请用右侧 CSV。
              </p>
            </div>
          )}

          {evalMode === "score_llm" && (
            <>
              <div>
                <div className="mb-1 text-xs font-medium text-slate-500">选手输出来源</div>
                <select
                  className="input-app"
                  value={scoreContestantSource}
                  onChange={(e) => setScoreContestantSource(e.target.value as "asr" | "standard")}
                >
                  <option value="asr">课节 ASR</option>
                  <option value="standard">课节 Standard</option>
                </select>
              </div>
              <div>
                <div className="mb-1 text-xs font-medium text-slate-500">
                  评分 Prompt（默认全文可改；裁判模型默认 qwen-max）
                </div>
                <textarea
                  className="input-app min-h-[200px] resize-y font-mono text-xs"
                  value={scoringPrompt}
                  onChange={(e) => setScoringPrompt(e.target.value)}
                  placeholder="加载默认评分 prompt 中…"
                />
              </div>
            </>
          )}

          {(evalMode === "teaching" || evalMode === "gold_match" || evalMode === "score_llm") && (
            <div>
              <div className="mb-1 text-xs font-medium text-slate-500">
                选手提示词覆盖（可选）
              </div>
              <textarea
                className="input-app min-h-[100px] resize-y font-mono text-xs"
                value={contestantPromptOverride}
                onChange={(e) => setContestantPromptOverride(e.target.value)}
                placeholder="留空则使用各指标「提示词」页已激活版本；填写则本 Run 内所有选中指标共用该全文。评分模式且选手源为「课节 Standard」时不走选手生成，此项不生效。"
              />
            </div>
          )}

          <div>
            <div className="mb-1 text-xs font-medium text-slate-500">
              自定义课堂文本（prompt_user，覆盖课节 ASR；Standard 源时勿依赖此项代替 Standard）
            </div>
            <textarea
              className="input-app h-24 resize-y text-sm"
              value={promptUser}
              onChange={(e) => setPromptUser(e.target.value)}
              placeholder="可选：无 ASR 或需覆盖时使用"
            />
          </div>

          <div>
            <div className="mb-1 text-xs text-slate-500">
              课节（评分与 Standard 源可无 ASR；教评与 ASR 源需 ASR 或填写上方覆盖）
            </div>
            <div className="max-h-40 space-y-1 overflow-auto rounded-2xl border border-slate-200/80 bg-white/60 p-2">
              {lessons.map((l) => (
                <label key={l.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selL.includes(l.id)}
                    onChange={() =>
                      setSelL((p) => (p.includes(l.id) ? p.filter((x) => x !== l.id) : [...p, l.id]))
                    }
                  />
                  <span className="truncate">
                    {(l.course_name ? `${l.course_name} / ` : "") + l.label}
                  </span>{" "}
                  <span className="text-slate-400">#{l.id}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs text-slate-500">指标（对应提示词页已激活版本）</div>
            <div className="max-h-48 space-y-2 overflow-auto rounded-2xl border border-slate-200/80 bg-white/60 p-2">
              {dimsByGroup.map(([gname, list]) => (
                <div key={gname}>
                  <div className="px-1 pb-1 text-xs font-medium text-slate-500">{gname}</div>
                  <div className="space-y-1 pl-1">
                    {list.map((d) => (
                      <label key={d.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selD.includes(d.id)}
                          onChange={() =>
                            setSelD((p) =>
                              p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id],
                            )
                          }
                        />
                        <span className="font-mono text-indigo-600">{d.code}</span> {d.name}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <button type="button" className="btn-primary w-full" onClick={startRun}>
            启动后台批量评测
          </button>
        </div>

        <div className="space-y-6">
          <div className="glass-panel p-6">
            <SectionTitle title="CSV / Excel 另存为 CSV 导入" className="mb-4" />
            <div className="mb-3">
              <div className="mb-1 text-xs font-medium text-slate-500">导入时的评测模式</div>
              <select
                className="input-app"
                value={csvEvalMode}
                onChange={(e) => setCsvEvalMode(e.target.value)}
              >
                <option value="score_llm">评分模式</option>
                <option value="gold_match">标准答案匹配（表格行）</option>
              </select>
            </div>
            <a
              className="btn-ghost mb-3 inline-flex rounded-full px-4 py-2 text-sm"
              href="/api/eval/excel-template"
              download
            >
              下载 CSV 模版
            </a>
            <input ref={csvFileRef} type="file" accept=".csv,.txt" className="mb-3 block w-full text-sm" />
            <button
              type="button"
              className="btn-primary w-full"
              disabled={csvBusy}
              onClick={() => {
                const f = csvFileRef.current?.files?.[0];
                if (!f) {
                  setCsvLog("请选择文件");
                  return;
                }
                setCsvBusy(true);
                setCsvLog(null);
                const sp = scoringPrompt.trim();
                void importEvalCsv(f, {
                  name: `CSV导入-${Date.now()}`,
                  eval_mode: csvEvalMode,
                  metrics_mode: "final_or_auto",
                  contestant_source: "excel_row",
                  scoring_prompt_text: sp || null,
                  model_name: "",
                  gold_match_input_source: "excel_row",
                })
                  .then((r) => setCsvLog(`已创建 Run #${r.id}，任务数 ${r.job_count}`))
                  .catch((e) => setCsvLog(String(e)))
                  .finally(() => {
                    setCsvBusy(false);
                    load();
                  });
              }}
            >
              上传并创建 Run
            </button>
            {csvLog && <p className="mt-2 text-xs text-slate-600">{csvLog}</p>}
          </div>

          <div className="glass-panel p-6">
            <SectionTitle title="评测记录" className="mb-4" />
            <ul className="space-y-2 text-sm">
              {runs.map((r) => (
                <li key={r.id} className="rounded-2xl border border-slate-200/80 bg-white/70 p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <Link className="font-medium text-indigo-600 hover:underline" to={`/eval/${r.id}`}>
                      Run #{r.id} {r.name}
                    </Link>
                    <span
                      className={`pill shrink-0 ${
                        r.status === "completed_with_errors"
                          ? "border-amber-200 bg-amber-50 text-amber-900"
                          : ""
                      }`}
                      title={r.status === "completed_with_errors" ? "completed_with_errors：存在失败子任务" : r.status}
                    >
                      {r.status === "completed_with_errors" ? "部分失败" : r.status}
                    </span>
                  </div>
                  {r.status === "completed_with_errors" && (
                    <div className="mt-1 space-y-1 text-xs text-amber-900/90">
                      {r.failure_hint ? (
                        <p className="whitespace-pre-wrap break-words rounded-lg border border-amber-200/80 bg-amber-50/80 px-2 py-1.5 font-medium text-amber-950">
                          {r.failure_hint.length > 360
                            ? `${r.failure_hint.slice(0, 360)}…`
                            : r.failure_hint}
                        </p>
                      ) : null}
                      <p>
                        完整说明与重试请<strong className="font-semibold">进入 Run 详情</strong>。
                      </p>
                    </div>
                  )}
                  <div className="mt-1 text-xs text-slate-500">
                    {r.model_name} · {r.eval_mode ?? "teaching"}
                    {r.eval_mode === "score_llm" ? (
                      <>
                        {" "}
                        · 平均分{" "}
                        {(r.aggregated_metrics as { avg_total_score?: number } | null)?.avg_total_score ??
                          "—"}
                      </>
                    ) : r.eval_mode === "gold_match" ? (
                      <>
                        {" "}
                        · 全文一致率{" "}
                        {(r.aggregated_metrics as { exact_match_rate?: number } | null)?.exact_match_rate ??
                          "—"}
                      </>
                    ) : (
                      <>
                        {" "}
                        · F1: {(r.aggregated_metrics as { f1?: number } | null)?.f1 ?? "—"}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
