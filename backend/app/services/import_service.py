"""课程 ASR / standard 导入。"""

from __future__ import annotations

import zipfile
from io import BytesIO
from typing import BinaryIO

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import (
    Course,
    ImportBatch,
    ImportBatchItem,
    Lesson,
    LessonAsr,
    StandardItem,
)
from app.services.parser import (
    extract_time_refs_from_evidence,
    list_zip_members,
    parse_filename_asr,
    parse_filename_standard_full,
    parse_standard_block_items,
    read_zip_member,
    split_standard_blocks,
)
from app.services.standard_json import (
    dimension_code_from_name_field,
    keypoints_to_db_rows,
    looks_like_standard_json,
    parse_standard_json_text,
    pick_json_block,
)


def _get_or_create_lesson(
    db: Session,
    course_name: str,
    session_date: str,
    session_index: int,
) -> tuple[Course, Lesson]:
    course = db.query(Course).filter(Course.name == course_name).first()
    if not course:
        course = Course(name=course_name)
        db.add(course)
        db.flush()
    lesson = (
        db.query(Lesson)
        .filter(
            Lesson.course_id == course.id,
            Lesson.session_date == session_date,
            Lesson.session_index == session_index,
        )
        .first()
    )
    if not lesson:
        lesson = Lesson(
            course_id=course.id,
            label=f"{session_date} 第{session_index}节",
            session_date=session_date,
            session_index=session_index,
        )
        db.add(lesson)
        db.flush()
    return course, lesson


def get_or_create_course_and_lesson_by_label(
    db: Session,
    course_name: str,
    lesson_label: str,
) -> tuple[Course, Lesson]:
    """
    按课程名 + 课节显示名解析或创建（名称比较不区分大小写）。

    @param course_name 新课程名或已存在课程名
    @param lesson_label 写入 Lesson.label
    """
    cn = course_name.strip()
    ln = lesson_label.strip()
    course = db.query(Course).filter(func.lower(Course.name) == cn.lower()).first()
    if not course:
        course = Course(name=course_name.strip())
        db.add(course)
        db.flush()
    lesson = (
        db.query(Lesson)
        .filter(
            Lesson.course_id == course.id,
            func.lower(Lesson.label) == ln.lower(),
        )
        .first()
    )
    if not lesson:
        lesson = Lesson(
            course_id=course.id,
            label=lesson_label.strip(),
            session_date=None,
            session_index=None,
        )
        db.add(lesson)
        db.flush()
    return course, lesson


def import_asr_bytes(
    db: Session,
    filename: str,
    data: bytes,
    conflict_strategy: str,
) -> tuple[str, str | None]:
    """
    导入单个 ASR 文件。

    @returns (status, message) status in ok|skip|fail
    """
    key = parse_filename_asr(filename)
    if not key:
        return "fail", "文件名不符合 {课程}_{日期}_第N节_asr.txt"
    text = data.decode("utf-8", errors="replace")
    _, lesson = _get_or_create_lesson(db, key.course_name, key.session_date, key.session_index)
    existing = db.query(LessonAsr).filter(LessonAsr.lesson_id == lesson.id).first()
    if existing:
        if conflict_strategy == "skip":
            return "skip", "课节已存在 ASR，策略为跳过"
        if conflict_strategy == "overwrite_asr":
            existing.raw_text = text
            existing.source_filename = filename
            db.commit()
            return "ok", None
        return "skip", "课节已存在 ASR"
    db.add(LessonAsr(lesson_id=lesson.id, raw_text=text, source_filename=filename))
    db.commit()
    return "ok", None


def _deactivate_lesson_dimension_standards(
    db: Session, lesson_id: int, dimension_id: int
) -> None:
    db.query(StandardItem).filter(
        StandardItem.lesson_id == lesson_id,
        StandardItem.dimension_id == dimension_id,
    ).update({"is_active": False})
    db.flush()


