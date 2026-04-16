import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "../../api";
import { PageHeader, SectionTitle } from "../../components/PageShell";
import { ArrowLeft } from "lucide-react";

type Lesson = {
  id: number;
  course_id: number;
  course_name?: string;
  label: string;
  session_date: string | null;
  session_index: number | null;
  has_asr: boolean;
};
type Dim = { id: number; code: string; name: string; group_id: number; group_name: string };
type StandardRow = {
  id: number;
  dimension_id: number;
  dimension_code: string;
  title: string;
  evidence_text: string;
};

type AsrSeg = { role: string; time: string; text: string };

/**
 * 解析 ASR：发言人 major/minor + mm:ss + 正文，直至下一发言锚点。
 */
function parseAsrSegments(raw: string): AsrSeg[] {
  const t = raw.trim();
  if (!t) return [];
  const re = /\b(major|minor)\s+(\d{1,2}:\d{2})\s+/gi;
  const matches = [...t.matchAll(re)];
  if (matches.length === 0) return [{ role: "text", time: "", text: t }];
  const out: AsrSeg[] = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const start = m.index! + m[0].length;
    const end = i + 1 < matches.length ? matches[i + 1]!.index! : t.length;
    out.push({
      role: m[1]!.toLowerCase(),
      time: m[2]!,
      text: t.slice(start, end).trim(),
    });
  }
  return out;
}

/**
 * 递归展示任意 JSON（仅用于三次生成方案预览）。
 */
