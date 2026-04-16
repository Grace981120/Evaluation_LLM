"""SQLAlchemy ORM 模型。"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class DimensionGroup(Base):
    """一级产品维度（如 AI 教评、AI 学伴）。"""

    __tablename__ = "dimension_groups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    dimensions: Mapped[list["Dimension"]] = relationship(back_populates="group")


class Dimension(Base):
    """评测维度（指标，隶属于一级分组）。"""

    __tablename__ = "dimensions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id: Mapped[int] = mapped_column(ForeignKey("dimension_groups.id"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(256), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    group: Mapped["DimensionGroup"] = relationship(back_populates="dimensions")
    prompt_versions: Mapped[list["PromptVersion"]] = relationship(back_populates="dimension")
    standard_items: Mapped[list["StandardItem"]] = relationship(back_populates="dimension")


class PromptVersion(Base):
    """某维度下的提示词版本。"""

    __tablename__ = "prompt_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensions.id"), nullable=False)
    version_label: Mapped[str] = mapped_column(String(128), nullable=False)
    body_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    dimension: Mapped["Dimension"] = relationship(back_populates="prompt_versions")


class TagDefinition(Base):
    """课程标签定义。"""

    __tablename__ = "tag_definitions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(128), nullable=False)

    courses: Mapped[list["Course"]] = relationship(
        secondary="course_tags", back_populates="tags"
    )


class Course(Base):
    """课程。"""

    __tablename__ = "courses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    lessons: Mapped[list["Lesson"]] = relationship(back_populates="course")
    tags: Mapped[list["TagDefinition"]] = relationship(
        secondary="course_tags", back_populates="courses"
    )


class CourseTag(Base):
    """课程与标签多对多。"""

    __tablename__ = "course_tags"
    __table_args__ = (UniqueConstraint("course_id", "tag_id", name="uq_course_tag"),)

    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), primary_key=True)
    tag_id: Mapped[int] = mapped_column(ForeignKey("tag_definitions.id"), primary_key=True)


class Lesson(Base):
    """课节。"""

    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"), nullable=False)
    label: Mapped[str] = mapped_column(String(256), default="")
    session_date: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    session_index: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    course: Mapped["Course"] = relationship(back_populates="lessons")
    asr: Mapped[Optional["LessonAsr"]] = relationship(back_populates="lesson", uselist=False)
    standard_items: Mapped[list["StandardItem"]] = relationship(back_populates="lesson")


class LessonAsr(Base):
    """课节 ASR 全文。"""

    __tablename__ = "lesson_asr"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), unique=True, nullable=False)
    raw_text: Mapped[str] = mapped_column(Text, nullable=False)
    source_filename: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    lesson: Mapped["Lesson"] = relationship(back_populates="asr")


class StandardItem(Base):
    """结构化标准答案条目（gold）。"""

    __tablename__ = "standard_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), nullable=False)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensions.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(512), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    evidence_text: Mapped[str] = mapped_column(Text, default="")
    time_refs: Mapped[Optional[list[Any]]] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="imported")
    supersedes_id: Mapped[Optional[int]] = mapped_column(ForeignKey("standard_items.id"), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    lesson: Mapped["Lesson"] = relationship(back_populates="standard_items")
    dimension: Mapped["Dimension"] = relationship(back_populates="standard_items")


class ImportBatch(Base):
    """导入任务批次。"""

    __tablename__ = "import_batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    conflict_strategy: Mapped[str] = mapped_column(String(32), default="skip")
    status: Mapped[str] = mapped_column(String(32), default="completed")
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    success_count: Mapped[int] = mapped_column(Integer, default=0)
    skip_count: Mapped[int] = mapped_column(Integer, default=0)
    fail_count: Mapped[int] = mapped_column(Integer, default=0)

    items: Mapped[list["ImportBatchItem"]] = relationship(back_populates="batch")


class ImportBatchItem(Base):
    """导入批次中的单文件记录。"""

    __tablename__ = "import_batch_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("import_batches.id"), nullable=False)
    filename: Mapped[str] = mapped_column(String(512), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    batch: Mapped["ImportBatch"] = relationship(back_populates="items")


class EvalRun(Base):
    """一次评测运行（可含多条课节×维度）。"""

    __tablename__ = "eval_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(256), default="")
    model_name: Mapped[str] = mapped_column(String(128), nullable=False)
    metrics_mode: Mapped[str] = mapped_column(String(32), default="final_or_auto")
    eval_mode: Mapped[str] = mapped_column(String(32), default="judge_llm")
    status: Mapped[str] = mapped_column(String(32), default="pending")
    aggregated_metrics: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    config: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    job_items: Mapped[list["EvalJobItem"]] = relationship(back_populates="eval_run")


class EvalJobItem(Base):
    """评测运行中的可恢复工作单元（课节×维度）。"""

    __tablename__ = "eval_job_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    eval_run_id: Mapped[int] = mapped_column(ForeignKey("eval_runs.id"), nullable=False)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), nullable=False)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensions.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="queued")
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    checkpoint: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    extra_payload: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    eval_run: Mapped["EvalRun"] = relationship(back_populates="job_items")
    prediction: Mapped[Optional["EvalPrediction"]] = relationship(back_populates="job_item", uselist=False)


class EvalPrediction(Base):
    """模型对某课节某维度的预测快照。"""

    __tablename__ = "eval_predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    eval_run_id: Mapped[int] = mapped_column(ForeignKey("eval_runs.id"), nullable=False)
    job_item_id: Mapped[int] = mapped_column(ForeignKey("eval_job_items.id"), unique=True, nullable=False)
    lesson_id: Mapped[int] = mapped_column(ForeignKey("lessons.id"), nullable=False)
    dimension_id: Mapped[int] = mapped_column(ForeignKey("dimensions.id"), nullable=False)
    raw_json: Mapped[str] = mapped_column(Text, default="")
    parsed_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    prompt_version_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("prompt_versions.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    eval_run: Mapped["EvalRun"] = relationship()
    job_item: Mapped["EvalJobItem"] = relationship(back_populates="prediction")
    matches: Mapped[list["EvalMatch"]] = relationship(back_populates="prediction")


class EvalMatch(Base):
    """单条 gold–pred 匹配及人工终裁。"""

    __tablename__ = "eval_matches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    prediction_id: Mapped[int] = mapped_column(ForeignKey("eval_predictions.id"), nullable=False)
    gold_id: Mapped[Optional[int]] = mapped_column(ForeignKey("standard_items.id"), nullable=True)
    pred_key_index: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    auto_match_level: Mapped[str] = mapped_column(String(32), nullable=False)
    auto_reason: Mapped[str] = mapped_column(Text, default="")
    final_match_level: Mapped[str] = mapped_column(String(32), nullable=False)
    final_notes: Mapped[str] = mapped_column(Text, default="")
    review_status: Mapped[str] = mapped_column(String(32), default="pending_review")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    prediction: Mapped["EvalPrediction"] = relationship(back_populates="matches")
    revisions: Mapped[list["EvalMatchRevision"]] = relationship(back_populates="eval_match")


class EvalMatchRevision(Base):
    """人工终裁修改审计。"""

    __tablename__ = "eval_match_revisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    match_id: Mapped[int] = mapped_column(ForeignKey("eval_matches.id"), nullable=False)
    old_level: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    new_level: Mapped[str] = mapped_column(String(32), nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="")
    reviewer: Mapped[str] = mapped_column(String(128), default="local")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    eval_match: Mapped["EvalMatch"] = relationship(back_populates="revisions")