def _import_standard_json_into_lesson(
    db: Session,
    lesson_id: int,
    dimension_id: int,
    text: str,
    conflict_strategy: str,
    *,
    preferred_dimension_code: str | None = None,
    known_codes: set[str] | None = None,
) -> tuple[str, str | None]:
    """将已校验范围内的 JSON 写入指定课节与维度。"""
    try:
        blocks = parse_standard_json_text(text)
    except ValueError as e:
        return "fail", str(e)
    if not blocks:
        return "fail", "JSON 无有效块"
    kc = known_codes or set()
    if preferred_dimension_code and len(blocks) > 1 and kc:
        block = pick_json_block(blocks, preferred_dimension_code, kc)
    else:
        block = blocks[0]
    if conflict_strategy == "skip":
        exists = (
            db.query(StandardItem)
            .filter(
                StandardItem.lesson_id == lesson_id,
                StandardItem.dimension_id == dimension_id,
                StandardItem.is_active.is_(True),
            )
            .first()
        )
        if exists:
            return "skip", "该课节该维度已有标准答案，策略为跳过"
    if conflict_strategy in ("merge_standard_replace", "overwrite_asr"):
        _deactivate_lesson_dimension_standards(db, lesson_id, dimension_id)
    for title, ev_text, refs in keypoints_to_db_rows(block):
        db.add(
            StandardItem(
                lesson_id=lesson_id,
                dimension_id=dimension_id,
                title=title[:512],
                summary="",
                evidence_text=ev_text,
                time_refs=refs,
                status="imported",
                is_active=True,
            )
        )
    db.commit()
    return "ok", None


def import_standard_json_for_lesson(
    db: Session,
    lesson_id: int,
    dimension_id: int,
    raw_json: str,
    conflict_strategy: str,
    *,
    preferred_dimension_code: str | None = None,
    known_codes: set[str] | None = None,
) -> tuple[str, str | None]:
    """
    API 文本框导入：课节与维度由调用方指定，JSON 须为 B11 结构顶层数组。

    @returns (status, message) status in ok|skip|fail
    """
    if not looks_like_standard_json(raw_json):
        return "fail", "内容须为 JSON 数组格式"
    return _import_standard_json_into_lesson(
        db,
        lesson_id,
        dimension_id,
        raw_json,
        conflict_strategy,
        preferred_dimension_code=preferred_dimension_code,
        known_codes=known_codes,
    )


def import_standard_bytes(
    db: Session,
    filename: str,
    data: bytes,
    conflict_strategy: str,
    known_codes: set[str],
    dimension_id_by_code: dict[str, int],
) -> tuple[str, str | None]:
    p = parse_filename_standard_full(filename)
    if not p:
        return "fail", "文件名不符合 standard 规则（支持 …_standard.txt 或 …_standard_CODE.txt）"
    text = data.decode("utf-8", errors="replace")
    _, lesson = _get_or_create_lesson(db, p.course_name, p.session_date, p.session_index)

    if looks_like_standard_json(text):
        try:
            blocks = parse_standard_json_text(text)
        except ValueError as e:
            return "fail", str(e)
        block = pick_json_block(blocks, p.file_dimension_code, known_codes)
        dim_code: str | None = None
        if p.file_dimension_code and p.file_dimension_code in known_codes:
            dim_code = p.file_dimension_code
        if dim_code is None:
            dim_code = dimension_code_from_name_field(block.name, known_codes)
        if not dim_code:
            return "fail", "无法从文件名后缀或 JSON 内 name 解析维度 code"
        did = dimension_id_by_code.get(dim_code)
        if not did:
            return "fail", f"未知维度 code: {dim_code}"
        if conflict_strategy == "skip":
            exists = (
                db.query(StandardItem)
                .filter(
                    StandardItem.lesson_id == lesson.id,
                    StandardItem.dimension_id == did,
                    StandardItem.is_active.is_(True),
                )
                .first()
            )
            if exists:
                return "skip", "该课节该维度已有标准答案，策略为跳过"
        if conflict_strategy in ("merge_standard_replace", "overwrite_asr"):
            _deactivate_lesson_dimension_standards(db, lesson.id, did)
        for title, ev_text, refs in keypoints_to_db_rows(block):
            db.add(
                StandardItem(
                    lesson_id=lesson.id,
                    dimension_id=did,
                    title=title[:512],
                    summary="",
                    evidence_text=ev_text,
                    time_refs=refs,
                    status="imported",
                    is_active=True,
                )
            )
        db.commit()
        return "ok", None

    blocks = split_standard_blocks(text, known_codes)
    for block in blocks:
        if not block.dimension_code:
            continue
        did = dimension_id_by_code.get(block.dimension_code)
        if not did:
            continue
        if conflict_strategy == "skip":
            exists = (
                db.query(StandardItem)
                .filter(
                    StandardItem.lesson_id == lesson.id,
                    StandardItem.dimension_id == did,
                    StandardItem.is_active.is_(True),
                )
                .first()
            )
            if exists:
                continue
        if conflict_strategy in ("merge_standard_replace", "overwrite_asr"):
            _deactivate_lesson_dimension_standards(db, lesson.id, did)
        items = parse_standard_block_items(block)
        if not items:
            continue
        for it in items:
            ev_text, refs = extract_time_refs_from_evidence(it.evidence_lines)
            title = it.title_line
            db.add(
                StandardItem(
                    lesson_id=lesson.id,
                    dimension_id=did,
                    title=title[:512],
                    summary="",
                    evidence_text=ev_text,
                    time_refs=refs,
                    status="imported",
                    is_active=True,
                )
            )
    db.commit()
    return "ok", None


