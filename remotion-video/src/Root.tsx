import "./index.css";
import { Composition } from "remotion";
import { MyComposition } from "./Composition";
import {
  PRODUCT_TOUR_DURATION,
  PRODUCT_TOUR_FPS,
  ProductTour,
} from "./ProductTour";
import { PlatformKeywordVideo } from "./PlatformKeywordVideo";
import {
  KEYWORD_VIDEO_FPS,
  PLATFORM_KEYWORD_VIDEO_DURATION,
} from "./keywordVideoScript";
import { PlatformNarrative } from "./PlatformNarrative";
import { NARRATIVE_FPS, PLATFORM_NARRATIVE_DURATION } from "./narrativeScript";
import { getDefaultTourData } from "./tour/defaultTourData";
import { loadTourDataWithFallback } from "./tour/fetchTourData";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MyComp"
        component={MyComposition}
        durationInFrames={60}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="ProductTour"
        component={ProductTour}
        durationInFrames={PRODUCT_TOUR_DURATION}
        fps={PRODUCT_TOUR_FPS}
        width={1920}
        height={1080}
        defaultProps={{
          tourData: getDefaultTourData(),
        }}
        calculateMetadata={async ({ abortSignal, props }) => {
          const tourData = await loadTourDataWithFallback(abortSignal);
          return {
            props: {
              ...props,
              tourData,
            },
          };
        }}
      />
      <Composition
        id="PlatformNarrative"
        component={PlatformNarrative}
        durationInFrames={PLATFORM_NARRATIVE_DURATION}
        fps={NARRATIVE_FPS}
        width={1920}
        height={1080}
        defaultProps={{
          tourData: getDefaultTourData(),
        }}
        calculateMetadata={async ({ abortSignal, props }) => {
          const tourData = await loadTourDataWithFallback(abortSignal);
          return {
            props: {
              ...props,
              tourData,
            },
          };
        }}
      />
      <Composition
        id="PlatformKeywordVideo"
        component={PlatformKeywordVideo}
        durationInFrames={PLATFORM_KEYWORD_VIDEO_DURATION}
        fps={KEYWORD_VIDEO_FPS}
        width={1920}
        height={1080}
        defaultProps={{
          tourData: getDefaultTourData(),
        }}
        calculateMetadata={async ({ abortSignal, props }) => {
          const tourData = await loadTourDataWithFallback(abortSignal);
          return {
            props: {
              ...props,
              tourData,
            },
          };
        }}
      />
    </>
  );
};
