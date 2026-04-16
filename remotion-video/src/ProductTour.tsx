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
import type { TourData } from "./tour/types";
import { FONT, pageBackgroundStyle } from "./tour/remotionChrome";

/** 与已定稿分镜一致：55s @ 30fps = 1650 帧 */
export const PRODUCT_TOUR_DURATION = 1650;
export const PRODUCT_TOUR_FPS = 30;

export type ProductTourProps = {
  tourData: TourData;
};

/**
 * 产品演示：看板与评测页由 {@link TourData} 驱动（渲染前经 calculateMetadata 从 API 拉取）。
 */
export const ProductTour: React.FC<ProductTourProps> = ({ tourData }) => {
  const firstRun = tourData.evalPage.runs[0];
  return (
    <AbsoluteFill style={{ ...pageBackgroundStyle, fontFamily: FONT }}>
      <Sequence durationInFrames={180}>
        <SceneDashboardFromData dash={tourData.dashboard} />
      </Sequence>
      <Sequence from={180} durationInFrames={180}>
        <SceneImport />
      </Sequence>
      <Sequence from={360} durationInFrames={180}>
        <SceneLesson />
      </Sequence>
      <Sequence from={540} durationInFrames={240}>
        <ScenePrompts />
      </Sequence>
      <Sequence from={780} durationInFrames={300}>
        <SceneEvalFromData page={tourData.evalPage} />
      </Sequence>
      <Sequence from={1080} durationInFrames={300}>
        <SceneResults run={firstRun} />
      </Sequence>
      <Sequence from={1380} durationInFrames={150}>
        <SceneExport />
      </Sequence>
      <Sequence from={1530} durationInFrames={120}>
        <SceneValue />
      </Sequence>
    </AbsoluteFill>
  );
};
