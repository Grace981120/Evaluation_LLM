"""API Pydantic 模型。"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class DimensionGroupCreate(BaseModel):
    name: str
    sort_order: int = 0


class DimensionGroupUpdate(BaseModel):
    name: Optional[str] = None
    sort_order: Optional[int] = None


class DimensionGroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sort_order: int
    created_at: datetime


class DimensionCreate(BaseModel):
    group_id: int
    code: str
    name: str
    sort_order: int = 0


class DimensionUpdate(BaseModel):
    group_id: Optional[int] = None
    code: Optional[str] = None
    name: Optional[str] = None
    sort_order: Optional[int] = None
    is_active: Optional[bool] = None


class DimensionOut(BaseModel):
    """由接口层组装 group_name（ORM 无该列）。"""

    id: int
    group_id: int
    group_name: str
    code: str
    name: str
    sort_order: int
    is_active: bool


class PromptVersionOut(BaseModel):
    id: int
    dimension_id: int
    version_label: str
    body_markdown: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class PromptVersionCreate(BaseModel):
    version_label: str
    body_markdown: str
    is_active: bool = False


class PromptVersionUpdate(BaseModel):
    version_label: Optional[str] = None
    body_markdown: Optional[str] = None


class TagOut(BaseModel):
    id: int
    slug: str
    display_name: str

    class Config:
        from_attributes = True


class CourseOut(BaseModel):
    id: int
    name: str
    tag_ids: list[int] = []

    class Config:
        from_attributes = True


class LessonOut(BaseModel):
    id: int
    course_id: int
    course_name: str = ""
    label: str
    session_date: Optional[str]
    session_index: Optional[int]
    has_asr: bool = False

    class Config:
        from_attributes = True


class LessonAsrUpsert(BaseModel):
    """课节 ASR 全文写入（粘贴或覆盖）。"""

    raw_text: str


class EvalCustomJobSpec(BaseModel):
    """自定义评测行（如 Excel 导入），覆盖笛卡尔 lesson×dimension。"""

    lesson_id: int
    dimension_id: int
    prompt_user: Optional[str] = None
    contestant_output: Optional[str] = None
    reference_answer: Optional[str] = None


class EvalRunCreate(BaseModel):
    name: str = ""
    model_name: Optional[str] = None
    metrics_mode: str = "final_or_auto"
    eval_mode: str = "teaching"
    lesson_ids: list[int] = []
    dimension_ids: list[int] = []
    prompt_user: Optional[str] = None
    gold_match_exact: bool = False
    scoring_prompt_text: Optional[str] = None
    contestant_source: str = "asr"
    custom_jobs: Optional[list[EvalCustomJobSpec]] = None
    gold_match_input_source: str = "lesson_asr"
    standard_extract_prompt: Optional[str] = None
    standard_to_output_prompt: Optional[str] = None
    contestant_prompt_body: Optional[str] = None


class PromoteKeypointBody(BaseModel):
    """将某条预测 keypoint 写入标准答案并可选重跑该 job。"""

    pred_key_index: int
    title: str = "教评补充"
    evidence_text: str = ""
    time_refs: list[Any] = Field(default_factory=list)
    replace_dimension: bool = False
    rerun_generation: bool = True


class MergeKeypointToGoldBody(BaseModel):
    """将预测 keypoint 并入已有 gold 或新建。"""

    pred_key_index: int
    target_gold_id: Optional[int] = None
    new_title: str = "教评补充"


class MatchPatch(BaseModel):
    final_match_level: str
    final_notes: str = ""
    reviewer: str = "local"
    confirm: bool = False


class StandardConfirm(BaseModel):
    """三次生成后人工确认写入 standard。"""
    title: str
    evidence_text: str = ""
    time_refs: list[dict[str, str]] = Field(default_factory=list)
    replace_dimension: bool = True


class DashboardSummary(BaseModel):
    course_count: int
    lesson_count: int
    standard_item_count: int
    dimension_coverage: list[dict[str, Any]]


class StandardJsonImportBody(BaseModel):
    """文本框粘贴标准答案 JSON 导入。"""

    lesson_id: int
    dimension_id: int
    json_text: str
    conflict_strategy: str = "merge_standard_replace"


class AsrTextImportBody(BaseModel):
    """数据导入页：文本框粘贴 ASR 全文并绑定课节。"""

    lesson_id: Optional[int] = None
    course_name: Optional[str] = None
    lesson_name: Optional[str] = None
    raw_text: str
    conflict_strategy: str = "overwrite_asr"
    create_if_missing: bool = False

    @model_validator(mode="after")
    def asr_target_one_of(self) -> "AsrTextImportBody":
        """任选：课节 id，或「课程名称 + 课节名称」。"""
        has_id = self.lesson_id is not None and self.lesson_id > 0
        cn = (self.course_name or "").strip()
        ln = (self.lesson_name or "").strip()
        has_names = bool(cn) and bool(ln)
        if has_id and has_names:
            raise ValueError("请勿同时使用课节 id 与课程/课节名称，请任选一种方式")
        if not has_id and not has_names:
            raise ValueError("请选择课节，或填写课程名称与课节名称")
        return self


class StandardItemPatch(BaseModel):
    """更新单条标准答案。"""

    title: Optional[str] = None
    evidence_text: Optional[str] = None


class StandardItemCreate(BaseModel):
    """新增标准答案条目。"""

    dimension_id: int
    title: str = ""
    evidence_text: str = ""

    @model_validator(mode="after")
    def title_required(self) -> "StandardItemCreate":
        if not (self.title or "").strip():
            raise ValueError("title 不能为空")
        return self


class CoursePatch(BaseModel):
    """更新课程名称。"""

    name: str


class LessonLabelPatch(BaseModel):
    """更新课节显示名称。"""

    label: str
