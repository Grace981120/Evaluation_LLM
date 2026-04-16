import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet, apiPatch } from "../../api";
import { SectionTitle } from "../../components/PageShell";
import { ChevronRight } from "lucide-react";

type Course = { id: number; name: string; tag_ids: number[] };
type Lesson = {
  id: number;
  course_id: number;
  course_name?: string;
  label: string;
  session_date: string | null;
  session_index: number | null;
  has_asr: boolean;
};

/**
 * 课程与课节列表；支持课程名、课节 label 改名；进入课节工作台查看 ASR / 标准答案。
 */
export function CoursesListPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [editingCourseId, setEditingCourseId] = useState<number | null>(null);
  const [courseNameDraft, setCourseNameDraft] = useState("");
  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [lessonLabelDraft, setLessonLabelDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    void apiGet<Course[]>("/api/courses").then(setCourses);
    void apiGet<Lesson[]>("/api/courses/lessons/all").then(setLessons);
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      {err && (
        <div className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-2 text-sm text-red-800">{err}</div>
      )}
      <section className="glass-panel p-6">
        <SectionTitle title="全部课程" className="mb-4" />
        <div className="divide-y divide-slate-200/80">
          {courses.map((c) => (
            <div key={c.id} className="py-4 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center justify-between rounded-2xl px-2 py-2 text-left transition-colors hover:bg-slate-50/80"
                  onClick={() => setOpen(open === c.id ? null : c.id)}
                >
                  <span className="truncate font-semibold text-slate-800">{c.name}</span>
                  <span className="shrink-0 text-slate-400">{open === c.id ? "−" : "+"}</span>
                </button>
                {editingCourseId !== c.id ? (
                  <button
                    type="button"
                    className="btn-ghost rounded-full px-3 py-1.5 text-xs"
                    onClick={() => {
                      setErr(null);
                      setEditingCourseId(c.id);
                      setCourseNameDraft(c.name);
                    }}
                  >
                    改名
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className="input-app max-w-xs text-sm"
                      value={courseNameDraft}
                      onChange={(e) => setCourseNameDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-primary text-xs"
                      onClick={() => {
                        setErr(null);
                        void apiPatch(`/api/courses/${c.id}`, { name: courseNameDraft.trim() })
                          .then(() => {
                            setEditingCourseId(null);
                            load();
                          })
                          .catch((e) => setErr(String(e)));
                      }}
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      className="btn-ghost text-xs"
                      onClick={() => setEditingCourseId(null)}
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
              {open === c.id && (
                <ul className="mt-3 space-y-2 border-t border-slate-200/80 pt-4">
                  {lessons
                    .filter((l) => l.course_id === c.id)
                    .map((l) => (
                      <li key={l.id}>
                        {editingLessonId !== l.id ? (
                          <div className="glass-row flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-slate-700">
                            <Link
                              to={`/courses/lessons/${l.id}`}
                              className="flex min-w-0 flex-1 items-center justify-between transition-transform hover:-translate-y-0.5"
                            >
                              <span className="truncate">
                                {l.label}{" "}
                                <span className="font-mono text-xs text-slate-400">#{l.id}</span>
                              </span>
                              <span className="flex shrink-0 items-center gap-2">
                                {l.has_asr ? (
                                  <span className="pill border-emerald-200 text-emerald-700">ASR</span>
                                ) : (
                                  <span className="pill border-amber-200 text-amber-700">无 ASR</span>
                                )}
                                <ChevronRight className="h-4 w-4 text-slate-400" strokeWidth={1.75} aria-hidden />
                              </span>
                            </Link>
                            <button
                              type="button"
                              className="btn-ghost rounded-full px-3 py-1 text-xs"
                              onClick={(e) => {
                                e.preventDefault();
                                setErr(null);
                                setEditingLessonId(l.id);
                                setLessonLabelDraft(l.label);
                              }}
                            >
                              改名
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white/60 px-4 py-3">
                            <input
                              className="input-app flex-1 text-sm"
                              value={lessonLabelDraft}
                              onChange={(e) => setLessonLabelDraft(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn-primary text-xs"
                              onClick={() => {
                                setErr(null);
                                void apiPatch(`/api/courses/lessons/${l.id}`, {
                                  label: lessonLabelDraft.trim(),
                                })
                                  .then(() => {
                                    setEditingLessonId(null);
                                    load();
                                  })
                                  .catch((e) => setErr(String(e)));
                              }}
                            >
                              保存
                            </button>
                            <button
                              type="button"
                              className="btn-ghost text-xs"
                              onClick={() => setEditingLessonId(null)}
                            >
                              取消
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
