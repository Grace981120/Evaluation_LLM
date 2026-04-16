import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { formatModeCell } from "./dashboardUtils";
import type { ChartDatum, DashboardTourSlice } from "./types";
import {
  AppSlide,
  BORDER,
  FONT,
  GhostBtn,
  GLASS_ITEM,
  GlassMain,
  MUTED,
  SHADOW_SOFT,
  Sidebar,
  SURFACE,
} from "./remotionChrome";

/** 与 Dashboard.tsx kpiTints 一致 */
const KPI_TINTS = [
  { bg: "#f0e8ff", border: "#e9ddfd" },
  { bg: "#fff8e8", border: "#fdecc8" },
  { bg: "#e8f2ff", border: "#d4e5fc" },
  { bg: "#e8eef5", border: "#dce4ee" },
] as const;

/**
 * ComposedChart 示意：柱 items #bfdbfe，折线 lessons #1e3a8a。
 */
const StandardCoverageChart: React.FC<{ frame: number; chartData: ChartDatum[] }> = ({
  frame,
  chartData,
}) => {
  const w = 520;
  const h = 180;
  const padL = 36;
  const padB = 28;
  const n = chartData.length;
  const chartW = w - padL - 12;
  const chartH = h - padB - 16;
  const maxV = Math.max(
    1,
    ...chartData.flatMap((d) => [d.items, d.lessons]),
    1,
  );
  const bw = n > 0 ? chartW / n - 10 : 0;
  const xCenter = (i: number) => padL + (i + 0.5) * (n > 0 ? chartW / n : 0);

  if (n === 0) {
    return (
      <div
        style={{
          height: h,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 12,
          border: "1px dashed #e2e8f0",
          color: MUTED,
          fontSize: 13,
        }}
      >
        暂无图表数据
      </div>
    );
  }

  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      <line x1={padL} y1={h - padB} x2={w - 8} y2={h - padB} stroke="#e2e8f0" strokeWidth={1} />
      {chartData.map((d, i) => {
        const barH = interpolate(frame, [18 + i * 4, 42 + i * 4], [0, (d.items / maxV) * chartH], {
          extrapolateRight: "clamp",
        });
        const x = xCenter(i) - bw / 2;
        const y = h - padB - barH;
        return (
          <rect
            key={d.name}
            x={x}
            y={y}
            width={bw}
            height={Math.max(barH, 0)}
            fill="#bfdbfe"
            rx={10}
            ry={10}
          />
        );
      })}
      <polyline
        fill="none"
        stroke="#1e3a8a"
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={chartData
          .map((d, i) => {
            const ly = interpolate(
              frame,
              [28 + i * 5, 52 + i * 5],
              [h - padB, h - padB - (d.lessons / maxV) * chartH],
              { extrapolateRight: "clamp" },
            );
            return `${xCenter(i)},${ly}`;
          })
          .join(" ")}
      />
      {chartData.map((d, i) => {
        const ly = interpolate(
          frame,
          [28 + i * 5, 52 + i * 5],
          [h - padB, h - padB - (d.lessons / maxV) * chartH],
          { extrapolateRight: "clamp" },
        );
        return <circle key={`d-${d.name}`} cx={xCenter(i)} cy={ly} r={3} fill="#1e3a8a" />;
      })}
      {chartData.map((d, i) => (
        <text
          key={`l-${d.name}`}
          x={xCenter(i)}
          y={h - 6}
          textAnchor="middle"
          fill="#94a3b8"
          fontSize={11}
          fontFamily={FONT}
        >
          {d.name}
        </text>
      ))}
    </svg>
  );
};

export type SceneDashboardFromDataProps = {
  dash: DashboardTourSlice;
};

/**
 * 数据看板分镜：数据来自 API / fallback，与 Dashboard.tsx 结构一致。
 */
