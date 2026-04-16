import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { EvalRunRow } from "./types";
import {
  ACCENT,
  AppSlide,
  BORDER,
  BTN_GRADIENT,
  Chip,
  FONT,
  GlassMain,
  INDIGO_700,
  LOGO_GRADIENT,
  MUTED,
  pageBackgroundStyle,
  SHADOW_BTN,
  SHADOW_SOFT,
  Sidebar,
  SLATE_800,
  TEXT,
} from "./remotionChrome";

/** 分镜：课程 · 数据导入（与线上一致） */
export const SceneImport: React.FC = () => {
  const frame = useCurrentFrame();
  const cards = [
    { title: "文件导入", hint: "批量上传 · 冲突合并", icon: "A" },
    { title: "ASR 文本", hint: "粘贴全文 · 自动建课节", icon: "B" },
    { title: "Standard JSON", hint: "结构化要点 · 校验", icon: "{}" },
  ];

  return (
    <AppSlide>
      <Sidebar activeIndex={1} />
      <GlassMain>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}>
          <header
            style={{
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", color: "#1e293b" }}>
              课程
            </h1>
            <nav style={{ display: "flex", flexWrap: "wrap", gap: 8 }} aria-label="课程子导航">
              <span
                style={{
                  borderRadius: 9999,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#64748b",
                  background: "transparent",
                }}
              >
                课程列表
              </span>
              <span
                style={{
                  borderRadius: 9999,
                  padding: "8px 16px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#fff",
                  background: SLATE_800,
                  boxShadow: "0 4px 14px rgba(30,41,59,0.15)",
                }}
              >
                数据导入
              </span>
            </nav>
          </header>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Chip label="冲突：按维度替换 standard" tone="primary" />
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 18,
              flex: 1,
            }}
          >
            {cards.map((c, i) => (
              <div
                key={c.title}
                style={{
                  background: "rgba(255,255,255,0.92)",
                  borderRadius: 20,
                  border: `1px solid ${BORDER}`,
                  padding: 26,
                  boxShadow: SHADOW_SOFT,
                  opacity: interpolate(frame, [6 + i * 8, 22 + i * 8], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                  transform: `translateY(${interpolate(frame, [6 + i * 8, 26 + i * 8], [24, 0], { extrapolateRight: "clamp" })}px)`,
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: "rgba(99, 102, 241, 0.12)",
                    color: ACCENT,
                    fontWeight: 800,
                    fontSize: 18,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 12,
                  }}
                >
                  {c.icon}
                </div>
                <div style={{ fontSize: 20, fontWeight: 700, color: TEXT }}>{c.title}</div>
                <div style={{ fontSize: 14, color: MUTED, marginTop: 8 }}>{c.hint}</div>
              </div>
            ))}
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};

/** 分镜：课节工作台 · 标准答案示意 */
export const SceneLesson: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AppSlide>
      <Sidebar activeIndex={1} />
      <GlassMain>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: TEXT }}>课节工作台 · B33 跨学科联系</h1>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, flex: 1 }}>
            {[
              { title: "ASR 原文", lines: ["[02:37] …新闻从业者素养…", "[03:11] …历史与叙事…"] },
              {
                title: "标准答案",
                lines: ["#23 学科交叉 · 依据 [06:37]", "#24 价值引导 · 依据 [15:51]"],
              },
            ].map((col, ci) => (
              <div
                key={col.title}
                style={{
                  background: "rgba(255,255,255,0.62)",
                  borderRadius: 20,
                  border: "1px solid rgba(255,255,255,0.55)",
                  padding: 20,
                  boxShadow: "0 4px 20px rgba(15,23,42,0.04)",
                  opacity: interpolate(frame, [8 + ci * 10, 26 + ci * 10], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                }}
              >
                <div style={{ fontWeight: 600, color: TEXT, marginBottom: 14 }}>{col.title}</div>
                {col.lines.map((line, li) => (
                  <div
                    key={line}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 16,
                      background: "rgba(255,255,255,0.85)",
                      marginBottom: 10,
                      fontSize: 13,
                      color: TEXT,
                      border: "1px solid rgba(226, 232, 240, 0.9)",
                      opacity: interpolate(
                        frame,
                        [18 + ci * 12 + li * 8, 34 + ci * 12 + li * 8],
                        [0, 1],
                        { extrapolateRight: "clamp" },
                      ),
                    }}
                  >
                    {line}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};

/** 分镜：提示词（两级架构示意） */
export const ScenePrompts: React.FC = () => {
  const frame = useCurrentFrame();
  const cols = [
    { title: "一级 · 产品", items: ["AI 教评", "师范生", "AI 学伴"], hi: 0 },
    { title: "二级 · 指标", items: ["B32 学科历史", "B33 跨学科", "B34 前沿"], hi: 1 },
    { title: "提示词版本", items: ["250221 · active", "240915", "231201"], hi: 0 },
  ];

  return (
    <AppSlide>
      <Sidebar activeIndex={2} />
      <GlassMain>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#1e293b",
            }}
          >
            提示词
          </h1>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, flex: 1 }}>
            {cols.map((col, ci) => (
              <div
                key={col.title}
                style={{
                  background: "rgba(255,255,255,0.88)",
                  borderRadius: 20,
                  border: `1px solid ${BORDER}`,
                  padding: 16,
                  boxShadow: SHADOW_SOFT,
                  opacity: interpolate(frame, [6 + ci * 8, 24 + ci * 8], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                }}
              >
                <div style={{ fontSize: 12, color: MUTED, marginBottom: 10 }}>{col.title}</div>
                {col.items.map((it, ii) => {
                  const on = ii === col.hi;
                  return (
                    <div
                      key={it}
                      style={{
                        padding: "11px 13px",
                        borderRadius: 14,
                        marginBottom: 8,
                        fontSize: 14,
                        fontWeight: on ? 600 : 500,
                        color: on ? INDIGO_700 : TEXT,
                        background: on ? "rgba(99, 102, 241, 0.1)" : "rgba(248,250,252,0.9)",
                        border: on
                          ? "1px solid rgba(99, 102, 241, 0.35)"
                          : "1px solid rgba(226, 232, 240, 0.9)",
                        opacity: interpolate(
                          frame,
                          [20 + ci * 10 + ii * 6, 38 + ci * 10 + ii * 6],
                          [0, 1],
                          { extrapolateRight: "clamp" },
                        ),
                      }}
                    >
                      {it}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};

export type SceneResultsProps = {
  /** 首条 Run，与列表一致；无则占位 */
  run?: EvalRunRow;
};

/** 分镜：Run 详情（标题可取自 API） */
export const SceneResults: React.FC<SceneResultsProps> = ({ run }) => {
  const frame = useCurrentFrame();
  const f1 = interpolate(frame, [15, 55], [0, 0.5], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const fmt = (x: number) => x.toFixed(2);
  const title = run != null ? `Run #${run.id} · ${run.name}` : "Run #— · 评测详情";

  return (
    <AppSlide>
      <Sidebar activeIndex={3} />
      <GlassMain>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, minHeight: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: TEXT }}>{title}</h1>
            <div style={{ display: "flex", gap: 8 }}>
              <span
                style={{
                  borderRadius: 9999,
                  padding: "6px 14px",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#fff",
                  background: BTN_GRADIENT,
                  boxShadow: SHADOW_BTN,
                }}
              >
                下载 MD
              </span>
              <span
                style={{
                  borderRadius: 9999,
                  padding: "6px 14px",
                  fontSize: 12,
                  fontWeight: 600,
                  border: "1px solid rgba(226, 232, 240, 0.95)",
                  background: "rgba(255,255,255,0.85)",
                  color: MUTED,
                }}
              >
                下载 PDF
              </span>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
            {[
              { k: "Precision", v: "1.00" },
              {
                k: "Recall",
                v: fmt(interpolate(frame, [12, 45], [0, 0.33], { extrapolateRight: "clamp" })),
              },
              { k: "F1", v: fmt(f1) },
            ].map((m, i) => (
              <div
                key={m.k}
                style={{
                  background: "rgba(255,255,255,0.9)",
                  borderRadius: 16,
                  padding: "14px 18px",
                  border: `1px solid ${BORDER}`,
                  boxShadow: SHADOW_SOFT,
                  opacity: interpolate(frame, [6 + i * 5, 20 + i * 5], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                }}
              >
                <div style={{ fontSize: 11, color: MUTED, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  {m.k}
                </div>
                <div
                  style={{
                    fontSize: 28,
                    fontWeight: 600,
                    color: TEXT,
                    fontVariantNumeric: "tabular-nums",
                    marginTop: 4,
                  }}
                >
                  {m.v}
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              flex: 1,
              background: "rgba(255,255,255,0.88)",
              borderRadius: 20,
              border: `1px solid ${BORDER}`,
              padding: 16,
              overflow: "hidden",
            }}
          >
            <div style={{ fontWeight: 600, color: TEXT, marginBottom: 12 }}>匹配明细 · 人工终裁</div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 100px 72px",
                gap: 8,
                fontSize: 11,
                color: MUTED,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: 8,
              }}
            >
              <span>标准要点</span>
              <span>模型 keypoints</span>
              <span>自动</span>
              <span>终裁</span>
            </div>
            {[
              { a: "Gold #23", b: "Pred · title 对齐", tag: "full", ok: true },
              { a: "Gold #24", b: "Pred · 部分覆盖", tag: "miss", ok: false },
            ].map((row, i) => (
              <div
                key={row.a}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 100px 72px",
                  gap: 8,
                  alignItems: "center",
                  padding: "10px 0",
                  borderTop: "1px solid rgba(226, 232, 240, 0.9)",
                  opacity: interpolate(frame, [35 + i * 12, 52 + i * 12], [0, 1], {
                    extrapolateRight: "clamp",
                  }),
                }}
              >
                <span style={{ color: INDIGO_700, fontSize: 13, fontWeight: 600 }}>{row.a}</span>
                <span style={{ color: TEXT, fontSize: 13 }}>{row.b}</span>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 600,
                    background: row.ok ? "rgba(167, 243, 208, 0.45)" : "rgba(241, 245, 249, 0.95)",
                    color: row.ok ? "#047857" : MUTED,
                    width: "fit-content",
                  }}
                >
                  {row.tag}
                </span>
                <span style={{ color: ACCENT, fontWeight: 600, fontSize: 13 }}>确认</span>
              </div>
            ))}
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};

/** 分镜：报告导出 */
export const SceneExport: React.FC = () => {
  const frame = useCurrentFrame();
  const pulse = 1 + 0.04 * Math.sin(frame / 10);

  return (
    <AppSlide>
      <Sidebar activeIndex={3} />
      <GlassMain>
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <h1 style={{ margin: "0 0 24px", fontSize: 28, fontWeight: 700, color: TEXT }}>评测报告导出</h1>
            <div style={{ display: "flex", gap: 24, justifyContent: "center" }}>
              {[
                { label: "Markdown", sub: ".md" },
                { label: "PDF", sub: ".pdf" },
              ].map((b, i) => (
                <div
                  key={b.label}
                  style={{
                    width: 280,
                    padding: "32px 24px",
                    borderRadius: 24,
                    background: i === 0 ? BTN_GRADIENT : "rgba(255,255,255,0.95)",
                    color: i === 0 ? "#fff" : TEXT,
                    border: i === 0 ? "none" : `1px solid ${BORDER}`,
                    boxShadow: i === 0 ? SHADOW_BTN : SHADOW_SOFT,
                    transform: `scale(${i === 1 ? pulse : 1})`,
                    opacity: interpolate(frame, [10 + i * 12, 28 + i * 12], [0, 1], {
                      extrapolateRight: "clamp",
                    }),
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 700 }}>{b.label}</div>
                  <div style={{ fontSize: 14, marginTop: 8, opacity: i === 0 ? 0.92 : 0.7 }}>{b.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </GlassMain>
    </AppSlide>
  );
};

/** 分镜：品牌收尾（无额外字幕条） */
export const SceneValue: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = spring({ frame, fps, config: { damping: 14 } });

  return (
    <AbsoluteFill
      style={{
        ...pageBackgroundStyle,
        justifyContent: "center",
        alignItems: "center",
        fontFamily: FONT,
      }}
    >
      <div
        style={{
          width: 120,
          height: 120,
          borderRadius: 32,
          background: LOGO_GRADIENT,
          boxShadow: "0 24px 60px rgba(99, 102, 241, 0.35)",
          transform: `scale(${0.85 + scale * 0.15})`,
          opacity: interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" }),
        }}
      />
    </AbsoluteFill>
  );
};
