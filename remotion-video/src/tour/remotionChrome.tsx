import React from "react";
import { AbsoluteFill } from "remotion";
import {
  Beaker,
  BookOpen,
  FlaskConical,
  LayoutDashboard,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

/** 与 frontend/src/index.css、Layout.tsx 对齐 */
export const FONT =
  '"Inter", ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export const BG_PAGE = "#f3f4f9";
export const TEXT = "#1e293b";
export const MUTED = "#64748b";
export const BORDER = "rgba(148, 163, 184, 0.45)";
export const ACCENT = "#6366f1";
export const SURFACE = "rgba(255, 255, 255, 0.72)";
export const GLASS_ITEM = "rgba(255, 255, 255, 0.62)";
export const SLATE_800 = "#1e293b";
export const SLATE_400 = "#94a3b8";
export const SHADOW_SOFT = "0 12px 40px rgba(15, 23, 42, 0.06)";
export const SHADOW_CARD = "0 8px 32px rgba(99, 102, 241, 0.08)";
export const SHADOW_BTN = "0 6px 24px rgba(99, 102, 241, 0.28)";
export const BTN_GRADIENT = "linear-gradient(135deg, #818cf8, #a78bfa)";
export const LOGO_GRADIENT = "linear-gradient(to bottom right, #818cf8, #a78bfa)";
export const INDIGO_700 = "#4338ca";

/** 与 Layout.tsx 中 aside 上主导航顺序一致：0 看板 · 1 课程 · 2 提示词 · 3 评测 */
const SIDEBAR_NAV: { label: string; Icon: LucideIcon }[] = [
  { label: "数据看板", Icon: LayoutDashboard },
  { label: "课程", Icon: BookOpen },
  { label: "提示词", Icon: Sparkles },
  { label: "评测", Icon: FlaskConical },
];

const ICON_STROKE = 1.75;
const ICON_PX = 20;

export const pageBackgroundStyle: React.CSSProperties = {
  backgroundColor: BG_PAGE,
  backgroundImage: [
    "radial-gradient(900px 500px at 8% 0%, rgba(199, 210, 254, 0.45), transparent)",
    "radial-gradient(700px 400px at 92% 10%, rgba(253, 224, 200, 0.35), transparent)",
    "radial-gradient(600px 500px at 50% 100%, rgba(221, 214, 254, 0.3), transparent)",
  ].join(", "),
};

type AppSlideProps = {
  children: React.ReactNode;
};

/**
 * 横向壳层：与 Layout 桌面断点一致（md:gap-5 md:p-6），左侧栏 + 主区。
 */
export const AppSlide: React.FC<AppSlideProps> = ({ children }) => {
  return (
    <AbsoluteFill style={{ ...pageBackgroundStyle, fontFamily: FONT }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
          justifyContent: "flex-start",
          gap: 20,
          padding: 24,
          paddingBottom: 32,
          boxSizing: "border-box",
          width: "100%",
          height: "100%",
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

type SidebarProps = {
  /** 0 数据看板 · 1 课程 · 2 提示词 · 3 评测，与路由高亮规则一致 */
  activeIndex?: number;
};

/**
 * 左侧主导航：与 `frontend/src/Layout.tsx` 中 aside + nav 结构、尺寸与样式对齐
 *（w-[4.25rem]、rounded-[2rem]、backdrop-blur、Logo Beaker、Lucide 图标与激活态 slate-800）。
 */
export const Sidebar: React.FC<SidebarProps> = ({ activeIndex = 0 }) => {
  return (
    <aside
      style={{
        display: "flex",
        width: "4.25rem",
        flexShrink: 0,
        alignSelf: "stretch",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
        borderRadius: "2rem",
        border: "1px solid rgba(255, 255, 255, 0.6)",
        background: "rgba(255, 255, 255, 0.55)",
        boxShadow: "0 8px 40px rgba(15, 23, 42, 0.06)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        paddingTop: 24,
        paddingBottom: 24,
        paddingLeft: 0,
        paddingRight: 0,
        boxSizing: "border-box",
      }}
      aria-label="主导航"
    >
      <div
        style={{
          display: "flex",
          width: 44,
          height: 44,
          marginBottom: 16,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 16,
          background: "linear-gradient(to bottom right, #818cf8, #a78bfa)",
          color: "#fff",
          boxShadow:
            "0 10px 15px -3px rgba(0, 0, 0, 0.08), 0 4px 6px -4px rgba(0, 0, 0, 0.06), 0 10px 24px rgba(165, 180, 252, 0.4)",
        }}
      >
        <Beaker size={ICON_PX} strokeWidth={ICON_STROKE} aria-hidden />
      </div>
      <nav
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
        }}
      >
        {SIDEBAR_NAV.map(({ label, Icon }, i) => {
          const active = i === activeIndex;
          return (
            <div
              key={label}
              title={label}
              style={{
                position: "relative",
                display: "flex",
                width: 48,
                height: 48,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 16,
                cursor: "default",
                background: active ? SLATE_800 : "transparent",
                color: active ? "#fff" : SLATE_400,
                boxShadow: active
                  ? "0 4px 6px -1px rgba(15, 23, 42, 0.12), 0 2px 4px -2px rgba(15, 23, 42, 0.08)"
                  : "none",
              }}
            >
              <Icon size={ICON_PX} strokeWidth={ICON_STROKE} aria-hidden />
              <span
                style={{
                  position: "absolute",
                  width: 1,
                  height: 1,
                  padding: 0,
                  margin: -1,
                  overflow: "hidden",
                  clip: "rect(0,0,0,0)",
                  whiteSpace: "nowrap",
                  borderWidth: 0,
                }}
              >
                {label}
              </span>
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export const GhostBtn: React.FC<{ label: string }> = ({ label }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      borderRadius: 9999,
      border: "1px solid rgba(226, 232, 240, 0.9)",
      background: "rgba(255, 255, 255, 0.7)",
      padding: "8px 16px",
      fontSize: 13,
      fontWeight: 500,
      color: "#475569",
      boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
    }}
  >
    {label}
  </span>
);

/**
 * 主内容玻璃面板：对齐 `index.css` 中 `.glass-panel`（圆角 1.75rem、blur(14px)、surface、shadow-soft）。
 */
export const GlassMain: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      flex: 1,
      minWidth: 0,
      minHeight: 0,
      borderRadius: "1.75rem",
      border: `1px solid ${BORDER}`,
      background: SURFACE,
      backdropFilter: "blur(14px)",
      WebkitBackdropFilter: "blur(14px)",
      boxShadow: SHADOW_SOFT,
      padding: "24px 28px 28px",
      overflow: "auto",
      display: "flex",
      flexDirection: "column",
    }}
  >
    {children}
  </div>
);

export const Chip: React.FC<{ label: string; tone?: "primary" | "muted" }> = ({
  label,
  tone = "muted",
}) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      borderRadius: 9999,
      padding: "4px 12px",
      fontSize: 12,
      fontWeight: 600,
      border:
        tone === "primary"
          ? "1px solid rgba(99, 102, 241, 0.35)"
          : "1px solid rgba(226, 232, 240, 0.9)",
      color: tone === "primary" ? INDIGO_700 : MUTED,
      background:
        tone === "primary" ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.8)",
      boxShadow: tone === "muted" ? "0 1px 2px rgba(15,23,42,0.04)" : "none",
    }}
  >
    {label}
  </span>
);
