import { NARRATIVE_FPS } from "./narrativeScript";

/**
 * 分镜类型：与 ProductTour 同源页面示意一致。
 */
export type KeywordSceneId =
  | "title"
  | "dashboard"
  | "import"
  | "lesson"
  | "prompts"
  | "eval"
  | "results";

/**
 * 一句一镜：`sentence` 仅用于估时长与维护，**成片不上屏**；画面只出 `keywords`。
 */
export type KeywordSentenceSlide = {
  scene: KeywordSceneId;
  /** 模块小标题（短），帮助理解当前句所属板块 */
  sectionLabel: string;
  /** 完整这一句（口播 / 估时长），不渲染到视频 */
  sentence: string;
  /** 从该句提炼的关键词 */
  keywords: string[];
};

/** 开场标题镜时长（秒） */
export const KEYWORD_TITLE_SEC = 3;

/**
 * 按句号拆句；每句对应一组关键词（与口播一一对应）。
 */
export const KEYWORD_SENTENCE_SLIDES: KeywordSentenceSlide[] = [
  {
    scene: "title",
    sectionLabel: "开篇",
    sentence: "教评LLM评测平台",
    keywords: ["教评LLM评测平台", "教学评测", "大模型"],
  },
  {
    scene: "dashboard",
    sectionLabel: "数据看板",
    sentence:
      "首页提供数据看板，实时呈现课节覆盖数、标准答案梳理数、各产品指标标准库情况及已完成评测指标数据，实现教学资产全面可视化。",
    keywords: ["首页", "数据看板", "课节覆盖数", "标准答案梳理", "指标标准库", "评测指标", "教学资产可视化"],
  },
  {
    scene: "import",
    sectionLabel: "课程与导入",
    sentence: "课程页面集课程列表与数据导入于一体，解决课程资源分散与标准答案格式不统一问题。",
    keywords: ["课程列表", "数据导入", "一体", "资源分散", "格式不统一", "一站式"],
  },
  {
    scene: "import",
    sectionLabel: "课程与导入",
    sentence: "数据导入模块支持三种导入方式，配合智能冲突处理策略确保数据一致性。",
    keywords: ["三种导入", "智能冲突处理", "数据一致性", "导入模块"],
  },
  {
    scene: "import",
    sectionLabel: "课程与导入",
    sentence: "后续将支持标准答案自动生成及数据对接线上真实课堂。",
    keywords: ["标准答案自动生成", "数据对接", "真实课堂", "后续能力"],
  },
  {
    scene: "lesson",
    sectionLabel: "标准答案",
    sentence: "课节标准答案管理模块实现知识点精细化维护，支持增删查改操作。",
    keywords: ["课节标准答案", "知识点", "精细化维护", "增删查改"],
  },
  {
    scene: "lesson",
    sectionLabel: "标准答案",
    sentence: "每个知识点包含主题、时间戳、依据文本，提供高质量金标准数据。",
    keywords: ["主题", "时间戳", "依据文本", "金标准数据"],
  },
  {
    scene: "lesson",
    sectionLabel: "标准答案",
    sentence: "平台将引入标准答案生成功能，大模型多次生成后给出综合置信度，人工确认加入标准库。",
    keywords: ["标准答案生成", "大模型多次生成", "综合置信度", "人工确认", "标准库"],
  },
  {
    scene: "prompts",
    sectionLabel: "提示词",
    sentence: "提示词管理采用两级架构设计，一级维度覆盖多产品，二级评测指标支持维度级配置与版本追溯。",
    keywords: ["两级架构", "一级维度", "多产品", "二级指标", "维度级配置", "版本追溯"],
  },
  {
    scene: "prompts",
    sectionLabel: "提示词",
    sentence: "系统将支持多版本评测数据回溯与看板对比，确保评测策略的可控性与可迭代性。",
    keywords: ["多版本回溯", "看板对比", "可控性", "可迭代性"],
  },
  {
    scene: "eval",
    sectionLabel: "评测中心",
    sentence: "评测中心提供三大核心能力：数据集准备、批量评测、标准优化。",
    keywords: ["三大核心能力", "数据集准备", "批量评测", "标准优化"],
  },
  {
    scene: "eval",
    sectionLabel: "评测中心",
    sentence: "平台提供AI教评评测、精准匹配标准答案、大模型评分三种核心模式。",
    keywords: ["AI教评评测", "精准匹配", "大模型评分", "三种核心模式"],
  },
  {
    scene: "eval",
    sectionLabel: "评测中心",
    sentence:
      "教评评测模式中，系统直接调用课程列表的ASR和Standard数据，支持自动评估与标准答案对齐，量化大模型输出质量。",
    keywords: ["教评评测模式", "ASR", "Standard", "自动评估", "标准答案对齐", "输出质量"],
  },
  {
    scene: "eval",
    sectionLabel: "评测中心",
    sentence: "同时支持非AI教评产品的通用性评测，通过CSV批量导入适配多样化场景。",
    keywords: ["通用性评测", "CSV批量导入", "多样化场景", "非AI教评"],
  },
  {
    scene: "results",
    sectionLabel: "评测结果",
    sentence: "评测完成后，系统自动计算Precision、Recall、F1等核心指标，量化大模型输出质量。",
    keywords: ["评测完成", "Precision", "Recall", "F1", "核心指标", "输出质量"],
  },
  {
    scene: "results",
    sectionLabel: "评测结果",
    sentence: "匹配明细展示标准答案与模型KEYPOINTS对比结果，支持人工终裁与标准库提升。",
    keywords: ["匹配明细", "KEYPOINTS", "对比结果", "人工终裁", "标准库提升"],
  },
  {
    scene: "results",
    sectionLabel: "评测结果",
    sentence: "通过「模型批量评测，人工闭环纠偏」机制，实现评测数据持续优化与标准库动态完善。",
    keywords: ["模型批量评测", "人工闭环纠偏", "持续优化", "动态完善"],
  },
];

/**
 * 标题镜固定时长；正文句按字数估时长（约 4.2 字/秒，单句 3.5～14 秒）。
 */
export function keywordSentenceFrames(slide: KeywordSentenceSlide, fps: number = NARRATIVE_FPS): number {
  if (slide.scene === "title") {
    return Math.round(KEYWORD_TITLE_SEC * fps);
  }
  const sec = Math.min(14, Math.max(3.5, slide.sentence.length / 4.2));
  return Math.round(sec * fps);
}

export const KEYWORD_VIDEO_FPS = NARRATIVE_FPS;

export const PLATFORM_KEYWORD_VIDEO_DURATION = KEYWORD_SENTENCE_SLIDES.reduce(
  (acc, s) => acc + keywordSentenceFrames(s),
  0,
);
