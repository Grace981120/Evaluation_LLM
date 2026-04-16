import React from "react";
import {
  AbsoluteFill,
  interpolate,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { KeywordSentenceSlide } from "./keywordVideoScript";
import { KEYWORD_SENTENCE_SLIDES, keywordSentenceFrames } from "./keywordVideoScript";
import type { TourData } from "./tour/types";
import { FONT, INDIGO_700, LOGO_GRADIENT, MUTED, pageBackgroundStyle, TEXT } from "./tour/remotionChrome";

/** 开篇镜底部渐变 Logo 点缀 */
const TitleLogoMark: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const logoPop = spring({ frame: frame - 22, fps, config: { damping: 14 } });
  return (
    <div
      style={{
        marginTop: 36,
        width: 72,
        height: 72,
        borderRadius: 22,
        background: LOGO_GRADIENT,
        boxShadow: "0 16px 40px rgba(99, 102, 241, 0.28)",
        opacity: logoPop,
        transform: `scale(${0.9 + logoPop * 0.1})`,
      }}
    />
  );
};

export type PlatformKeywordVideoProps = {
  /** 保留与 Root `calculateMetadata` 一致；本成片不渲染平台页面 */
  tourData: TourData;
};

type SlideProps = {
  slide: KeywordSentenceSlide;
  index: number;
  total: number;
};

/**
 * 单镜：全屏平台色背景 + 居中标题与关键词；关键词带弹簧错开入场。
 */
const CenteredKeywordSlide: React.FC<SlideProps> = ({ slide, index, total }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isTitle = slide.scene === "title";

  const orb = interpolate(frame, [0, 120], [0, 1], { extrapolateRight: "clamp" });
  const headlineT = spring({ frame: frame - 4, fps, config: { damping: 18, stiffness: 140 } });

  return (
    <AbsoluteFill style={{ ...pageBackgroundStyle, fontFamily: FONT, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 480,
          height: 480,
          left: "8%",
          top: "12%",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(129, 140, 248, 0.22) 0%, transparent 70%)",
          transform: `translate(${Math.sin(frame / 38) * 12 * orb}px, ${Math.cos(frame / 42) * 10 * orb}px)`,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 420,
          height: 420,
          right: "6%",
          bottom: "18%",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(253, 224, 200, 0.35) 0%, transparent 68%)",
          transform: `translate(${Math.cos(frame / 36) * 14 * orb}px, ${Math.sin(frame / 40) * 12 * orb}px)`,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "absolute",
          top: 36,
          right: 40,
          fontSize: 13,
          fontWeight: 700,
          color: MUTED,
          letterSpacing: "0.06em",
          opacity: interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" }),
        }}
      >
        {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 72px",
          boxSizing: "border-box",
        }}
      >
        <h1
          style={{
            margin: "0 0 28px",
            maxWidth: 1100,
            textAlign: "center",
            fontSize: isTitle ? 46 : 32,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: TEXT,
            lineHeight: 1.2,
            opacity: headlineT,
            transform: `scale(${0.94 + headlineT * 0.06}) translateY(${(1 - headlineT) * 18}px)`,
          }}
        >
          {isTitle ? "教评LLM评测平台" : slide.sectionLabel}
        </h1>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "center",
            gap: 14,
            maxWidth: 1200,
          }}
        >
          {slide.keywords.map((kw, i) => {
            const delay = 10 + i * 5;
            const t = spring({ frame: frame - delay, fps, config: { damping: 16, stiffness: 130 } });
            const lift = (1 - t) * 28;
            const scale = 0.82 + t * 0.18;
            const gentle = 1 + 0.02 * Math.sin((frame + i * 8) / 12) * t;

            return (
              <span
                key={`${index}-${kw}-${i}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 9999,
                  padding: isTitle ? "14px 26px" : "12px 22px",
                  fontSize: isTitle ? 20 : 17,
                  fontWeight: 700,
                  border: "1px solid rgba(99, 102, 241, 0.42)",
                  color: INDIGO_700,
                  background: "rgba(255, 255, 255, 0.94)",
                  boxShadow: "0 10px 32px rgba(99, 102, 241, 0.12), 0 2px 8px rgba(15, 23, 42, 0.06)",
                  opacity: t,
                  transform: `translateY(${lift}px) scale(${scale * gentle})`,
                }}
              >
                {kw}
              </span>
            );
          })}
        </div>

        {isTitle ? (
          <TitleLogoMark frame={frame} fps={fps} />
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/**
 * 一句一镜：**不展示平台界面**；全屏品牌背景 + **画面正中**关键词与弹簧动画；
 * `sentence` 仍仅在脚本中用于估时长。
 */
export const PlatformKeywordVideo: React.FC<PlatformKeywordVideoProps> = (props) => {
  void props.tourData;
  let from = 0;
  const total = KEYWORD_SENTENCE_SLIDES.length;

  return (
    <AbsoluteFill style={{ backgroundColor: "#f3f4f9", fontFamily: FONT }}>
      {KEYWORD_SENTENCE_SLIDES.map((slide, index) => {
        const d = keywordSentenceFrames(slide);
        const el = (
          <Sequence key={`kw-${index}-${from}`} from={from} durationInFrames={d}>
            <CenteredKeywordSlide slide={slide} index={index} total={total} />
          </Sequence>
        );
        from += d;
        return el;
      })}
    </AbsoluteFill>
  );
};
