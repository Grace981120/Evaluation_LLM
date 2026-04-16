import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { SceneDashboardFromData } from "./tour/dashboardScene";
import { SceneEvalFromData } from "./tour/evalPageScene";
import {
  SceneExport,
  SceneImport,
  SceneLesson,
  ScenePrompts,
  SceneResults,
  SceneValue,
} from "./tour/productTourScenes";
import { NARRATIVE_SLIDES, slideDurationFrames } from "./narrativeScript";
import type { TourData } from "./tour/types";
import { FONT, pageBackgroundStyle } from "./tour/remotionChrome";

export type PlatformNarrativeProps = {
  tourData: TourData;
};

/**
 * 口播时长驱动的**平台介绍成片**：每段画面与 `ProductTour` 同源（看板数据 API、评测页 API、
 * 其余分镜与线上一致），顺序对齐口播稿八段；**不渲染口播正文**（仅 UI）。
 */
export const PlatformNarrative: React.FC<PlatformNarrativeProps> = ({ tourData }) => {
  const firstRun = tourData.evalPage.runs[0];
  let from = 0;

  const segments: React.ReactNode[] = [
    <SceneDashboardFromData key="dash" dash={tourData.dashboard} />,
    <SceneImport key="import" />,
    <SceneLesson key="lesson" />,
    <ScenePrompts key="prompts" />,
    <SceneEvalFromData key="eval" page={tourData.evalPage} />,
    <SceneResults key="results" run={firstRun} />,
    <SceneExport key="export" />,
    <SceneValue key="value" />,
  ];

  return (
    <AbsoluteFill style={{ ...pageBackgroundStyle, fontFamily: FONT }}>
      {NARRATIVE_SLIDES.map((slide, i) => {
        const d = slideDurationFrames(slide.body);
        const node = (
          <Sequence key={slide.title} from={from} durationInFrames={d}>
            {segments[i]}
          </Sequence>
        );
        from += d;
        return node;
      })}
    </AbsoluteFill>
  );
};