def process_upload_stream(
    db: Session,
    filename: str,
    stream: BinaryIO,
    conflict_strategy: str,
    known_codes: set[str],
    dimension_id_by_code: dict[str, int],
) -> tuple[str, str | None]:
    data = stream.read()
    if filename.lower().endswith(".zip"):
        return _process_zip(
            db, data, conflict_strategy, known_codes, dimension_id_by_code
        )
    if filename.lower().endswith("_asr.txt") or "asr" in filename.lower():
        return import_asr_bytes(db, filename, data, conflict_strategy)
    low = filename.lower()
    if "standard" in low and (low.endswith(".txt") or low.endswith(".json")):
        return import_standard_bytes(
            db, filename, data, conflict_strategy, known_codes, dimension_id_by_code
        )
    return "fail", "无法识别文件类型（需 _asr / _standard 或 zip）"


def _process_zip(
    db: Session,
    data: bytes,
    conflict_strategy: str,
    known_codes: set[str],
    dimension_id_by_code: dict[str, int],
) -> tuple[str, str | None]:
    names = list_zip_members(data)
    last_err = None
    for name in names:
        base = name.rsplit("/", 1)[-1]
        try:
            raw = read_zip_member(data, name)
        except OSError as e:
            last_err = str(e)
            continue
        if base.endswith("_asr.txt"):
            import_asr_bytes(db, base, raw, conflict_strategy)
        elif "standard" in base and (base.endswith(".txt") or base.endswith(".json")):
            import_standard_bytes(
                db, base, raw, conflict_strategy, known_codes, dimension_id_by_code
            )
    return "ok", last_err


def run_import_batch(
    db: Session,
    filenames_and_bytes: list[tuple[str, bytes]],
    conflict_strategy: str,
) -> ImportBatch:
    """执行一批导入并记录批次统计。"""
    from app.models import Dimension

    rows = db.query(Dimension).all()
    known_codes = {d.code for d in rows}
    dim_map = {d.code: d.id for d in rows}
    batch = ImportBatch(conflict_strategy=conflict_strategy, status="running")
    db.add(batch)
    db.flush()
    ok = skip = fail = 0
    for fname, data in filenames_and_bytes:
        status = "ok"
        msg = None
        try:
            if fname.lower().endswith(".zip"):
                st, err = _process_zip(db, data, conflict_strategy, known_codes, dim_map)
                if st == "fail":
                    status = "fail"
                    msg = err or "zip 处理失败"
                else:
                    status = "ok"
                    msg = err
            elif fname.endswith("_asr.txt") or ("_asr" in fname and fname.endswith(".txt")):
                st, err = import_asr_bytes(db, fname, data, conflict_strategy)
                status = st
                msg = err
            elif "standard" in fname.lower() and (
                fname.endswith(".txt") or fname.endswith(".json")
            ):
                st, err = import_standard_bytes(
                    db, fname, data, conflict_strategy, known_codes, dim_map
                )
                status = st
                msg = err
            else:
                status = "fail"
                msg = "不支持的文件"
        except Exception as e:  # noqa: BLE001
            status = "fail"
            msg = str(e)
        if status == "ok":
            ok += 1
        elif status == "skip":
            skip += 1
        else:
            fail += 1
        db.add(
            ImportBatchItem(batch_id=batch.id, filename=fname, status=status, message=msg)
        )
    batch.success_count = ok
    batch.skip_count = skip
    batch.fail_count = fail
    batch.status = "completed"
    db.commit()
    db.refresh(batch)
    return batch
