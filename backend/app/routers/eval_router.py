"""评测运行、单条终裁、standard 三次生成 API。"""

from __future__ import annotations

from typing import Any, Optional

import csv
import io

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    Dimension,
    EvalJobItem,
    EvalMatch,
    EvalPrediction,
    EvalRun,
    LessonAsr,
    StandardItem,
)
from app.schemas import (
    EvalCustomJobSpec,
    EvalRunCreate,
    MatchPatch,
    MergeKeypointToGoldBody,
    PromoteKeypointBody,
    StandardConfirm,
)
from app.services.eval_service import (
    apply_human_override,
    get_active_prompt_body,
    keypoint_refs_lines,
    refresh_prediction_matches,
    run_single_job_item,
)
from app.services.generation import generate_dimension_json
from app.services.scoring import default_scoring_prompt_text
from app.workers.batch_eval import process_eval_run_background

router = APIRouter(prefix="/eval", tags=["eval"])


@router.get("/default-scoring-prompt")
def get_default_scoring_prompt() -> dict[str, str]:
    """返回评分模式默认 system 提示词全文（供前端预填文本框）。"""
    return {"text": default_scoring_prompt_text()}


def _normalize_prompt_text_eval(s: Optional[str]) -> str:
    """与评测页一致的提示词规范化。"""
    return (s or "").replace("\r\n", "\n").strip()


def _eval_run_config_dict(body: EvalRunCreate, em: str, gms: str) -> dict[str, Any]:
    """组装 eval_runs.config：落库选手/评分是否自定义，供看板过滤。"""
    cp = _normalize_prompt_text_eval(str(body.contestant_prompt_body or ""))
    contestant_prompt_is_custom = bool(cp)
    scoring_prompt_is_custom = False
    if em == "score_llm":
        def_sp = _normalize_prompt_text_eval(default_scoring_prompt_text())
        sp = _normalize_prompt_text_eval(str(body.scoring_prompt_text or ""))
        scoring_prompt_is_custom = bool(sp) and sp != def_sp
    return {
        "prompt_user": body.prompt_user,
        "gold_match_exact": body.gold_match_exact,
        "scoring_prompt_text": body.scoring_prompt_text,
        "contestant_source": body.contestant_source,
        "gold_match_input_source": gms,
        "standard_extract_prompt": body.standard_extract_prompt,
        "standard_to_output_prompt": body.standard_to_output_prompt,
        "contestant_prompt_body": cp or None,
        "contestant_prompt_is_custom": contestant_prompt_is_custom,
        "scoring_prompt_is_custom": scoring_prompt_is_custom,
    }


def _create_eval_run_impl(
    db: Session,
    body: EvalRunCreate,
) -> EvalRun:
    s = get_settings()
    model = body.model_name or s.generation_model
    em = body.eval_mode or "teaching"
    if em == "judge_llm":
        em = "teaching"
    if em not in ("teaching", "gold_match", "score_llm"):
        raise HTTPException(400, "eval_mode 须为 teaching | gold_match | score_llm")
    if em == "gold_match" and (body.gold_match_input_source or "lesson_asr") == "excel_row":
        if not body.custom_jobs:
            raise HTTPException(
                400,
                "标准答案匹配（表格行）请使用 CSV 导入，或提供 custom_jobs 且含 contestant_output",
            )
    if em == "gold_match":
        gms = body.gold_match_input_source or "lesson_asr"
        if gms not in ("lesson_asr", "standard_derived", "excel_row"):
            raise HTTPException(
                400, "gold_match_input_source 须为 lesson_asr | standard_derived | excel_row",
            )
    else:
        gms = "lesson_asr"
    cfg: dict[str, Any] = _eval_run_config_dict(body, em, gms)
    run = EvalRun(
        name=body.name,
        model_name=model,
        metrics_mode=body.metrics_mode,
        eval_mode=em,
        status="pending",
        config=cfg,
    )
    db.add(run)
    db.flush()
    if body.custom_jobs:
        for j in body.custom_jobs:
            db.add(
                EvalJobItem(
                    eval_run_id=run.id,
                    lesson_id=j.lesson_id,
                    dimension_id=j.dimension_id,
                    status="queued",
                    extra_payload={
                        k: v
                        for k, v in {
                            "prompt_user": j.prompt_user,
                            "contestant_output": j.contestant_output,
                            "reference_answer": j.reference_answer,
                        }.items()
                        if v is not None and str(v).strip() != ""
                    },
                )
            )
    else:
        if not body.lesson_ids or not body.dimension_ids:
            raise HTTPException(400, "请选择课节与维度，或上传表格 custom_jobs")
        for lid in body.lesson_ids:
            for did in body.dimension_ids:
                db.add(
                    EvalJobItem(
                        eval_run_id=run.id,
                        lesson_id=lid,
                        dimension_id=did,
                        status="queued",
                    )
                )
    db.commit()
    db.refresh(run)
    return run


