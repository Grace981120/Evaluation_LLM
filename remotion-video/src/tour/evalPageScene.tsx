import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import type { EvalPageTourSlice, EvalRunRow } from "./types";
import {
  ACCENT,
  AppSlide,
  BORDER,
  BTN_GRADIENT,
  FONT,
  GlassMain,
  MUTED,
  SHADOW_BTN,
  SHADOW_CARD,
  SHADOW_SOFT,
  Sidebar,
  SLATE_400,
  SURFACE,
  TEXT,
} from "./remotionChrome";

const EVAL_MODES = [
  { value: "teaching", label: "AI教评评测" },
  { value: "gold_match", label: "精准匹配标准答案" },
  { value: "score_llm", label: "大模型评分" },
] as const;

const inputApp: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  borderRadius: 16,
  border: "1px solid rgba(148, 163, 184, 0.5)",
  background: "rgba(255, 255, 255, 0.85)",
  padding: "8px 12px",
  fontSize: 13,
  color: TEXT,
  fontFamily: FONT,
  outline: "none",
};

/**
 * 与 EvalPage 列表行底部文案一致。
 */
function formatRunMeta(r: EvalRunRow): string {
  const base = `${r.model_name} · ${r.eval_mode ?? "teaching"}`;
  if (r.eval_mode === "score_llm") {
    const v = (r.aggregated_metrics as { avg_total_score?: number } | null)?.avg_total_score;
    return `${base} · 平均分 ${v ?? "—"}`;
  }
  if (r.eval_mode === "gold_match") {
    const v = (r.aggregated_metrics as { exact_match_rate?: number } | null)?.exact_match_rate;
    return `${base} · 全文一致率 ${v ?? "—"}`;
  }
  const f1 = (r.aggregated_metrics as { f1?: number } | null)?.f1;
  return `${base} · F1: ${f1 ?? "—"}`;
}

export type SceneEvalFromDataProps = {
  page: EvalPageTourSlice;
};

/**
 * 大模型评测分镜：布局与 frontend/src/pages/EvalPage.tsx 一致，数据来自 API。
 */
