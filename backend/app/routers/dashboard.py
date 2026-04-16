"""数据看板统计 API。"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Course, Dimension, Lesson, StandardItem
from app.services.dashboard_eval_summary import build_eval_summary

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(db: Session = Depends(get_db)) -> dict[str, Any]:
    course_count = db.query(func.count(Course.id)).scalar() or 0
    lesson_count = db.query(func.count(Lesson.id)).scalar() or 0
    std_count = db.query(func.count(StandardItem.id)).filter(StandardItem.is_active.is_(True)).scalar() or 0
    dims = (
        db.query(Dimension)
        .options(joinedload(Dimension.group))
        .filter(Dimension.is_active.is_(True))
        .all()
    )
    dims.sort(key=lambda d: (d.group.sort_order, d.sort_order, d.id))
    coverage = []
    for d in dims:
        cnt_lessons = (
            db.query(func.count(func.distinct(StandardItem.lesson_id)))
            .filter(
                StandardItem.dimension_id == d.id,
                StandardItem.is_active.is_(True),
            )
            .scalar()
            or 0
        )
        cnt_items = (
            db.query(func.count(StandardItem.id))
            .filter(
                StandardItem.dimension_id == d.id,
                StandardItem.is_active.is_(True),
            )
            .scalar()
            or 0
        )
        coverage.append(
            {
                "dimension_id": d.id,
                "group_id": d.group_id,
                "group_name": d.group.name,
                "group_sort_order": d.group.sort_order,
                "code": d.code,
                "name": d.name,
                "lessons_with_standard": cnt_lessons,
                "standard_item_count": cnt_items,
            }
        )
    return {
        "course_count": course_count,
        "lesson_count": lesson_count,
        "standard_item_count": std_count,
        "dimension_coverage": coverage,
    }


@router.get("/eval-summary")
def eval_summary(
    builtin_prompt_only: bool = Query(
        True,
        description="排除选手提示词文本框覆盖，及评分模式下非默认评分稿",
    ),
    match_active_version: bool = Query(
        True,
        description="仅统计 prompt_version_id 与当前激活版本一致的预测",
    ),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """按产品组与评测维度聚合已完成 Run 的质量（教评 F1 / 全文一致率 / 评分）。"""
    return build_eval_summary(
        db,
        builtin_prompt_only=builtin_prompt_only,
        match_active_version=match_active_version,
    )