@router.post("/runs")
def create_eval_run(
    body: EvalRunCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    run = _create_eval_run_impl(db, body)
    background_tasks.add_task(process_eval_run_background, run.id)
    return {"id": run.id, "status": run.status}


@router.get("/excel-template")
def download_eval_excel_template() -> Response:
    """CSV 模版（Excel 可直接打开）。"""
    csv_text = (
        "lesson_id,dimension_id,prompt_user,contestant_output,reference_answer\n"
        "# 评分模式：contestant_output 必填（若不选课节 ASR）\n"
        "# 标准答案匹配（表格行）：contestant_output 必填；reference_answer 可覆盖库内 standard 拼接\n"
        "1,2,,,\n"
    )
    return Response(
        content="\ufeff" + csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="eval_import_template.csv"'},
    )


@router.post("/runs/import-csv")
async def create_eval_run_from_csv(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    name: str = Form("表格导入评测"),
    eval_mode: str = Form("score_llm"),
    metrics_mode: str = Form("final_or_auto"),
    scoring_prompt_text: str = Form(""),
    contestant_source: str = Form("asr"),
    model_name: str = Form(""),
    gold_match_input_source: str = Form("excel_row"),
    standard_extract_prompt: str = Form(""),
    standard_to_output_prompt: str = Form(""),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """上传 CSV/Excel 另存为 CSV，批量指定 lesson_id×dimension_id 与可选列。"""
    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("gbk", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    jobs: list[EvalCustomJobSpec] = []
    for row in reader:
        if not row:
            continue
        lid_s = (row.get("lesson_id") or row.get("课节id") or "").strip()
        did_s = (row.get("dimension_id") or row.get("维度id") or "").strip()
        if not lid_s or not did_s or lid_s.startswith("#"):
            continue
        try:
            jobs.append(
                EvalCustomJobSpec(
                    lesson_id=int(lid_s),
                    dimension_id=int(did_s),
                    prompt_user=(row.get("prompt_user") or "").strip() or None,
                    contestant_output=(row.get("contestant_output") or "").strip() or None,
                    reference_answer=(row.get("reference_answer") or "").strip() or None,
                )
            )
        except ValueError:
            continue
    if not jobs:
        raise HTTPException(400, "未解析到有效数据行（需 lesson_id, dimension_id）")
    s = get_settings()
    body = EvalRunCreate(
        name=name,
        model_name=model_name.strip() if model_name.strip() else None,
        metrics_mode=metrics_mode,
        eval_mode=eval_mode,
        lesson_ids=[],
        dimension_ids=[],
        scoring_prompt_text=scoring_prompt_text or None,
        contestant_source=contestant_source,
        custom_jobs=jobs,
        gold_match_input_source=gold_match_input_source or "excel_row",
        standard_extract_prompt=standard_extract_prompt.strip() or None,
        standard_to_output_prompt=standard_to_output_prompt.strip() or None,
    )
    run = _create_eval_run_impl(db, body)
    background_tasks.add_task(process_eval_run_background, run.id)
    return {"id": run.id, "status": run.status, "job_count": len(jobs)}


@router.get("/runs")
def list_runs(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(EvalRun).order_by(EvalRun.id.desc()).limit(100).all()
    err_run_ids = [r.id for r in rows if r.status == "completed_with_errors"]
    failure_hint_by_run: dict[int, str] = {}
    if err_run_ids:
        failed_items = (
            db.query(EvalJobItem)
            .filter(
                EvalJobItem.eval_run_id.in_(err_run_ids),
                EvalJobItem.status == "failed",
            )
            .order_by(EvalJobItem.eval_run_id, EvalJobItem.id)
            .all()
        )
        for it in failed_items:
            rid = it.eval_run_id
            if rid in failure_hint_by_run:
                continue
            msg = (it.last_error or "").strip()
            if msg:
                failure_hint_by_run[rid] = msg
    return [
        {
            "id": r.id,
            "name": r.name,
            "model_name": r.model_name,
            "status": r.status,
            "metrics_mode": r.metrics_mode,
            "eval_mode": r.eval_mode,
            "aggregated_metrics": r.aggregated_metrics,
            "config": r.config,
            "created_at": r.created_at.isoformat(),
            "failure_hint": failure_hint_by_run.get(r.id),
        }
        for r in rows
    ]


@router.get("/runs/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    r = db.query(EvalRun).filter(EvalRun.id == run_id).first()
    if not r:
        raise HTTPException(404)
    items = db.query(EvalJobItem).filter(EvalJobItem.eval_run_id == run_id).all()
    return {
        "id": r.id,
        "name": r.name,
        "model_name": r.model_name,
        "status": r.status,
        "metrics_mode": r.metrics_mode,
        "eval_mode": r.eval_mode,
        "aggregated_metrics": r.aggregated_metrics,
        "config": r.config,
        "job_items": [
            {
                "id": i.id,
                "lesson_id": i.lesson_id,
                "dimension_id": i.dimension_id,
                "status": i.status,
                "last_error": i.last_error,
            }
            for i in items
        ],
    }


@router.get("/runs/{run_id}/predictions")
def list_predictions(run_id: int, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    preds = db.query(EvalPrediction).filter(EvalPrediction.eval_run_id == run_id).all()
    out = []
    for p in preds:
        ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == p.id).all()
        out.append(
            {
                "id": p.id,
                "job_item_id": p.job_item_id,
                "lesson_id": p.lesson_id,
                "dimension_id": p.dimension_id,
                "prompt_version_id": p.prompt_version_id,
                "parsed_json": p.parsed_json,
                "matches": [
                    {
                        "id": m.id,
                        "gold_id": m.gold_id,
                        "pred_key_index": m.pred_key_index,
                        "auto_match_level": m.auto_match_level,
                        "auto_reason": m.auto_reason,
                        "final_match_level": m.final_match_level,
                        "final_notes": m.final_notes,
                        "review_status": m.review_status,
                    }
                    for m in ms
                ],
            }
        )
    return out


def _keypoint_text_fields(kp: Any) -> tuple[str, str]:
    """从模型 keypoint 字典抽取 summary / evidence 默认值。"""
    if not isinstance(kp, dict):
        return "", str(kp)
    summary = str(kp.get("summary") or kp.get("text") or kp.get("content") or "")
    evidence = str(kp.get("evidence_text") or kp.get("evidence") or "")
    return summary, evidence


def _append_keypoint_to_standard_row(row: StandardItem, kp: Any) -> None:
    ev_append, refs_append = keypoint_refs_lines(kp)
    if ev_append:
        base = (row.evidence_text or "").strip()
        row.evidence_text = f"{base}\n{ev_append}".strip() if base else ev_append
    old = row.time_refs if isinstance(row.time_refs, list) else []
    row.time_refs = list(old) + refs_append


@router.post("/predictions/{prediction_id}/promote-keypoint")
async def promote_keypoint(
    prediction_id: int,
    body: PromoteKeypointBody,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """将指定 keypoint 写入标准答案；可选仅刷新配对而不重跑生成。"""
    pred = db.query(EvalPrediction).filter(EvalPrediction.id == prediction_id).first()
    if not pred:
        raise HTTPException(404)
    kps = (pred.parsed_json or {}).get("keypoints") or []
    if body.pred_key_index < 0 or body.pred_key_index >= len(kps):
        raise HTTPException(400, "pred_key_index 越界")
    kp = kps[body.pred_key_index]
    _, d_evidence = _keypoint_text_fields(kp)
    ev_kp, refs_kp = keypoint_refs_lines(kp)
    evidence_text = (
        body.evidence_text.strip()
        if body.evidence_text.strip()
        else (d_evidence or ev_kp)
    )
    trs: list[Any] = list(body.time_refs) if len(body.time_refs) > 0 else refs_kp
    if body.replace_dimension:
        db.query(StandardItem).filter(
            StandardItem.lesson_id == pred.lesson_id,
            StandardItem.dimension_id == pred.dimension_id,
        ).update({"is_active": False})
        db.flush()
    db.add(
        StandardItem(
            lesson_id=pred.lesson_id,
            dimension_id=pred.dimension_id,
            title=body.title[:512],
            summary="",
            evidence_text=evidence_text,
            time_refs=trs,
            status="human_confirmed",
            is_active=True,
        )
    )
    db.commit()
    jid = pred.job_item_id
    if body.rerun_generation:
        await run_single_job_item(db, jid, allow_completed_rerun=True)
    else:
        await refresh_prediction_matches(db, prediction_id)
    return {"ok": "true", "job_item_id": jid}


@router.post("/predictions/{prediction_id}/merge-keypoint-to-gold")
async def merge_keypoint_to_gold(
    prediction_id: int,
    body: MergeKeypointToGoldBody,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """将 keypoint 并入已有 gold 或新建，并刷新配对（不重跑生成）。"""
    pred = db.query(EvalPrediction).filter(EvalPrediction.id == prediction_id).first()
    if not pred:
        raise HTTPException(404)
    kps = (pred.parsed_json or {}).get("keypoints") or []
    if body.pred_key_index < 0 or body.pred_key_index >= len(kps):
        raise HTTPException(400, "pred_key_index 越界")
    kp = kps[body.pred_key_index]
    if body.target_gold_id is not None:
        row = (
            db.query(StandardItem)
            .filter(
                StandardItem.id == body.target_gold_id,
                StandardItem.lesson_id == pred.lesson_id,
                StandardItem.dimension_id == pred.dimension_id,
                StandardItem.is_active.is_(True),
            )
            .first()
        )
        if not row:
            raise HTTPException(404, "目标标准条目不存在")
        _append_keypoint_to_standard_row(row, kp)
        db.commit()
    else:
        _, d_evidence = _keypoint_text_fields(kp)
        ev_kp, refs_kp = keypoint_refs_lines(kp)
        db.add(
            StandardItem(
                lesson_id=pred.lesson_id,
                dimension_id=pred.dimension_id,
                title=body.new_title[:512],
                summary="",
                evidence_text=d_evidence or ev_kp,
                time_refs=refs_kp,
                status="human_merged",
                is_active=True,
            )
        )
        db.commit()
    await refresh_prediction_matches(db, prediction_id)
    return {"ok": "true"}


@router.post("/predictions/{prediction_id}/refresh-matches")
async def refresh_matches_endpoint(
    prediction_id: int,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """用最新标准答案对当前预测 keypoints 重新配对（不重跑生成）。"""
    try:
        await refresh_prediction_matches(db, prediction_id)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"ok": "true"}


@router.patch("/matches/{match_id}")
def patch_match(
    match_id: int,
    body: MatchPatch,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    m = apply_human_override(
        db,
        match_id,
        body.final_match_level,
        body.final_notes,
        reviewer=body.reviewer,
        confirm=body.confirm,
    )
    if not m:
        raise HTTPException(404)
    return {
        "id": m.id,
        "final_match_level": m.final_match_level,
        "review_status": m.review_status,
    }


@router.post("/runs/{run_id}/retry-failed")
def retry_failed(run_id: int, background_tasks: BackgroundTasks, db: Session = Depends(get_db)) -> dict[str, str]:
    r = db.query(EvalRun).filter(EvalRun.id == run_id).first()
    if not r:
        raise HTTPException(404)
    db.query(EvalJobItem).filter(
        EvalJobItem.eval_run_id == run_id,
        EvalJobItem.status == "failed",
    ).update({"status": "queued", "last_error": None})
    r.status = "pending"
    db.commit()
    background_tasks.add_task(process_eval_run_background, run_id)
    return {"ok": "true"}


async def _generate_once_impl(db: Session, lesson_id: int, dim_id: int) -> dict[str, Any]:
    asr_row = db.query(LessonAsr).filter(LessonAsr.lesson_id == lesson_id).first()
    if not asr_row:
        raise HTTPException(400, "缺少 ASR")
    dim = db.query(Dimension).filter(Dimension.id == dim_id).first()
    if not dim:
        raise HTTPException(404)
    body = get_active_prompt_body(db, dim_id)
    if not body:
        raise HTTPException(400, "无激活提示词")
    raw, kps = await generate_dimension_json(body, asr_row.raw_text, dim.name)
    return {"raw": raw, "keypoints": kps}


@router.post("/lessons/{lesson_id}/dimensions/{dim_id}/generate-once")
async def generate_once(
    lesson_id: int,
    dim_id: int,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return await _generate_once_impl(db, lesson_id, dim_id)


@router.post("/lessons/{lesson_id}/dimensions/{dim_id}/standard-proposals")
async def standard_proposals(
    lesson_id: int,
    dim_id: int,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """同一提示词连跑三次，供人工择一并写入 standard。"""
    out = []
    for _ in range(3):
        out.append(await _generate_once_impl(db, lesson_id, dim_id))
    return {"proposals": out}


@router.post("/lessons/{lesson_id}/dimensions/{dim_id}/standard/confirm")
def confirm_standard(
    lesson_id: int,
    dim_id: int,
    body: StandardConfirm,
    db: Session = Depends(get_db),
) -> dict[str, str]:
    if body.replace_dimension:
        db.query(StandardItem).filter(
            StandardItem.lesson_id == lesson_id,
            StandardItem.dimension_id == dim_id,
        ).update({"is_active": False})
        db.flush()
    db.add(
        StandardItem(
            lesson_id=lesson_id,
            dimension_id=dim_id,
            title=body.title[:512],
            summary="",
            evidence_text=body.evidence_text,
            time_refs=body.time_refs,
            status="human_confirmed",
            is_active=True,
        )
    )
    db.commit()
    return {"ok": "true"}
