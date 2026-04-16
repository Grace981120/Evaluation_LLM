import { useEffect, useMemo, useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost } from "../api";
import { PageHeader, SectionTitle } from "../components/PageShell";

type DimGroup = { id: number; name: string; sort_order: number; created_at: string };
type Dim = {
  id: number;
  group_id: number;
  group_name: string;
  code: string;
  name: string;
  sort_order: number;
  is_active: boolean;
};
type PV = {
  id: number;
  dimension_id: number;
  version_label: string;
  body_markdown: string;
  is_active: boolean;
  created_at: string;
};

const dimListUrl = "/api/dimensions?include_inactive=1";

/**
 * 提示词管理：一级产品维度 + 二级评测指标 + 各指标下提示词版本。
 */
export function DimensionsPage() {
  const [groups, setGroups] = useState<DimGroup[]>([]);
  const [dims, setDims] = useState<Dim[]>([]);
  const [groupSel, setGroupSel] = useState<number | null>(null);
  const [selDim, setSelDim] = useState<number | null>(null);
  const [prompts, setPrompts] = useState<PV[]>([]);
  const [editor, setEditor] = useState({ label: "", body: "" });
  const [editVid, setEditVid] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [newGroup, setNewGroup] = useState({ name: "", sort_order: 0 });
  const [groupEdit, setGroupEdit] = useState({ name: "", sort_order: 0 });
  const [newDim, setNewDim] = useState({ code: "", name: "", sort_order: 0 });
  const [dimEdit, setDimEdit] = useState({ code: "", name: "", is_active: true });

  const loadGroups = () =>
    apiGet<DimGroup[]>("/api/dimension-groups").then(setGroups).catch((e) => setMsg(String(e)));

  const loadDims = () =>
    apiGet<Dim[]>(dimListUrl).then(setDims).catch((e) => setMsg(String(e)));

  useEffect(() => {
    void loadGroups();
    void loadDims();
  }, []);

  useEffect(() => {
    if (groupSel == null && groups.length > 0) {
      setGroupSel(groups[0]!.id);
    }
  }, [groups, groupSel]);

  useEffect(() => {
    const g = groups.find((x) => x.id === groupSel);
    if (g) {
      setGroupEdit({ name: g.name, sort_order: g.sort_order });
    }
  }, [groupSel, groups]);

  useEffect(() => {
    const d = dims.find((x) => x.id === selDim);
    if (d) {
      setDimEdit({ code: d.code, name: d.name, is_active: d.is_active });
    }
  }, [selDim, dims]);

  useEffect(() => {
    if (selDim == null) return;
    void apiGet<PV[]>(`/api/dimensions/${selDim}/prompts`)
      .then(setPrompts)
      .catch((e) => setMsg(String(e)));
  }, [selDim]);

  const refreshPrompts = () => {
    if (selDim == null) return;
    void apiGet<PV[]>(`/api/dimensions/${selDim}/prompts`).then(setPrompts);
  };

  const dimsInGroup = useMemo(
    () => dims.filter((d) => d.group_id === groupSel),
    [dims, groupSel],
  );

  useEffect(() => {
    if (selDim != null && !dimsInGroup.some((d) => d.id === selDim)) {
      setSelDim(null);
      setEditVid(null);
      setEditor({ label: "", body: "" });
    }
  }, [dimsInGroup, selDim]);

  return (
    <div className="space-y-8">
      <PageHeader title="提示词" />
      {msg && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-800">
          {msg}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="glass-panel space-y-4 p-6">
          <SectionTitle title="一级 · 产品维度" />
          <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white/50 p-4">
            <div className="text-xs font-medium text-slate-500">新建一级维度</div>
            <input
              className="input-app"
              placeholder="名称（如 AI教评总结、AI学伴）"
              value={newGroup.name}
              onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
            />
            <input
              className="input-app"
              type="number"
              placeholder="排序"
              value={newGroup.sort_order}
              onChange={(e) => setNewGroup({ ...newGroup, sort_order: Number(e.target.value) || 0 })}
            />
            <button
              type="button"
              className="btn-primary text-sm"
              onClick={() => {
                void (async () => {
                  try {
                    await apiPost("/api/dimension-groups", {
                      name: newGroup.name.trim(),
                      sort_order: newGroup.sort_order,
                    });
                    setNewGroup({ name: "", sort_order: 0 });
                    setMsg(null);
                    await loadGroups();
                  } catch (err) {
                    setMsg(String(err));
                  }
                })();
              }}
            >
              创建一级维度
            </button>
          </div>
          <ul className="max-h-56 space-y-1 overflow-auto">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => {
                    setGroupSel(g.id);
                    setSelDim(null);
                    setEditVid(null);
                    setEditor({ label: "", body: "" });
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm transition-colors ${
                    groupSel === g.id ? "bg-indigo-100/90" : "hover:bg-slate-50/90"
                  }`}
                >
                  <span className="font-medium text-slate-800">{g.name}</span>
                  <span className="text-xs text-slate-400">#{g.id}</span>
                </button>
              </li>
            ))}
          </ul>
          {groupSel != null && (
            <div className="space-y-2 border-t border-slate-200/80 pt-4">
              <div className="text-xs font-medium text-slate-500">编辑当前一级维度</div>
              <input
                className="input-app"
                placeholder="名称"
                value={groupEdit.name}
                onChange={(e) => setGroupEdit({ ...groupEdit, name: e.target.value })}
              />
              <input
                className="input-app"
                type="number"
                placeholder="排序"
                value={groupEdit.sort_order}
                onChange={(e) =>
                  setGroupEdit({ ...groupEdit, sort_order: Number(e.target.value) || 0 })
                }
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-primary text-sm"
                  onClick={() => {
                    void apiPatch(`/api/dimension-groups/${groupSel}`, {
                      name: groupEdit.name.trim(),
                      sort_order: groupEdit.sort_order,
                    })
                      .then(() => loadGroups())
                      .then(() => loadDims())
                      .then(() => setMsg(null))
                      .catch((e) => setMsg(String(e)));
                  }}
                >
                  保存
                </button>
                <button
                  type="button"
                  className="btn-ghost text-sm text-red-600 hover:bg-red-50"
                  onClick={() => {
                    if (!confirm("确定删除该一级维度？（下属仍有指标时会失败）")) return;
                    void apiDelete(`/api/dimension-groups/${groupSel}`)
                      .then(() => {
                        setGroupSel(null);
                        setMsg(null);
                        return loadGroups();
                      })
                      .then(() => loadDims())
                      .catch((e) => setMsg(String(e)));
                  }}
                >
                  删除
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="glass-panel space-y-4 p-6">
          <SectionTitle title="二级 · 评测指标" />
          {groupSel == null && <p className="text-sm text-slate-500">请先创建或选择左侧一级维度</p>}
          {groupSel != null && (
            <>
              <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white/50 p-4">
                <div className="text-xs font-medium text-slate-500">在当前一级下新建指标</div>
                <input
                  className="input-app font-mono"
                  placeholder="code（唯一）"
                  value={newDim.code}
                  onChange={(e) => setNewDim({ ...newDim, code: e.target.value })}
                />
                <input
                  className="input-app"
                  placeholder="名称"
                  value={newDim.name}
                  onChange={(e) => setNewDim({ ...newDim, name: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-primary text-sm"
                  onClick={() => {
                    void (async () => {
                      try {
                        await apiPost("/api/dimensions", {
                          group_id: groupSel,
                          code: newDim.code.trim(),
                          name: newDim.name.trim(),
                          sort_order: newDim.sort_order,
                        });
                        setNewDim({ code: "", name: "", sort_order: 0 });
                        setMsg(null);
                        await loadDims();
                      } catch (err) {
                        setMsg(String(err));
                      }
                    })();
                  }}
                >
                  创建指标
                </button>
              </div>
              <ul className="max-h-64 space-y-1 overflow-auto">
                {dimsInGroup.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelDim(d.id);
                        setEditVid(null);
                        setEditor({ label: "", body: "" });
                      }}
                      className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm transition-colors ${
                        selDim === d.id ? "bg-indigo-100/90" : "hover:bg-slate-50/90"
                      }`}
                    >
                      <span>
                        <span className="font-mono font-semibold text-indigo-600">{d.code}</span>
                        <span className="ml-2 text-slate-600">{d.name}</span>
                        {!d.is_active && (
                          <span className="ml-2 pill border-slate-200 text-slate-500">停用</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {selDim != null && (
                <div className="space-y-2 border-t border-slate-200/80 pt-4">
                  <div className="text-xs font-medium text-slate-500">编辑当前指标</div>
                  <input
                    className="input-app font-mono"
                    placeholder="code（唯一）"
                    value={dimEdit.code}
                    onChange={(e) => setDimEdit({ ...dimEdit, code: e.target.value })}
                  />
                  <input
                    className="input-app"
                    placeholder="名称"
                    value={dimEdit.name}
                    onChange={(e) => setDimEdit({ ...dimEdit, name: e.target.value })}
                  />
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={dimEdit.is_active}
                      onChange={(e) => setDimEdit({ ...dimEdit, is_active: e.target.checked })}
                    />
                    启用
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary text-sm"
                      onClick={() => {
                        void apiPatch(`/api/dimensions/${selDim}`, {
                          code: dimEdit.code.trim(),
                          name: dimEdit.name,
                          is_active: dimEdit.is_active,
                          group_id: groupSel ?? undefined,
                        })
                          .then(() => loadDims())
                          .then(() => setMsg(null))
                          .catch((e) => setMsg(String(e)));
                      }}
                    >
                      保存指标
                    </button>
                    <button
                      type="button"
                      className="btn-ghost text-sm text-red-600 hover:bg-red-50"
                      onClick={() => {
                        if (!confirm("确定删除该指标？（若已被 standard 引用将失败）")) return;
                        void apiDelete(`/api/dimensions/${selDim}`)
                          .then(() => {
                            setSelDim(null);
                            setMsg(null);
                            return loadDims();
                          })
                          .catch((e) => setMsg(String(e)));
                      }}
                    >
                      删除指标
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="glass-panel space-y-4 p-6 xl:col-span-1">
          <SectionTitle title="提示词版本" />
          {!selDim && <p className="text-sm text-slate-500">请选择中间栏指标</p>}
          {selDim && (
            <>
              <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white/50 p-4">
                <div className="text-xs font-medium text-slate-500">
                  {editVid != null
                    ? `编辑版本「${editor.label || prompts.find((p) => p.id === editVid)?.version_label || "未命名"}」`
                    : "新建版本"}
                </div>
                <input
                  className="input-app"
                  placeholder="版本标签"
                  value={editor.label}
                  onChange={(e) => setEditor({ ...editor, label: e.target.value })}
                />
                <textarea
                  className="input-app h-40 resize-y"
                  placeholder="Markdown 提示词"
                  value={editor.body}
                  onChange={(e) => setEditor({ ...editor, body: e.target.value })}
                />
                <div className="flex flex-wrap gap-2">
                  {editVid != null ? (
                    <>
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => {
                          void apiPatch(`/api/dimensions/${selDim}/prompts/${editVid}`, {
                            version_label: editor.label || "v1",
                            body_markdown: editor.body,
                          })
                            .then(() => {
                              setEditVid(null);
                              setEditor({ label: "", body: "" });
                              refreshPrompts();
                              setMsg(null);
                            })
                            .catch((e) => setMsg(String(e)));
                        }}
                      >
                        保存修改
                      </button>
                      <button
                        type="button"
                        className="btn-ghost text-sm"
                        onClick={() => {
                          setEditVid(null);
                          setEditor({ label: "", body: "" });
                        }}
                      >
                        取消编辑
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-ghost text-sm"
                        onClick={() => {
                          void apiPost(`/api/dimensions/${selDim}/prompts`, {
                            version_label: editor.label || "v1",
                            body_markdown: editor.body,
                            is_active: false,
                          })
                            .then(() => {
                              setEditor({ label: "", body: "" });
                              refreshPrompts();
                              setMsg(null);
                            })
                            .catch((e) => setMsg(String(e)));
                        }}
                      >
                        创建版本
                      </button>
                      <button
                        type="button"
                        className="btn-primary text-sm"
                        onClick={() => {
                          void apiPost(`/api/dimensions/${selDim}/prompts`, {
                            version_label: editor.label || "v1",
                            body_markdown: editor.body,
                            is_active: true,
                          })
                            .then(() => {
                              setEditor({ label: "", body: "" });
                              refreshPrompts();
                              setMsg(null);
                            })
                            .catch((e) => setMsg(String(e)));
                        }}
                      >
                        创建并激活
                      </button>
                    </>
                  )}
                </div>
              </div>
              <ul className="max-h-72 space-y-2 overflow-auto text-sm">
                {prompts.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white/70 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => {
                        setEditVid(p.id);
                        setEditor({ label: p.version_label, body: p.body_markdown });
                      }}
                    >
                      <span className="font-medium text-slate-800">{p.version_label}</span>
                      <span className="ml-2 text-xs text-slate-400">
                        {p.created_at?.slice(0, 19) ?? ""}
                      </span>
                      {p.is_active && (
                        <span className="ml-2 pill border-emerald-200 text-emerald-700">active</span>
                      )}
                    </button>
                    <div className="flex flex-wrap gap-2">
                      {!p.is_active && (
                        <button
                          type="button"
                          className="btn-ghost text-xs"
                          onClick={() => {
                            void apiPatch(`/api/dimensions/${selDim}/prompts/${p.id}/activate`, {}).then(
                              refreshPrompts,
                            );
                          }}
                        >
                          激活
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost text-xs text-red-600"
                        onClick={() => {
                          if (!confirm("删除该版本？")) return;
                          void apiDelete(`/api/dimensions/${selDim}/prompts/${p.id}`)
                            .then(() => {
                              if (editVid === p.id) {
                                setEditVid(null);
                                setEditor({ label: "", body: "" });
                              }
                              refreshPrompts();
                            })
                            .catch((e) => setMsg(String(e)));
                        }}
                      >
                        删除
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
