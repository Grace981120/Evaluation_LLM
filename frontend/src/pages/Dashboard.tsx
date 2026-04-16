import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../api";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bell, CalendarDays, Download, Filter, TrendingUp } from "lucide-react";
import { PageHeader } from "../components/PageShell";

type Summary = {
  course_count: number;
  lesson_count: number;
  standard_item_count: number;
  dimension_coverage: {
    dimension_id: number;
    group_id: number;
    group_name: string;
    group_sort_order: number;
    code: string;
    name: string;
    lessons_with_standard: number;
    standard_item_count: number;
  }[];
};

type EvalModeBlock = {
  n: number;
  avg_f1: number | null;
  avg_exact_rate: number | null;
  avg_score: number | null;
};

type EvalSummaryPayload = {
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

const kpiTints = [
  "bg-[#f0e8ff] border-[#e9ddfd]",
  "bg-[#fff8e8] border-[#fdecc8]",
  "bg-[#e8f2ff] border-[#d4e5fc]",
  "bg-[#e8eef5] border-[#dce4ee]",
] as const;

/**
 * 从维度覆盖列表中提取一级分组名称，按后端的 group_sort_order 排序。
 */
function primaryGroupTabOrder(coverage: Summary["dimension_coverage"]): string[] {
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
 * 数据看板：资产覆盖、多产品评测质量聚合（按一级分组与指标维度）。
 */
export function Dashboard() {
  const [s, setS] = useState<Summary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [evalSum, setEvalSum] = useState<EvalSummaryPayload | null>(null);
  const [evalErr, setEvalErr] = useState<string | null>(null);
  const [builtinOnly, setBuiltinOnly] = useState(true);
  const [matchActive, setMatchActive] = useState(true);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  useEffect(() => {
    apiGet<Summary>("/api/dashboard/summary")
      .then(setS)
      .catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => {
    const q = new URLSearchParams({
      builtin_prompt_only: String(builtinOnly),
      match_active_version: String(matchActive),
    });
    apiGet<EvalSummaryPayload>(`/api/dashboard/eval-summary?${q.toString()}`)
      .then((r) => {
        setEvalSum(r);
        setEvalErr(null);
      })
      .catch((e) => setEvalErr(String(e)));
  }, [builtinOnly, matchActive]);

  const primaryTabs = useMemo(
    () => (s ? primaryGroupTabOrder(s.dimension_coverage) : []),
    [s],
  );

  useEffect(() => {
    if (primaryTabs.length === 0) {
      setActiveGroup(null);
      return;
    }
    setActiveGroup((prev) => (prev != null && primaryTabs.includes(prev) ? prev : primaryTabs[0]));
  }, [primaryTabs]);

  const filteredCoverage = useMemo(() => {
    if (!s || !activeGroup) return [];
    return s.dimension_coverage.filter((d) => d.group_name === activeGroup);
  }, [s, activeGroup]);

  const chartData = useMemo(
    () =>
      filteredCoverage.map((d) => ({
        name: d.code,
        items: d.standard_item_count,
        lessons: d.lessons_with_standard,
      })),
    [filteredCoverage],
  );

  const dimCount = filteredCoverage.length;
  const totalLessonsCovered = filteredCoverage.reduce((a, d) => a + d.lessons_with_standard, 0);

  const evalDimsForGroup = useMemo(
    () =>
      !evalSum || !activeGroup
        ? []
        : evalSum.by_dimension.filter((d) => d.group_name === activeGroup),
    [evalSum, activeGroup],
  );

  const evalProductRow = useMemo(
    () =>
      !evalSum || !activeGroup ? undefined : evalSum.by_product.find((r) => r.group_name === activeGroup),
    [evalSum, activeGroup],
  );

  if (err) {
    return (
      <div className="glass-panel max-w-2xl space-y-2 p-6 text-sm text-red-700">
        <p className="font-semibold">数据加载失败</p>
        <p className="whitespace-pre-wrap text-red-600/95">{err}</p>
      </div>
    );
  }
  if (!s) return <div className="text-slate-500">加载中…</div>;

  return (
    <div className="space-y-8">
      <PageHeader
        title="数据看板"
        actions={
          <>
            <button
              type="button"
              className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2"
            >
              <CalendarDays className="h-4 w-4 text-slate-500" strokeWidth={1.75} aria-hidden />
              日期
            </button>
            <button
              type="button"
              className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2"
            >
              <Filter className="h-4 w-4 text-slate-500" strokeWidth={1.75} aria-hidden />
              筛选
            </button>
            <button
              type="button"
              className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2"
            >
              <Download className="h-4 w-4 text-slate-500" strokeWidth={1.75} aria-hidden />
              导出
            </button>
            <button
              type="button"
              className="btn-ghost inline-flex h-10 w-10 items-center justify-center p-0"
              aria-label="通知"
            >
              <Bell className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
            </button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          title="课程"
          value={s.course_count}
          hint="已录入"
          tint={kpiTints[0]}
        />
        <Kpi
          title="课节"
          value={s.lesson_count}
          hint="总课节"
          tint={kpiTints[1]}
        />
        <Kpi
          title="Standard 条目"
          value={s.standard_item_count}
          hint="全库"
          tint={kpiTints[2]}
        />
        <Kpi
          title="本组指标数"
          value={dimCount}
          hint={activeGroup ? `「${activeGroup}」` : "未选分组"}
          tint={kpiTints[3]}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">一级产品</p>
        {primaryTabs.length === 0 ? (
          <p className="text-sm text-slate-500">暂无已启用的评测维度，请先在「指标与提示词」中配置一级分组与指标。</p>
        ) : (
          <div
            className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white/60 p-1.5 shadow-sm"
            role="tablist"
            aria-label="一级产品分组"
          >
            {primaryTabs.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={activeGroup === name}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  activeGroup === name
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100/90"
                }`}
                onClick={() => setActiveGroup(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section
          className="glass-panel relative overflow-hidden p-6 lg:col-span-2"
          style={{
            background:
              "linear-gradient(145deg, rgba(224, 231, 255, 0.85) 0%, rgba(254, 243, 199, 0.5) 45%, rgba(253, 230, 200, 0.65) 100%)",
          }}
        >
          <div className="relative z-[1]">
            <h2 className="text-lg font-semibold text-slate-800">维度覆盖明细</h2>
            <p className="mb-4 text-sm text-slate-600">
              {activeGroup ? `「${activeGroup}」下的指标维度 · 课节与条目` : "请选择上方一级产品"}
            </p>
            <ul className="max-h-[min(420px,55vh)] space-y-3 overflow-auto pr-1">
              {filteredCoverage.length === 0 ? (
                <li className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  当前分组下暂无指标维度
                </li>
              ) : null}
              {filteredCoverage.map((d) => (
                <li key={d.dimension_id} className="glass-row px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-sm font-semibold text-indigo-600">{d.code}</span>
                      <div className="font-medium text-slate-800">{d.name}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        覆盖课节 {d.lessons_with_standard} · 条目 {d.standard_item_count}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="glass-panel rounded-[1.75rem] border border-slate-200/80 bg-white/90 p-6 shadow-[0_12px_48px_rgba(15,23,42,0.07)] lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-800">本组各指标 Standard 覆盖</h2>
              <p className="text-sm text-slate-500">柱状为条目数，折线为覆盖课节数</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="pill border-indigo-100 bg-indigo-50/90 text-indigo-700">
                峰值课节 {Math.max(0, ...chartData.map((c) => c.lessons))}
              </span>
              <span className="pill border-slate-200 bg-slate-50 text-slate-600">
                合计覆盖 {totalLessonsCovered}
              </span>
            </div>
          </div>
          <div className="h-72">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                暂无图表数据
              </div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(255,255,255,0.95)",
                    border: "1px solid rgba(226,232,240,0.9)",
                    borderRadius: 16,
                    boxShadow: "0 8px 30px rgba(15,23,42,0.08)",
                  }}
                  labelStyle={{ color: "#475569", fontWeight: 600 }}
                />
                <Bar dataKey="items" fill="#bfdbfe" radius={[10, 10, 0, 0]} maxBarSize={48} />
                <Line
                  type="monotone"
                  dataKey="lessons"
                  stroke="#1e3a8a"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#1e3a8a", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="glass-panel space-y-4 p-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">评测质量（已完成 Run）</h2>
          <p className="mt-1 text-sm text-slate-600">
            展示当前所选一级产品「{activeGroup ?? "—"}」的汇总与各指标；默认仅含未使用选手提示词覆盖、且预测绑定当前激活提示词版本的样本。
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={builtinOnly}
              onChange={(e) => setBuiltinOnly(e.target.checked)}
            />
            排除自定义选手/评分 Prompt
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={matchActive}
              onChange={(e) => setMatchActive(e.target.checked)}
            />
            仅当前激活提示词版本
          </label>
        </div>
        {evalErr && <p className="text-sm text-red-600">{evalErr}</p>}
        {!evalErr && evalSum && (
          <>
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200/90 bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">当前产品</th>
                    <th className="px-4 py-3 font-medium">AI教评评测 (F1)</th>
                    <th className="px-4 py-3 font-medium">精准匹配 (一致率)</th>
                    <th className="px-4 py-3 font-medium">大模型评分 (均分)</th>
                  </tr>
                </thead>
                <tbody>
                  {!evalProductRow ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                        {activeGroup
                          ? "该产品分组下暂无符合筛选条件的已完成预测"
                          : "请选择一级产品"}
                      </td>
                    </tr>
                  ) : (
                    <tr className="border-b border-slate-100/90 hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-medium text-slate-800">{evalProductRow.group_name}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {formatModeCell(evalProductRow.modes.teaching, "f1")}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {formatModeCell(evalProductRow.modes.gold_match, "exact")}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {formatModeCell(evalProductRow.modes.score_llm, "score")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <h3 className="text-sm font-semibold text-slate-700">本组各指标维度明细</h3>
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-slate-200/90 bg-slate-50/80 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">指标</th>
                    <th className="px-4 py-3 font-medium">教评 F1</th>
                    <th className="px-4 py-3 font-medium">全文一致率</th>
                    <th className="px-4 py-3 font-medium">评分均分</th>
                  </tr>
                </thead>
                <tbody>
                  {evalDimsForGroup.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                        本组暂无评测数据
                      </td>
                    </tr>
                  ) : (
                    evalDimsForGroup.map((d) => (
                      <tr
                        key={d.dimension_id}
                        className="border-b border-slate-100/90 hover:bg-slate-50/50"
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono text-indigo-600">{d.code}</span>{" "}
                          <span className="text-slate-800">{d.name}</span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">
                          {formatModeCell(d.modes.teaching, "f1")}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">
                          {formatModeCell(d.modes.gold_match, "exact")}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-slate-600">
                          {formatModeCell(d.modes.score_llm, "score")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <div className="glass-panel overflow-hidden border-slate-200/80 bg-white/75">
        <div className="border-b border-slate-200/90 bg-slate-50/50 px-5 py-3 text-sm font-medium text-slate-700">
          本组资产一览 · {activeGroup ?? "—"}
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/90 bg-slate-50/80 text-slate-500">
            <tr>
              <th className="px-5 py-3.5 font-medium">维度</th>
              <th className="px-5 py-3.5 font-medium">覆盖课节数</th>
              <th className="px-5 py-3.5 font-medium">条目数</th>
            </tr>
          </thead>
          <tbody>
            {filteredCoverage.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-5 py-8 text-center text-slate-500">
                  当前分组下暂无指标
                </td>
              </tr>
            ) : null}
            {filteredCoverage.map((d) => (
              <tr
                key={d.dimension_id}
                className="border-b border-slate-100/90 transition-colors hover:bg-slate-50/60"
              >
                <td className="px-5 py-3">
                  <span className="font-mono font-medium text-indigo-600">{d.code}</span>{" "}
                  <span className="text-slate-700">{d.name}</span>
                </td>
                <td className="px-5 py-3 tabular-nums text-slate-600">{d.lessons_with_standard}</td>
                <td className="px-5 py-3 tabular-nums text-slate-600">{d.standard_item_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 将某评测模式下的样本量与均值格式化为表格单元格文案。
 */
function formatModeCell(block: EvalModeBlock | undefined, kind: "f1" | "exact" | "score"): string {
  if (!block || block.n === 0) return "—";
  if (kind === "f1" && block.avg_f1 != null) return `n=${block.n} · ${block.avg_f1}`;
  if (kind === "exact" && block.avg_exact_rate != null) return `n=${block.n} · ${block.avg_exact_rate}`;
  if (kind === "score" && block.avg_score != null) return `n=${block.n} · ${block.avg_score}`;
  return "—";
}

function Kpi({
  title,
  value,
  hint,
  tint,
}: {
  title: string;
  value: number;
  hint: string;
  tint: string;
}) {
  return (
    <div
      className={`rounded-[1.75rem] border p-5 shadow-[0_8px_28px_rgba(15,23,42,0.04)] transition-transform hover:-translate-y-0.5 ${tint}`}
    >
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div className="text-3xl font-bold tabular-nums tracking-tight text-slate-800">{value}</div>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-white/70 px-2 py-0.5 text-xs font-medium text-emerald-600 shadow-sm">
          <TrendingUp className="h-3 w-3" strokeWidth={2.5} aria-hidden />
          {hint}
        </span>
      </div>
    </div>
  );
}