export const SceneEvalFromData: React.FC<SceneEvalFromDataProps> = ({ page }) => {
  const frame = useCurrentFrame();
  const lessonsShow = page.lessons.slice(0, 10);

  return (
    <AppSlide>
      <Sidebar activeIndex={3} />
      <GlassMain>
        <h1
          style={{
            margin: "0 0 20px",
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: "#1e293b",
          }}
        >
          大模型评测
        </h1>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 22,
            flex: 1,
            minHeight: 0,
            alignItems: "start",
          }}
        >
          {/* 左：新建 Run */}
          <div
            style={{
              borderRadius: 28,
              border: `1px solid ${BORDER}`,
              background: SURFACE,
              padding: 22,
              boxShadow: SHADOW_SOFT,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#1e293b" }}>新建评测 Run</h2>
            <div>
              <div style={{ ...inputApp, opacity: 0.95 }}>{page.runName}</div>
            </div>

            <div>
              <div style={{ marginBottom: 8, fontSize: 13, fontWeight: 600, color: "#334155" }}>评测模式</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {EVAL_MODES.map((m, i) => {
                  const sel = m.value === "teaching";
                  return (
                    <div
                      key={m.value}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        borderRadius: 16,
                        border: sel ? "1px solid rgba(165, 180, 252, 0.9)" : "1px solid rgba(226, 232, 240, 0.85)",
                        background: sel ? "rgba(238, 242, 255, 0.8)" : "rgba(255,255,255,0.6)",
                        padding: 12,
                        opacity: interpolate(frame, [8 + i * 6, 22 + i * 6], [0, 1], {
                          extrapolateRight: "clamp",
                        }),
                      }}
                    >
                      <div
                        style={{
                          width: 16,
                          height: 16,
                          marginTop: 3,
                          borderRadius: 999,
                          border: `2px solid ${sel ? ACCENT : SLATE_400}`,
                          background: sel ? ACCENT : "transparent",
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontWeight: 600, fontSize: 14, color: "#1e293b" }}>{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 600, color: MUTED }}>
                选手提示词覆盖（可选）
              </div>
              <div
                style={{
                  ...inputApp,
                  minHeight: 72,
                  resize: "none" as const,
                  color: MUTED,
                  fontSize: 11,
                  fontFamily: "ui-monospace, monospace",
                }}
              >
                留空则使用各指标「提示词」页已激活版本…
              </div>
            </div>

            <div>
              <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 600, color: MUTED }}>
                自定义课堂文本（prompt_user，覆盖课节 ASR；Standard 源时勿依赖此项代替 Standard）
              </div>
              <div style={{ ...inputApp, height: 72, fontSize: 13, color: MUTED }}>可选：无 ASR 或需覆盖时使用</div>
            </div>

            <div>
              <div style={{ marginBottom: 6, fontSize: 11, color: MUTED }}>
                课节（评分与 Standard 源可无 ASR；教评与 ASR 源需 ASR 或填写上方覆盖）
              </div>
              <div
                style={{
                  maxHeight: 120,
                  overflow: "hidden",
                  borderRadius: 16,
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  background: "rgba(255,255,255,0.6)",
                  padding: 8,
                }}
              >
                {lessonsShow.length === 0 ? (
                  <p style={{ margin: 8, fontSize: 12, color: MUTED }}>暂无课节</p>
                ) : (
                  lessonsShow.map((l, i) => {
                    const checked = page.demoSelectedLessonIds.includes(l.id);
                    return (
                      <div
                        key={l.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          fontSize: 12,
                          padding: "4px 4px",
                          opacity: interpolate(frame, [20 + i * 2, 32 + i * 2], [0, 1], {
                            extrapolateRight: "clamp",
                          }),
                        }}
                      >
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 4,
                            border: "1px solid #94a3b8",
                            background: checked ? ACCENT : "#fff",
                          }}
                        />
                        <span style={{ color: TEXT, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {(l.course_name ? `${l.course_name} / ` : "") + l.label}
                        </span>
                        <span style={{ color: MUTED, flexShrink: 0 }}>#{l.id}</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <div style={{ marginBottom: 6, fontSize: 11, color: MUTED }}>指标（对应提示词页已激活版本）</div>
              <div
                style={{
                  maxHeight: 140,
                  overflow: "hidden",
                  borderRadius: 16,
                  border: "1px solid rgba(226, 232, 240, 0.8)",
                  background: "rgba(255,255,255,0.6)",
                  padding: 8,
                }}
              >
                {page.dimsByGroup.length === 0 ? (
                  <p style={{ margin: 8, fontSize: 12, color: MUTED }}>暂无指标</p>
                ) : (
                  page.dimsByGroup.slice(0, 3).map(([gname, list]) => (
                    <div key={gname} style={{ marginBottom: 8 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: MUTED, padding: "0 4px 4px" }}>{gname}</div>
                      <div style={{ paddingLeft: 4 }}>
                        {list.slice(0, 6).map((d) => {
                          const checked = page.demoSelectedDimIds.includes(d.id);
                          return (
                            <div
                              key={d.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                fontSize: 12,
                                padding: "3px 0",
                              }}
                            >
                              <span
                                style={{
                                  width: 14,
                                  height: 14,
                                  borderRadius: 4,
                                  border: "1px solid #94a3b8",
                                  background: checked ? ACCENT : "#fff",
                                }}
                              />
                              <span style={{ fontFamily: "ui-monospace, monospace", color: "#4f46e5" }}>{d.code}</span>
                              <span style={{ color: TEXT }}>{d.name}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div
              style={{
                borderRadius: 9999,
                padding: "12px 20px",
                textAlign: "center",
                fontWeight: 600,
                fontSize: 14,
                color: "#fff",
                background: BTN_GRADIENT,
                boxShadow: SHADOW_BTN,
              }}
            >
              启动后台批量评测
            </div>
          </div>

          {/* 右：CSV + 记录 */}
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div
              style={{
                borderRadius: 28,
                border: `1px solid ${BORDER}`,
                background: SURFACE,
                padding: 22,
                boxShadow: SHADOW_SOFT,
              }}
            >
              <h2 style={{ margin: "0 0 14px", fontSize: 18, fontWeight: 600, color: "#1e293b" }}>
                CSV / Excel 另存为 CSV 导入
              </h2>
              <div style={{ marginBottom: 10 }}>
                <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 600, color: MUTED }}>导入时的评测模式</div>
                <div style={inputApp}>评分模式</div>
              </div>
              <div
                style={{
                  display: "inline-flex",
                  marginBottom: 12,
                  borderRadius: 9999,
                  border: "1px solid rgba(226, 232, 240, 0.9)",
                  background: "rgba(255,255,255,0.7)",
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 500,
                  color: "#475569",
                }}
              >
                下载 CSV 模版
              </div>
              <div style={{ fontSize: 12, color: MUTED, marginBottom: 12 }}>未选择文件</div>
              <div
                style={{
                  borderRadius: 9999,
                  padding: "12px 20px",
                  textAlign: "center",
                  fontWeight: 600,
                  fontSize: 14,
                  color: "#fff",
                  background: BTN_GRADIENT,
                  boxShadow: SHADOW_BTN,
                }}
              >
                上传并创建 Run
              </div>
            </div>

            <div
              style={{
                borderRadius: 28,
                border: `1px solid ${BORDER}`,
                background: SURFACE,
                padding: 22,
                boxShadow: SHADOW_CARD,
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
              }}
            >
              <h2 style={{ margin: "0 0 12px", fontSize: 18, fontWeight: 600, color: "#1e293b" }}>评测记录</h2>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", maxHeight: 320, overflow: "hidden" }}>
                {page.runs.length === 0 ? (
                  <li style={{ fontSize: 13, color: MUTED }}>暂无 Run</li>
                ) : (
                  page.runs.map((r, i) => {
                    const partial = r.status === "completed_with_errors";
                    const hint =
                      r.failure_hint && r.failure_hint.length > 200
                        ? `${r.failure_hint.slice(0, 200)}…`
                        : r.failure_hint;
                    return (
                      <li
                        key={r.id}
                        style={{
                          marginBottom: 10,
                          borderRadius: 16,
                          border: "1px solid rgba(226, 232, 240, 0.85)",
                          background: "rgba(255,255,255,0.7)",
                          padding: 12,
                          boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
                          opacity: interpolate(frame, [14 + i * 3, 26 + i * 3], [0, 1], {
                            extrapolateRight: "clamp",
                          }),
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                          <span style={{ fontWeight: 600, fontSize: 13, color: "#4f46e5" }}>
                            Run #{r.id} {r.name}
                          </span>
                          <span
                            style={{
                              flexShrink: 0,
                              borderRadius: 9999,
                              border: partial ? "1px solid #fde68a" : "1px solid rgba(226, 232, 240, 0.9)",
                              background: partial ? "#fffbeb" : "rgba(248,250,252,0.95)",
                              padding: "2px 10px",
                              fontSize: 11,
                              fontWeight: 600,
                              color: partial ? "#78350f" : "#475569",
                            }}
                          >
                            {partial ? "部分失败" : r.status}
                          </span>
                        </div>
                        {partial && (
                          <div style={{ marginTop: 6, fontSize: 10, color: "#92400e", lineHeight: 1.4 }}>
                            {hint ? (
                              <p
                                style={{
                                  margin: "0 0 6px",
                                  padding: "6px 8px",
                                  borderRadius: 8,
                                  border: "1px solid rgba(253, 230, 138, 0.8)",
                                  background: "rgba(255, 251, 235, 0.9)",
                                }}
                              >
                                {hint}
                              </p>
                            ) : null}
                            <p style={{ margin: 0 }}>
                              完整说明与重试请<strong>进入 Run 详情</strong>。
                            </p>
                          </div>
                        )}
                        <div style={{ marginTop: 6, fontSize: 11, color: MUTED }}>{formatRunMeta(r)}</div>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};