export const SceneDashboardFromData: React.FC<SceneDashboardFromDataProps> = ({ dash }) => {
  const frame = useCurrentFrame();
  const { summary, activeGroup, primaryTabs, filteredCoverage, chartData } = dash;
  const dimCount = dash.dimCount;
  const peakLessons = dash.peakLessons;
  const totalLessonsCovered = dash.totalLessonsCovered;
  const evalProductRow = dash.evalProductRow;
  const evalDimsForGroup = dash.evalDimsForGroup.slice(0, 8);

  const kpis: {
    title: string;
    value: number;
    hint: string;
    tint: (typeof KPI_TINTS)[number];
  }[] = [
    { title: "课程", value: summary.course_count, hint: "已录入", tint: KPI_TINTS[0] },
    { title: "课节", value: summary.lesson_count, hint: "总课节", tint: KPI_TINTS[1] },
    { title: "Standard 条目", value: summary.standard_item_count, hint: "全库", tint: KPI_TINTS[2] },
    {
      title: "本组指标数",
      value: dimCount,
      hint: activeGroup ? `「${activeGroup}」` : "未选分组",
      tint: KPI_TINTS[3],
    },
  ];

  return (
    <AppSlide>
      <Sidebar activeIndex={0} />
      <GlassMain>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 22,
            flex: 1,
            minHeight: 0,
          }}
        >
          <header
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <h1
              style={{
                margin: 0,
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#1e293b",
              }}
            >
              数据看板
            </h1>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <GhostBtn label="日期" />
              <GhostBtn label="筛选" />
              <GhostBtn label="导出" />
              <span
                style={{
                  display: "inline-flex",
                  width: 40,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 9999,
                  border: "1px solid rgba(226, 232, 240, 0.9)",
                  background: "rgba(255,255,255,0.7)",
                  color: "#64748b",
                  fontSize: 14,
                }}
              >
                ◆
              </span>
            </div>
          </header>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: 16,
            }}
          >
            {kpis.map((k, i) => (
              <div
                key={k.title}
                style={{
                  borderRadius: 28,
                  border: `1px solid ${k.tint.border}`,
                  background: k.tint.bg,
                  padding: 20,
                  boxShadow: "0 8px 28px rgba(15,23,42,0.04)",
                  opacity: interpolate(frame, [4 + i * 3, 16 + i * 3], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "#64748b",
                  }}
                >
                  {k.title}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    display: "flex",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 30,
                      fontWeight: 700,
                      fontVariantNumeric: "tabular-nums",
                      color: "#1e293b",
                    }}
                  >
                    {k.value}
                  </div>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      borderRadius: 9999,
                      background: "rgba(255,255,255,0.7)",
                      padding: "2px 8px",
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#059669",
                      boxShadow: "0 1px 2px rgba(15,23,42,0.06)",
                    }}
                  >
                    ↗ {k.hint}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p
              style={{
                margin: 0,
                fontSize: 11,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "#64748b",
              }}
            >
              一级产品
            </p>
            {primaryTabs.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: MUTED }}>
                暂无已启用的评测维度，请先在「指标与提示词」中配置一级分组与指标。
              </p>
            ) : (
              <div
                role="tablist"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  borderRadius: 16,
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  background: "rgba(255,255,255,0.6)",
                  padding: 6,
                  boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
                }}
              >
                {primaryTabs.map((name, i) => {
                  const active = name === activeGroup;
                  return (
                    <button
                      key={name}
                      type="button"
                      style={{
                        cursor: "default",
                        border: "none",
                        borderRadius: 12,
                        padding: "8px 16px",
                        fontSize: 13,
                        fontWeight: 600,
                        fontFamily: FONT,
                        background: active ? "#4f46e5" : "transparent",
                        color: active ? "#fff" : "#475569",
                        boxShadow: active ? "0 1px 2px rgba(15,23,42,0.08)" : "none",
                        opacity: interpolate(frame, [20 + i * 3, 32 + i * 3], [0, 1], {
                          extrapolateRight: "clamp",
                        }),
                      }}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 2fr) minmax(0, 3fr)",
              gap: 22,
              alignItems: "stretch",
            }}
          >
            <section
              style={{
                position: "relative",
                overflow: "hidden",
                borderRadius: 28,
                border: `1px solid ${BORDER}`,
                padding: 22,
                background:
                  "linear-gradient(145deg, rgba(224, 231, 255, 0.85) 0%, rgba(254, 243, 199, 0.5) 45%, rgba(253, 230, 200, 0.65) 100%)",
                boxShadow: SHADOW_SOFT,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "#1e293b" }}>
                维度覆盖明细
              </h2>
              <p style={{ margin: "6px 0 14px", fontSize: 13, color: "#475569" }}>
                {activeGroup
                  ? `「${activeGroup}」下的指标维度 · 课节与条目`
                  : "请选择上方一级产品"}
              </p>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", maxHeight: 200, overflow: "hidden" }}>
                {filteredCoverage.length === 0 ? (
                  <li
                    style={{
                      borderRadius: 12,
                      border: "1px dashed #e2e8f0",
                      padding: "24px 16px",
                      textAlign: "center",
                      fontSize: 13,
                      color: MUTED,
                    }}
                  >
                    当前分组下暂无指标维度
                  </li>
                ) : null}
                {filteredCoverage.map((d, i) => (
                  <li
                    key={d.dimension_id}
                    style={{
                      marginBottom: 10,
                      borderRadius: 16,
                      border: "1px solid rgba(255,255,255,0.55)",
                      background: GLASS_ITEM,
                      padding: "12px 14px",
                      boxShadow: "0 4px 20px rgba(15,23,42,0.04)",
                      opacity: interpolate(frame, [26 + i * 3, 38 + i * 3], [0, 1], {
                        extrapolateRight: "clamp",
                      }),
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "ui-monospace, monospace",
                        fontSize: 13,
                        fontWeight: 600,
                        color: "#4f46e5",
                      }}
                    >
                      {d.code}
                    </span>
                    <div style={{ fontWeight: 600, fontSize: 14, color: "#1e293b" }}>{d.name}</div>
                    <div style={{ marginTop: 4, fontSize: 11, color: "#64748b" }}>
                      覆盖课节 {d.lessons_with_standard} · 条目 {d.standard_item_count}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section
              style={{
                borderRadius: 28,
                border: "1px solid rgba(226, 232, 240, 0.8)",
                background: "rgba(255,255,255,0.9)",
                padding: 22,
                boxShadow: "0 12px 48px rgba(15,23,42,0.07)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "flex-end",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "#1e293b" }}>
                    本组各指标 Standard 覆盖
                  </h2>
                  <p style={{ margin: "6px 0 0", fontSize: 13, color: "#64748b" }}>
                    柱状为条目数，折线为覆盖课节数
                  </p>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <span
                    style={{
                      borderRadius: 9999,
                      border: "1px solid #e0e7ff",
                      background: "rgba(238, 242, 255, 0.9)",
                      padding: "4px 10px",
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#4338ca",
                    }}
                  >
                    峰值课节 {peakLessons}
                  </span>
                  <span
                    style={{
                      borderRadius: 9999,
                      border: "1px solid rgba(226, 232, 240, 0.9)",
                      background: "#f8fafc",
                      padding: "4px 10px",
                      fontSize: 11,
                      fontWeight: 600,
                      color: "#475569",
                    }}
                  >
                    合计覆盖 {totalLessonsCovered}
                  </span>
                </div>
              </div>
              <StandardCoverageChart frame={frame} chartData={chartData} />
            </section>
          </div>

          <section
            style={{
              borderRadius: 28,
              border: `1px solid ${BORDER}`,
              background: SURFACE,
              padding: 22,
              boxShadow: SHADOW_SOFT,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: "#1e293b" }}>
              评测质量（已完成 Run）
            </h2>
            <p style={{ margin: "8px 0 12px", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
              展示当前所选一级产品「{activeGroup || "—"}」的汇总与各指标；默认仅含未使用选手提示词覆盖、且预测绑定当前激活提示词版本的样本。
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13, color: "#334155" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 4,
                    border: "1px solid #94a3b8",
                    background: "#fff",
                  }}
                />
                排除自定义选手/评分 Prompt
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 4,
                    border: "1px solid #94a3b8",
                    background: "#fff",
                  }}
                />
                仅当前激活提示词版本
              </label>
            </div>
            <div
              style={{
                marginTop: 14,
                overflow: "hidden",
                borderRadius: 16,
                border: "1px solid rgba(226, 232, 240, 0.8)",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                <thead style={{ background: "rgba(248, 250, 252, 0.9)", color: "#64748b" }}>
                  <tr>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>当前产品</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>AI教评评测 (F1)</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>精准匹配 (一致率)</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>大模型评分 (均分)</th>
                  </tr>
                </thead>
                <tbody>
                  {!evalProductRow ? (
                    <tr>
                      <td colSpan={4} style={{ padding: "16px 14px", textAlign: "center", color: MUTED }}>
                        {activeGroup
                          ? "该产品分组下暂无符合筛选条件的已完成预测"
                          : "请选择一级产品"}
                      </td>
                    </tr>
                  ) : (
                    <tr style={{ borderTop: "1px solid rgba(241, 245, 249, 0.95)" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "#1e293b" }}>
                        {evalProductRow.group_name}
                      </td>
                      <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                        {formatModeCell(evalProductRow.modes.teaching, "f1")}
                      </td>
                      <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                        {formatModeCell(evalProductRow.modes.gold_match, "exact")}
                      </td>
                      <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                        {formatModeCell(evalProductRow.modes.score_llm, "score")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <h3 style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: "#334155" }}>
              本组各指标维度明细
            </h3>
            <div
              style={{
                overflow: "hidden",
                borderRadius: 16,
                border: "1px solid rgba(226, 232, 240, 0.8)",
              }}
            >
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                <thead style={{ background: "rgba(248, 250, 252, 0.9)", color: "#64748b" }}>
                  <tr>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>指标</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>教评 F1</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>全文一致率</th>
                    <th style={{ padding: "10px 14px", fontWeight: 600 }}>评分均分</th>
                  </tr>
                </thead>
                <tbody>
                  {evalDimsForGroup.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: "16px 14px", textAlign: "center", color: MUTED }}>
                        本组暂无评测数据
                      </td>
                    </tr>
                  ) : (
                    evalDimsForGroup.map((d) => (
                      <tr
                        key={d.dimension_id}
                        style={{ borderTop: "1px solid rgba(241, 245, 249, 0.95)" }}
                      >
                        <td style={{ padding: "10px 14px" }}>
                          <span style={{ fontFamily: "ui-monospace, monospace", color: "#4f46e5" }}>
                            {d.code}
                          </span>{" "}
                          <span style={{ color: "#1e293b" }}>{d.name}</span>
                        </td>
                        <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                          {formatModeCell(d.modes.teaching, "f1")}
                        </td>
                        <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                          {formatModeCell(d.modes.gold_match, "exact")}
                        </td>
                        <td style={{ padding: "10px 14px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                          {formatModeCell(d.modes.score_llm, "score")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div
            style={{
              overflow: "hidden",
              borderRadius: 28,
              border: "1px solid rgba(226, 232, 240, 0.8)",
              background: "rgba(255,255,255,0.75)",
              boxShadow: SHADOW_SOFT,
            }}
          >
            <div
              style={{
                borderBottom: "1px solid rgba(226, 232, 240, 0.9)",
                background: "rgba(248, 250, 252, 0.5)",
                padding: "12px 20px",
                fontSize: 13,
                fontWeight: 600,
                color: "#334155",
              }}
            >
              本组资产一览 · {activeGroup || "—"}
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
              <thead style={{ background: "rgba(248, 250, 252, 0.85)", color: "#64748b" }}>
                <tr>
                  <th style={{ padding: "12px 20px", fontWeight: 600 }}>维度</th>
                  <th style={{ padding: "12px 20px", fontWeight: 600 }}>覆盖课节数</th>
                  <th style={{ padding: "12px 20px", fontWeight: 600 }}>条目数</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoverage.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ padding: "20px", textAlign: "center", color: MUTED }}>
                      当前分组下暂无指标
                    </td>
                  </tr>
                ) : (
                  filteredCoverage.map((d) => (
                    <tr
                      key={d.dimension_id}
                      style={{ borderTop: "1px solid rgba(241, 245, 249, 0.95)" }}
                    >
                      <td style={{ padding: "10px 20px" }}>
                        <span
                          style={{ fontFamily: "ui-monospace, monospace", fontWeight: 600, color: "#4f46e5" }}
                        >
                          {d.code}
                        </span>{" "}
                        <span style={{ color: "#334155" }}>{d.name}</span>
                      </td>
                      <td style={{ padding: "10px 20px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                        {d.lessons_with_standard}
                      </td>
                      <td style={{ padding: "10px 20px", fontVariantNumeric: "tabular-nums", color: "#475569" }}>
                        {d.standard_item_count}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};
