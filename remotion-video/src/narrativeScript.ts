/**
 * 口播稿分镜：`body` 仅用于估算每段时长（剪映对齐人声），**成片不叠口播字幕**。
 */
export type NarrativeSlide = {
  /** 文档 / 维护用章节名 */
  title: string;
  /** 口播正文（不参与画面渲染） */
  body: string;
};

export const NARRATIVE_FPS = 30;

export const NARRATIVE_SLIDES: NarrativeSlide[] = [
  {
    title: "数据看板",
    body: "教评LLM评测平台，通过数据看板实现教学资产的全面可视化。系统管理多门课程与课节，覆盖多个评测维度，为教学质量评估提供数据基础。",
  },
  {
    title: "数据导入",
    body: "数据导入支持三种方式：批量文件上传、ASR文本导入、JSON格式导入。智能冲突处理策略确保数据一致性，提升数据入库效率。",
  },
  {
    title: "标准答案",
    body: "课节标准答案管理模块支持知识点的精细化维护。每个知识点包含主题、时间戳、依据文本，为评测提供高质量的金标准数据。",
  },
  {
    title: "提示词管理",
    body: "提示词管理采用两级架构设计。一级产品维度覆盖AI教评、师范生、AI学伴等多个应用场景；二级评测指标支持维度级配置与版本追溯。版本历史完整保留，支持A/B测试与配置回滚，确保评测策略的可控性与可迭代性。",
  },
  {
    title: "评测中心",
    body: "评测中心提供三种核心模式：AI教评评测、精准匹配标准答案、大模型评分。支持课节选择与指标配置，可自定义提示词覆盖与课堂文本。此外，系统支持CSV批量导入创建评测任务，适配多样化的评测场景与规模化部署需求。",
  },
  {
    title: "结果与闭环",
    body: "评测完成后，系统自动计算Precision、Recall、F1等核心指标。匹配明细展示标准答案与模型KEYPOINTS的对比结果，支持人工终裁与标准库提升。通过「模型批量评测，人工闭环纠偏」机制，实现评测数据的持续优化与标准库的动态完善。",
  },
  {
    title: "报告导出",
    body: "评测报告支持Markdown与PDF双格式导出，一键生成专业交付物，便于汇报归档与质量追溯。",
  },
  {
    title: "价值主张",
    body: "教评LLM评测平台，AI驱动、人机协同、数据闭环，为教育行业提供工程化的评测解决方案。",
  },
];

/**
 * 按口播字数估算本段停留（约 4.2 字/秒，单段 7～18 秒）。
 */
export function slideDurationFrames(body: string, fps: number = NARRATIVE_FPS): number {
  const sec = Math.min(18, Math.max(7, body.length / 4.2));
  return Math.round(sec * fps);
}

/** 八段口播累计总帧数（与 {@link NARRATIVE_SLIDES} 顺序一一对应平台分镜） */
export const PLATFORM_NARRATIVE_DURATION = NARRATIVE_SLIDES.reduce(
  (acc, s) => acc + slideDurationFrames(s.body),
  0,
);
