"""数据导入 API。"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Course, Dimension, ImportBatch, ImportBatchItem, Lesson, LessonAsr
from app.schemas import AsrTextImportBody, StandardJsonImportBody
from app.services.import_service import (
    get_or_create_course_and_lesson_by_label,
    import_standard_json_for_lesson,
    run_import_batch,
)

router = APIRouter(prefix="/import", tags=["import"])


def _resolve_lesson_id_by_names(db: Session, course_name: str, lesson_name: str) -> int:
    """
    按课程名称 + 课节 label 解析课节 id（不区分大小写，trim）。

    @raises HTTPException 未找到或不唯一
    """
    cn = course_name.strip()
    ln = lesson_name.strip()
    courses = (
        db.query(Course)
        .filter(func.lower(Course.name) == cn.lower())
        .all()
    )
    if not courses:
        raise HTTPException(status_code=404, detail=f"未找到课程名称「{cn}」")
    if len(courses) > 1:
        raise HTTPException(
            status_code=400,
            detail=f"课程名称「{cn}」对应多门课程，请改用下方课节下拉或联系管理员去重",
        )
    cid = courses[0].id
    lessons = (
        db.query(Lesson)
        .filter(Lesson.course_id == cid, func.lower(Lesson.label) == ln.lower())
        .all()
    )
    if not lessons:
        raise HTTPException(
            status_code=404,
            detail=f"课程「{cn}」下未找到课节名称「{ln}」",
        )
    if len(lessons) > 1:
        raise HTTPException(
            status_code=400,
            detail=f"课程「{cn}」下课节「{ln}」不唯一，请改用课节下拉选择",
        )
    return lessons[0].id


@router.post("/standard-json")
def import_standard_json_endpoint(
    body: StandardJsonImportBody,
    db: Session = Depends(get_db),
) -> dict:
    """粘贴 B11 结构 JSON，指定课节与维度后入库。"""
    le = db.query(Lesson).filter(Lesson.id == body.lesson_id).first()
    if not le:
        raise HTTPException(status_code=404, detail="课节不存在")
    dim = db.query(Dimension).filter(Dimension.id == body.dimension_id).first()
    if not dim:
        raise HTTPException(status_code=404, detail="维度不存在")
    dims = db.query(Dimension).all()
    known = {d.code for d in dims}
    st, msg = import_standard_json_for_lesson(
        db,
        body.lesson_id,
        body.dimension_id,
        body.json_text,
        body.conflict_strategy,
        preferred_dimension_code=dim.code,
        known_codes=known,
    )
    if st == "fail":
        raise HTTPException(status_code=400, detail=msg or "导入失败")
    return {"status": st, "message": msg}


@router.post("/asr-text")
def import_asr_text_endpoint(
    body: AsrTextImportBody,
    db: Session = Depends(get_db),
) -> dict:
    """
    粘贴 ASR 全文导入指定课节（与文件导入同属数据导入流程）。

    指定课节方式：lesson_id，或 course_name + lesson_name（与课节 label 匹配，不区分大小写）。

    conflict_strategy: skip（已有 ASR 则跳过）| overwrite_asr（覆盖已有）
    """
    if body.lesson_id is not None and body.lesson_id > 0:
        lesson_id = body.lesson_id
    elif body.create_if_missing:
        cn = (body.course_name or "").strip()
        ln = (body.lesson_name or "").strip()
        courses = (
            db.query(Course)
            .filter(func.lower(Course.name) == cn.lower())
            .all()
        )
        if len(courses) > 1:
            raise HTTPException(
                status_code=400,
                detail=f"课程名称「{cn}」对应多门课程，请改用课节 id 或联系管理员去重",
            )
        if len(courses) == 1:
            les = (
                db.query(Lesson)
                .filter(
                    Lesson.course_id == courses[0].id,
                    func.lower(Lesson.label) == ln.lower(),
                )
                .all()
            )
            if len(les) > 1:
                raise HTTPException(
                    status_code=400,
                    detail=f"课程「{cn}」下课节「{ln}」不唯一，请改用课节 id",
                )
        _, le = get_or_create_course_and_lesson_by_label(db, cn, ln)
        db.commit()
        lesson_id = le.id
    else:
        lesson_id = _resolve_lesson_id_by_names(
            db,
            body.course_name or "",
            body.lesson_name or "",
        )
    le = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not le:
        raise HTTPException(status_code=404, detail="课节不存在")
    cs = (body.conflict_strategy or "overwrite_asr").strip()
    if cs not in ("skip", "overwrite_asr"):
        raise HTTPException(status_code=400, detail="conflict_strategy 须为 skip 或 overwrite_asr")
    row = db.query(LessonAsr).filter(LessonAsr.lesson_id == lesson_id).first()
    if row:
        if cs == "skip":
            return {
                "status": "skip",
                "message": "该课节已有 ASR，策略为跳过",
                "lesson_id": lesson_id,
            }
        row.raw_text = body.raw_text
        row.source_filename = "import_paste"
        db.commit()
        db.refresh(row)
        return {"status": "ok", "message": None, "lesson_id": lesson_id}
    db.add(
        LessonAsr(
            lesson_id=lesson_id,
            raw_text=body.raw_text,
            source_filename="import_paste",
        )
    )
    db.commit()
    return {"status": "ok", "message": None, "lesson_id": lesson_id}


@router.post("/batch")
async def import_batch(
    conflict_strategy: str = Form("skip"),
    files: Optional[list[UploadFile]] = File(None),
    db: Session = Depends(get_db),
) -> dict:
    if not files:
        return {"error": "未上传文件", "batch_id": None}
    pairs: list[tuple[str, bytes]] = []
    for f in files:
        pairs.append((f.filename or "unknown", await f.read()))
    batch = run_import_batch(db, pairs, conflict_strategy)
    items = (
        db.query(ImportBatchItem)
        .filter(ImportBatchItem.batch_id == batch.id)
        .all()
    )
    return {
        "batch_id": batch.id,
        "success_count": batch.success_count,
        "skip_count": batch.skip_count,
        "fail_count": batch.fail_count,
        "items": [{"filename": i.filename, "status": i.status, "message": i.message} for i in items],
    }


@router.get("/batches")
def list_batches(db: Session = Depends(get_db)) -> list[dict]:
    rows = db.query(ImportBatch).order_by(ImportBatch.id.desc()).limit(50).all()
    return [
        {
            "id": b.id,
            "created_at": b.created_at.isoformat(),
            "conflict_strategy": b.conflict_strategy,
            "status": b.status,
            "success_count": b.success_count,
            "skip_count": b.skip_count,
            "fail_count": b.fail_count,
        }
        for b in rows
    ]
