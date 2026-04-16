"""课程、课节、标签 API。"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Course, Dimension, Lesson, LessonAsr, StandardItem, TagDefinition
from app.schemas import (
    CourseOut,
    CoursePatch,
    LessonAsrUpsert,
    LessonLabelPatch,
    LessonOut,
    StandardItemCreate,
    StandardItemPatch,
    TagOut,
)
from app.services.parser import extract_time_refs_from_evidence

router = APIRouter(prefix="/courses", tags=["courses"])


@router.get("/tags", response_model=list[TagOut])
def list_tags(db: Session = Depends(get_db)) -> list[TagDefinition]:
    return db.query(TagDefinition).order_by(TagDefinition.slug).all()


@router.post("/tags", response_model=TagOut)
def create_tag(slug: str, display_name: str, db: Session = Depends(get_db)) -> TagDefinition:
    if db.query(TagDefinition).filter(TagDefinition.slug == slug).first():
        raise HTTPException(400, "slug 已存在")
    t = TagDefinition(slug=slug, display_name=display_name)
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@router.get("", response_model=list[CourseOut])
def list_courses(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.query(Course).order_by(Course.id.desc()).all()
    out = []
    for c in rows:
        out.append(
            {
                "id": c.id,
                "name": c.name,
                "tag_ids": [t.id for t in c.tags],
            }
        )
    return out


def _time_refs_from_evidence_text(evidence_text: str) -> list[dict[str, str]]:
    lines = evidence_text.splitlines()
    _, refs = extract_time_refs_from_evidence(lines)
    return refs


@router.get("/lessons/all", response_model=list[LessonOut])
def list_all_lessons(db: Session = Depends(get_db)) -> list[dict]:
    lessons = db.query(Lesson).order_by(Lesson.id.desc()).limit(500).all()
    course_ids = {le.course_id for le in lessons}
    course_names: dict[int, str] = {}
    if course_ids:
        for c in db.query(Course).filter(Course.id.in_(course_ids)).all():
            course_names[c.id] = c.name
    out = []
    for le in lessons:
        has = db.query(LessonAsr).filter(LessonAsr.lesson_id == le.id).first() is not None
        out.append(
            {
                "id": le.id,
                "course_id": le.course_id,
                "course_name": course_names.get(le.course_id, ""),
                "label": le.label,
                "session_date": le.session_date,
                "session_index": le.session_index,
                "has_asr": has,
            }
        )
    return out


@router.patch("/lessons/{lesson_id}", response_model=LessonOut)
def patch_lesson_label(
    lesson_id: int,
    body: LessonLabelPatch,
    db: Session = Depends(get_db),
) -> dict:
    le = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not le:
        raise HTTPException(404, "课节不存在")
    nl = body.label.strip()
    if not nl:
        raise HTTPException(400, "课节名称不能为空")
    le.label = nl
    db.commit()
    db.refresh(le)
    co = db.query(Course).filter(Course.id == le.course_id).first()
    has = db.query(LessonAsr).filter(LessonAsr.lesson_id == le.id).first() is not None
    return {
        "id": le.id,
        "course_id": le.course_id,
        "course_name": co.name if co else "",
        "label": le.label,
        "session_date": le.session_date,
        "session_index": le.session_index,
        "has_asr": has,
    }


@router.get("/lessons/{lesson_id}/standards")
def list_lesson_standards(
    lesson_id: int,
    dimension_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> list[dict]:
    q = db.query(StandardItem).filter(
        StandardItem.lesson_id == lesson_id,
        StandardItem.is_active.is_(True),
    )
    if dimension_id is not None:
        q = q.filter(StandardItem.dimension_id == dimension_id)
    rows = q.all()
    out = []
    for r in rows:
        dim = db.query(Dimension).filter(Dimension.id == r.dimension_id).first()
        out.append(
            {
                "id": r.id,
                "dimension_id": r.dimension_id,
                "dimension_code": dim.code if dim else "",
                "title": r.title,
                "evidence_text": r.evidence_text,
                "time_refs": r.time_refs,
            }
        )
    return out


@router.post("/lessons/{lesson_id}/standards")
def create_lesson_standard(
    lesson_id: int,
    body: StandardItemCreate,
    db: Session = Depends(get_db),
) -> dict:
    """在当前课节下新增一条标准答案。"""
    le = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not le:
        raise HTTPException(404, "课节不存在")
    dim = db.query(Dimension).filter(Dimension.id == body.dimension_id).first()
    if not dim:
        raise HTTPException(404, "维度不存在")
    refs = _time_refs_from_evidence_text(body.evidence_text)
    t = (body.title or "").strip()
    row = StandardItem(
        lesson_id=lesson_id,
        dimension_id=body.dimension_id,
        title=t[:512],
        summary="",
        evidence_text=body.evidence_text or "",
        time_refs=refs,
        status="human_edited",
        is_active=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "ok": "true"}


@router.patch("/lessons/{lesson_id}/standards/{item_id}")
def patch_lesson_standard(
    lesson_id: int,
    item_id: int,
    body: StandardItemPatch,
    db: Session = Depends(get_db),
) -> dict:
    """更新单条标准答案；若修改 evidence_text 则根据 [mm:ss] 行重建 time_refs。"""
    row = (
        db.query(StandardItem)
        .filter(
            StandardItem.id == item_id,
            StandardItem.lesson_id == lesson_id,
            StandardItem.is_active.is_(True),
        )
        .first()
    )
    if not row:
        raise HTTPException(404, "标准条目不存在")
    if body.title is not None:
        nt = body.title.strip()
        if not nt:
            raise HTTPException(400, "title 不能为空")
        row.title = nt[:512]
    if body.evidence_text is not None:
        row.evidence_text = body.evidence_text
        row.time_refs = _time_refs_from_evidence_text(body.evidence_text)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "title": row.title,
        "evidence_text": row.evidence_text,
        "time_refs": row.time_refs,
    }


@router.delete("/lessons/{lesson_id}/standards/{item_id}")
def delete_lesson_standard(
    lesson_id: int,
    item_id: int,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """软删标准答案条目（列表不再展示，历史评测可仍引用 id）。"""
    row = (
        db.query(StandardItem)
        .filter(
            StandardItem.id == item_id,
            StandardItem.lesson_id == lesson_id,
            StandardItem.is_active.is_(True),
        )
        .first()
    )
    if not row:
        raise HTTPException(404, "标准条目不存在")
    row.is_active = False
    db.commit()
    return {"ok": "true"}


@router.get("/lessons/{lesson_id}/asr")
def get_lesson_asr(lesson_id: int, db: Session = Depends(get_db)) -> dict:
    """返回课节 ASR 正文（只读）。"""
    row = db.query(LessonAsr).filter(LessonAsr.lesson_id == lesson_id).first()
    if not row:
        raise HTTPException(404, "该课节无 ASR")
    return {
        "lesson_id": lesson_id,
        "raw_text": row.raw_text,
        "source_filename": row.source_filename,
    }


@router.put("/lessons/{lesson_id}/asr")
def put_lesson_asr(
    lesson_id: int,
    body: LessonAsrUpsert,
    db: Session = Depends(get_db),
) -> dict:
    """创建或覆盖课节 ASR（如文本框粘贴导入）。"""
    le = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not le:
        raise HTTPException(404, "课节不存在")
    row = db.query(LessonAsr).filter(LessonAsr.lesson_id == lesson_id).first()
    if row:
        row.raw_text = body.raw_text
        row.source_filename = "manual_paste"
    else:
        row = LessonAsr(
            lesson_id=lesson_id,
            raw_text=body.raw_text,
            source_filename="manual_paste",
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "lesson_id": lesson_id,
        "raw_text": row.raw_text,
        "source_filename": row.source_filename,
    }


@router.patch("/{course_id}", response_model=CourseOut)
def patch_course(
    course_id: int,
    body: CoursePatch,
    db: Session = Depends(get_db),
) -> dict:
    c = db.query(Course).filter(Course.id == course_id).first()
    if not c:
        raise HTTPException(404, detail="课程不存在")
    nn = body.name.strip()
    if not nn:
        raise HTTPException(400, "课程名称不能为空")
    c.name = nn
    db.commit()
    db.refresh(c)
    return {
        "id": c.id,
        "name": c.name,
        "tag_ids": [t.id for t in c.tags],
    }


@router.patch("/{course_id}/tags")
def set_course_tags(
    course_id: int,
    tag_ids: list[int],
    db: Session = Depends(get_db),
) -> dict[str, str]:
    c = db.query(Course).filter(Course.id == course_id).first()
    if not c:
        raise HTTPException(404)
    tags = db.query(TagDefinition).filter(TagDefinition.id.in_(tag_ids)).all()
    c.tags = tags
    db.commit()
    return {"ok": "true"}


@router.get("/{course_id}/lessons", response_model=list[LessonOut])
def list_lessons(course_id: int, db: Session = Depends(get_db)) -> list[dict]:
    c = db.query(Course).filter(Course.id == course_id).first()
    if not c:
        raise HTTPException(404)
    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == course_id)
        .order_by(Lesson.session_date, Lesson.session_index)
        .all()
    )
    out = []
    for le in lessons:
        has = db.query(LessonAsr).filter(LessonAsr.lesson_id == le.id).first() is not None
        out.append(
            {
                "id": le.id,
                "course_id": le.course_id,
                "course_name": c.name,
                "label": le.label,
                "session_date": le.session_date,
                "session_index": le.session_index,
                "has_asr": has,
            }
        )
    return out
