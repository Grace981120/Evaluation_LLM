import { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost, uploadImport } from "../../api";
import { SectionTitle } from "../../components/PageShell";

type LessonOpt = { id: number; label: string; course_id: number; course_name?: string };
type DimOpt = { id: number; code: string; name: string; group_name?: string };

/**
 * 数据导入：文件批量导入、ASR 文本粘贴入库、标准答案 JSON 粘贴入库。
 */
export function CourseImportPage() {
  const [strategy, setStrategy] = useState("merge_standard_replace");
  const [log, setLog] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asrStrategy, setAsrStrategy] = useState<"skip" | "overwrite_asr">("overwrite_asr");
  const [asrLessonId, setAsrLessonId] = useState<number | "">("");
  const [asrCourseName, setAsrCourseName] = useState("");
  const [asrLessonName, setAsrLessonName] = useState("");
  const [asrText, setAsrText] = useState("");
  const [asrMsg, setAsrMsg] = useState<string | null>(null);
  const [pasteJson, setPasteJson] = useState("");
  const [pasteErr, setPasteErr] = useState<string | null>(null);
  const [pasteOk, setPasteOk] = useState<unknown>(null);
  const [lessons, setLessons] = useState<LessonOpt[]>([]);
  const [dims, setDims] = useState<DimOpt[]>([]);
  const [lessonId, setLessonId] = useState<number | "">("");
  const [dimId, setDimId] = useState<number | "">("");
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [asrCreateMissing, setAsrCreateMissing] = useState(false);

  const reloadLessons = () => void apiGet<LessonOpt[]>("/api/courses/lessons/all").then(setLessons);

  useEffect(() => {
    reloadLessons();
    void apiGet<DimOpt[]>("/api/dimensions").then(setDims);
  }, []);

  const dimsByGroup = useMemo(() => {
    const m = new Map<string, DimOpt[]>();
    for (const d of dims) {
      const k = d.group_name || "未分组";
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, "zh-CN"));
  }, [dims]);

  const validatePaste = () => {
    setPasteErr(null);
    setPasteOk(null);
    const t = pasteJson.trim();
    if (!t) {
      setPasteErr("请输入 JSON 文本");
      return;
    }
    try {
      setPasteOk(JSON.parse(t));
    } catch {
      setPasteErr("JSON 解析失败，请检查格式");
    }
  };

  return (
    <div className="space-y-6">
      <section className="glass-panel border-dashed border-slate-300/80 p-8">
        <SectionTitle title="文件导入" className="mb-6 text-center sm:text-left" />
        <div className="mx-auto max-w-xl">
          <select
            className="input-app mb-4 w-full"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
          >
            <option value="skip">冲突：跳过已有</option>
            <option value="overwrite_asr">冲突：覆盖 ASR，并替换 standard 维度块</option>
            <option value="merge_standard_replace">冲突：按维度替换 standard</option>
          </select>
          <input
            type="file"
            multiple
            className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-full file:border-0 file:bg-indigo-500 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-indigo-600"
            onChange={(e) => {
              const fl = e.target.files;
              if (!fl?.length) return;
              setBusy(true);
              setLog(null);
              uploadImport(fl, strategy)
                .then((r) => setLog(JSON.stringify(r, null, 2)))
                .catch((err) => setLog(String(err)))
                .finally(() => setBusy(false));
            }}
          />
          {busy && <p className="mt-4 text-center text-slate-500">上传处理中…</p>}
        </div>
      </section>

      <section className="glass-panel p-6">
        <SectionTitle title="ASR 文本导入" className="mb-4" />
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs text-slate-500">课程名称（可选，与课节名称成对）</label>
            <input
              className="input-app mt-1 w-full"
              placeholder="与「课程」列表中的名称一致"
              value={asrCourseName}
              onChange={(e) => {
                setAsrCourseName(e.target.value);
                setAsrMsg(null);
              }}
            />
          </div>
          <div>
            <label className="text-xs text-slate-500">课节名称（可选，与课程名称成对）</label>
            <input
              className="input-app mt-1 w-full"
              placeholder="与课节的 label 一致"
              value={asrLessonName}
              onChange={(e) => {
                setAsrLessonName(e.target.value);
                setAsrMsg(null);
              }}
            />
          </div>
        </div>
        <label className="mb-3 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={asrCreateMissing}
            onChange={(e) => {
              setAsrCreateMissing(e.target.checked);
              setAsrMsg(null);
            }}
          />
          若不存在则自动创建课程与课节（仅在使用「课程名称 + 课节名称」时生效）
        </label>
        <p className="mb-2 text-xs text-slate-500">或从列表选择课节（与上方二选一）</p>
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs text-slate-500">课节</label>
            <select
              className="input-app mt-1 w-full"
              value={asrLessonId}
              onChange={(e) => {
                setAsrLessonId(e.target.value ? Number(e.target.value) : "");
                setAsrMsg(null);
              }}
            >
              <option value="">选择课节</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {(l.course_name ? `${l.course_name} / ` : "") + l.label} #{l.id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500">冲突策略（相对已有 ASR）</label>
            <select
              className="input-app mt-1 w-full"
              value={asrStrategy}
              onChange={(e) => setAsrStrategy(e.target.value as "skip" | "overwrite_asr")}
            >
              <option value="overwrite_asr">覆盖已有 ASR</option>
              <option value="skip">已有则跳过</option>
            </select>
          </div>
        </div>
        <textarea
          className="input-app mb-3 min-h-[200px] w-full resize-y font-mono text-sm"
          placeholder="在此粘贴 ASR 全文…"
          value={asrText}
          onChange={(e) => {
            setAsrText(e.target.value);
            setAsrMsg(null);
          }}
        />
        <button
          type="button"
          className="btn-primary rounded-full px-4 py-2 text-sm"
          disabled={
            busy ||
            (!(
              (asrCourseName.trim() !== "" && asrLessonName.trim() !== "") ||
              asrLessonId !== ""
            ))
          }
          onClick={() => {
            setAsrMsg(null);
            const byName = asrCourseName.trim() !== "" && asrLessonName.trim() !== "";
            const byId = asrLessonId !== "";
            if (!byName && !byId) return;
            setBusy(true);
            const payload: Record<string, unknown> = {
              raw_text: asrText,
              conflict_strategy: asrStrategy,
            };
            if (byName) {
              payload.course_name = asrCourseName.trim();
              payload.lesson_name = asrLessonName.trim();
              payload.create_if_missing = asrCreateMissing;
            } else {
              payload.lesson_id = asrLessonId;
            }
            void apiPost<{ status: string; message?: string | null; lesson_id?: number }>(
              "/api/import/asr-text",
              payload,
            )
              .then((r) => {
                setAsrMsg(
                  `状态: ${r.status}${r.message ? ` — ${r.message}` : ""}${r.lesson_id != null ? ` · 课节 id: ${r.lesson_id}` : ""}`,
                );
                reloadLessons();
              })
              .catch((e) => setAsrMsg(String(e)))
              .finally(() => setBusy(false));
          }}
        >
          提交 ASR 文本
        </button>
        {asrMsg && <p className="mt-2 text-sm text-slate-700">{asrMsg}</p>}
      </section>

      <section className="glass-panel p-6">
        <SectionTitle title="标准答案 JSON 导入" className="mb-4" />
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs text-slate-500">课节</label>
            <select
              className="input-app mt-1 w-full"
              value={lessonId}
              onChange={(e) => setLessonId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">选择课节</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {(l.course_name ? `${l.course_name} / ` : "") + l.label} #{l.id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500">指标（维度）</label>
            <select
              className="input-app mt-1 w-full"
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
        </div>
        <p className="mb-2 text-xs text-slate-500">冲突策略与上方「文件导入」共用当前选择：{strategy}</p>
        <textarea
          className="input-app mb-3 h-48 resize-y font-mono text-xs"
          placeholder='例如 [{"keypoints":[...],"name":"B11 课程目标"}]'
          value={pasteJson}
          onChange={(e) => setPasteJson(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost rounded-full px-4 py-2 text-sm" onClick={validatePaste}>
            解析校验
          </button>
          <button
            type="button"
            className="btn-primary rounded-full px-4 py-2 text-sm"
            disabled={busy || lessonId === "" || dimId === ""}
            onClick={() => {
              setImportMsg(null);
              setPasteErr(null);
              const t = pasteJson.trim();
              if (!t || lessonId === "" || dimId === "") return;
              try {
                JSON.parse(t);
              } catch {
                setPasteErr("JSON 解析失败，请检查格式");
                return;
              }
              setBusy(true);
              void apiPost<{ status: string; message?: string | null }>("/api/import/standard-json", {
                lesson_id: lessonId,
                dimension_id: dimId,
                json_text: t,
                conflict_strategy: strategy,
              })
                .then((r) => setImportMsg(`状态: ${r.status}${r.message ? ` — ${r.message}` : ""}`))
                .catch((e) => setImportMsg(String(e)))
                .finally(() => setBusy(false));
            }}
          >
            提交导入
          </button>
        </div>
        {pasteErr && <p className="mt-2 text-sm text-amber-700">{pasteErr}</p>}
        {importMsg && <p className="mt-2 text-sm text-emerald-800">{importMsg}</p>}
        {pasteOk !== null && !pasteErr && (
          <pre className="mt-4 max-h-64 overflow-auto rounded-2xl border border-slate-200/80 bg-emerald-50/60 p-4 text-xs text-emerald-900">
            {JSON.stringify(pasteOk, null, 2)}
          </pre>
        )}
      </section>

      {log && (
        <pre className="glass-panel max-h-96 overflow-auto p-4 text-xs text-emerald-800">{log}</pre>
      )}
    </div>
  );
}