function JsonTree({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) {
    return <span className="text-slate-400">null</span>;
  }
  if (typeof value !== "object") {
    return <span className="break-all text-indigo-800">{JSON.stringify(value)}</span>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-slate-400">[]</span>;
    return (
      <ul className="ml-1 space-y-2 border-l border-slate-200/90 pl-3">
        {value.map((v, i) => (
          <li key={i} className="text-sm">
            <span className="mr-2 font-mono text-xs text-slate-400">[{i}]</span>
            <JsonTree value={v} depth={depth + 1} />
          </li>
        ))}
      </ul>
    );
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return <span className="text-slate-400">{"{}"}</span>;
  return (
    <ul className="ml-1 space-y-1 border-l border-slate-200/90 pl-3">
      {entries.map(([k, v]) => (
        <li key={k} className="text-sm">
          <span className="font-mono text-xs font-medium text-slate-500">{k}:</span>{" "}
          <JsonTree value={v} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}

/**
 * 单课节工作台：左 ASR 分段、右标准答案编辑；底部三次生成辅助。
 */
export function LessonWorkspacePage() {
  const { lessonId } = useParams();
  const lid = Number(lessonId);
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const [dims, setDims] = useState<Dim[]>([]);
  const [dimId, setDimId] = useState<number | "">("");
  /** 可编辑 ASR 全文（含未落库粘贴） */
  const [asrDraft, setAsrDraft] = useState("");
  const [asrLoadState, setAsrLoadState] = useState<"loading" | "ok">("loading");
  const [asrSaveMsg, setAsrSaveMsg] = useState<string | null>(null);
  const [standards, setStandards] = useState<StandardRow[]>([]);
  const [drafts, setDrafts] = useState<Record<number, { title: string; evidence: string }>>({});
  const [appendTargetId, setAppendTargetId] = useState<number | null>(null);
  const [props, setProps] = useState<unknown[] | null>(null);
  const [pick, setPick] = useState(0);
  const [title, setTitle] = useState("");
  const [evidence, setEvidence] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [newStdTitle, setNewStdTitle] = useState("");
  const [newStdEvidence, setNewStdEvidence] = useState("");

  const segments = useMemo(() => parseAsrSegments(asrDraft), [asrDraft]);
  const dimsByGroup = useMemo(() => {
    const m = new Map<string, Dim[]>();
    for (const d of dims) {
      const k = d.group_name || "未分组";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
  }, [dims]);
  const hasAsrEffective = lesson ? lesson.has_asr || asrDraft.trim().length > 0 : false;

  useEffect(() => {
    if (!lid) return;
    apiGet<Lesson[]>("/api/courses/lessons/all").then((ls) => {
      const f = ls.find((x) => x.id === lid);
      setLesson(f ?? null);
    });
    apiGet<Dim[]>("/api/dimensions").then(setDims);
  }, [lid]);

  useEffect(() => {
    if (!lid) return;
    setAsrLoadState("loading");
    apiGet<{ raw_text: string }>(`/api/courses/lessons/${lid}/asr`)
      .then((r) => {
        setAsrDraft(r.raw_text);
        setAsrLoadState("ok");
      })
      .catch(() => {
        setAsrDraft("");
        setAsrLoadState("ok");
      });
  }, [lid]);

  useEffect(() => {
    if (!lid || dimId === "") return;
    apiGet<StandardRow[]>(`/api/courses/lessons/${lid}/standards?dimension_id=${dimId}`).then((rows) => {
      setStandards(rows);
      const d: Record<number, { title: string; evidence: string }> = {};
      for (const s of rows) {
        d[s.id] = { title: s.title, evidence: s.evidence_text };
      }
      setDrafts(d);
    });
  }, [lid, dimId]);

  if (!lid) {
    return <p className="text-slate-500">无效课节</p>;
  }
  if (lesson === null) {
    return <p className="text-slate-500">未找到该课节</p>;
  }
  if (lesson === undefined) {
    return <p className="text-slate-500">加载中…</p>;
  }

  const appendLineFromSeg = (seg: AsrSeg) => {
    if (appendTargetId == null || !seg.time) return;
    const line = `[${seg.time}]${seg.text}`;
    setDrafts((prev) => {
      const cur = prev[appendTargetId];
      if (!cur) return prev;
      const ev = cur.evidence.trim() ? `${cur.evidence.trim()}\n${line}` : line;
      return { ...prev, [appendTargetId]: { ...cur, evidence: ev } };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          title={lesson.label}
          actions={
            <Link
              to="/courses"
              className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              返回课程列表
            </Link>
          }
        />
      </div>

      <div className="glass-panel p-4">
        <label className="text-xs text-slate-500">当前维度</label>
        <select
          className="input-app mt-1 max-w-md"
          value={dimId}
          onChange={(e) => setDimId(e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">选择维度</option>
          {dimsByGroup.map(([gname, list]) => (
            <optgroup key={gname} label={gname}>
              {list.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} {d.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className="glass-panel p-6">
          <SectionTitle title="ASR 原文" className="mb-4" />
          {asrLoadState === "loading" && <p className="text-sm text-slate-500">加载 ASR…</p>}
          {asrLoadState === "ok" && (
            <>
              <textarea
                className="input-app mb-3 min-h-[140px] w-full resize-y font-mono text-sm"
                placeholder="粘贴 ASR 全文后点击保存…"
                value={asrDraft}
                onChange={(e) => {
                  setAsrDraft(e.target.value);
                  setAsrSaveMsg(null);
                }}
              />
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn-primary text-sm"
                  onClick={() => {
                    setAsrSaveMsg(null);
                    void apiPut<{ raw_text: string }>(`/api/courses/lessons/${lid}/asr`, {
                      raw_text: asrDraft,
                    })
                      .then((r) => {
                        setAsrDraft(r.raw_text);
                        setAsrSaveMsg("已保存 ASR");
                        setLesson((prev) => (prev ? { ...prev, has_asr: true } : prev));
                      })
                      .catch((e) => setAsrSaveMsg(String(e)));
                  }}
                >
                  保存 ASR
                </button>
                {asrSaveMsg && <span className="text-xs text-slate-600">{asrSaveMsg}</span>}
              </div>
              {asrDraft.trim() !== "" && (
                <div className="max-h-[min(560px,70vh)] space-y-3 overflow-auto pr-1">
                  {segments.map((seg, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={appendTargetId == null || !seg.time}
                      title={
                        appendTargetId == null ? "请先在右侧标准答案卡片上点「插入目标」" : "插入到选中条目"
                      }
                      className={`w-full rounded-2xl border px-3 py-3 text-left text-sm transition-colors ${
                        appendTargetId != null && seg.time
                          ? "border-indigo-200/80 bg-white/70 hover:border-indigo-400 hover:bg-indigo-50/50"
                          : "cursor-not-allowed border-slate-200/60 bg-slate-50/50 text-slate-500"
                      }`}
                      onClick={() => appendLineFromSeg(seg)}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="pill border-slate-200 bg-slate-100 font-mono text-xs uppercase text-slate-700">
                          {seg.role}
                        </span>
                        {seg.time && (
                          <span className="font-mono text-xs text-indigo-600">{seg.time}</span>
                        )}
                      </div>
                      <p className="text-slate-700">{seg.text || "（空）"}</p>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        <section className="glass-panel p-6">
          <SectionTitle title="标准答案" className="mb-4" />
          {dimId === "" && <p className="text-sm text-slate-500">请先选择维度</p>}
          {dimId !== "" && (
            <>
              {saveMsg && (
                <p
                  className={`mb-2 text-sm ${saveMsg.startsWith("Error") || saveMsg.includes("422") || saveMsg.includes("400") ? "text-red-600" : "text-emerald-700"}`}
                >
                  {saveMsg}
                </p>
              )}
              <div className="mb-4 space-y-2 rounded-2xl border border-slate-200/80 bg-white/50 p-4">
                <div className="text-xs font-medium text-slate-500">新增标准条目（title 必填，勿留空以免影响评测）</div>
                <input
                  className="input-app text-sm font-medium"
                  placeholder="title *"
                  value={newStdTitle}
                  onChange={(e) => setNewStdTitle(e.target.value)}
                />
                <textarea
                  className="input-app h-20 resize-y font-mono text-xs"
                  placeholder="evidence：每行 [mm:ss]原文（可选）"
                  value={newStdEvidence}
                  onChange={(e) => setNewStdEvidence(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary text-sm"
                  onClick={() => {
                    const t = newStdTitle.trim();
                    if (!t) {
                      setSaveMsg("请填写 title 后再保存");
                      return;
                    }
                    setSaveMsg(null);
                    void apiPost<{ id: number }>(`/api/courses/lessons/${lid}/standards`, {
                      dimension_id: dimId,
                      title: t,
                      evidence_text: newStdEvidence,
                    })
                      .then(() => {
                        setSaveMsg("已新增条目");
                        setNewStdTitle("");
                        setNewStdEvidence("");
                        return apiGet<StandardRow[]>(
                          `/api/courses/lessons/${lid}/standards?dimension_id=${dimId}`,
                        );
                      })
                      .then((rows) => {
                        setStandards(rows);
                        const d: Record<number, { title: string; evidence: string }> = {};
                        for (const s of rows) {
                          d[s.id] = { title: s.title, evidence: s.evidence_text };
                        }
                        setDrafts(d);
                      })
                      .catch((e) => setSaveMsg(String(e)));
                  }}
                >
                  保存新条目
                </button>
              </div>
              <ul className="space-y-4">
                {standards.map((s) => {
                  const d = drafts[s.id] ?? {
                    title: s.title,
                    evidence: s.evidence_text,
                  };
                  return (
                    <li
                      key={s.id}
                      className={`rounded-2xl border p-4 ${
                        appendTargetId === s.id ? "border-indigo-400 bg-indigo-50/40" : "border-slate-200/80 bg-white/60"
                      }`}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-400">#{s.id}</span>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-ghost rounded-full px-3 py-1 text-xs"
                            onClick={() =>
                              setAppendTargetId((x) => (x === s.id ? null : s.id))
                            }
                          >
                            {appendTargetId === s.id ? "取消插入目标" : "设为插入目标"}
                          </button>
                          <button
                            type="button"
                            className="btn-ghost rounded-full px-3 py-1 text-xs text-red-600 hover:bg-red-50"
                            onClick={() => {
                              if (!confirm("确定删除该标准条目？（软删，列表中不再显示）")) return;
                              setSaveMsg(null);
                              void apiDelete(`/api/courses/lessons/${lid}/standards/${s.id}`)
                                .then(() => {
                                  setSaveMsg("已删除");
                                  setAppendTargetId((x) => (x === s.id ? null : x));
                                  return apiGet<StandardRow[]>(
                                    `/api/courses/lessons/${lid}/standards?dimension_id=${dimId}`,
                                  );
                                })
                                .then((rows) => {
                                  setStandards(rows);
                                  const dr: Record<number, { title: string; evidence: string }> = {};
                                  for (const row of rows) {
                                    dr[row.id] = {
                                      title: row.title,
                                      evidence: row.evidence_text,
                                    };
                                  }
                                  setDrafts(dr);
                                })
                                .catch((e) => setSaveMsg(String(e)));
                            }}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                      <input
                        className="input-app mb-2 text-sm font-medium"
                        placeholder="title"
                        value={d.title}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [s.id]: { ...d, title: e.target.value },
                          }))
                        }
                      />
                      <textarea
                        className="input-app mb-2 h-28 resize-y font-mono text-xs"
                        placeholder="每行 [mm:ss]原文"
                        value={d.evidence}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [s.id]: { ...d, evidence: e.target.value },
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => {
                          if (!d.title.trim()) {
                            setSaveMsg("title 不能为空");
                            return;
                          }
                          setSaveMsg(null);
                          void apiPatch(`/api/courses/lessons/${lid}/standards/${s.id}`, {
                            title: d.title.trim(),
                            evidence_text: d.evidence,
                          })
                            .then(() => setSaveMsg("已保存"))
                            .catch((e) => setSaveMsg(String(e)));
                        }}
                      >
                        保存
                      </button>
                    </li>
                  );
                })}
                {standards.length === 0 && (
                  <p className="text-sm text-slate-500">
                    该维度下暂无标准条目，可在上方填写 title 后保存，或从数据导入 JSON
                  </p>
                )}
              </ul>
            </>
          )}
        </section>
      </div>

      {hasAsrEffective && (
        <section className="glass-panel p-6">
          <SectionTitle title="生成辅助（三次生成）" className="mb-4" />
          <button
            type="button"
            className="btn-primary"
            disabled={dimId === ""}
            onClick={() => {
              if (dimId === "") return;
              void apiPost<unknown>(`/api/eval/lessons/${lid}/dimensions/${dimId}/standard-proposals`).then(
                (r) => {
                  const pr = (r as { proposals: unknown[] }).proposals;
                  setProps(pr);
                  setPick(0);
                },
              );
            }}
          >
            连跑三次生成
          </button>
          {props && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2].map((i) => (
                  <button
                    key={i}
                    type="button"
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      pick === i
                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-200"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                    onClick={() => setPick(i)}
                  >
                    方案 {i + 1}
                  </button>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-emerald-50/50 p-4">
                <div className="mb-2 text-xs font-medium text-slate-500">JSON 预览</div>
                <JsonTree
                  value={(props[pick] as { keypoints?: unknown })?.keypoints ?? props[pick]}
                />
              </div>
              <div className="space-y-2">
                <input
                  className="input-app"
                  placeholder="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <textarea
                  className="input-app h-24 resize-y"
                  placeholder="evidence_text"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={dimId === ""}
                  onClick={() => {
                    if (dimId === "") return;
                    void apiPost(`/api/eval/lessons/${lid}/dimensions/${dimId}/standard/confirm`, {
                      title: title || "人工确认",
                      evidence_text: evidence,
                      time_refs: [],
                      replace_dimension: true,
                    }).then(() => {
                      void apiGet<StandardRow[]>(
                        `/api/courses/lessons/${lid}/standards?dimension_id=${dimId}`,
                      ).then((rows) => {
                        setStandards(rows);
                        const dr: Record<number, { title: string; evidence: string }> = {};
                        for (const s of rows) {
                          dr[s.id] = { title: s.title, evidence: s.evidence_text };
                        }
                        setDrafts(dr);
                      });
                      alert("已写入 standard");
                    });
                  }}
                >
                  确认写入 Standard（替换该维度）
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
