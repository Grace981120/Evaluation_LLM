"""评测流水线：生成、裁判、落库、重算指标。"""

from __future__ import annotations

import json
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import (
    Dimension,
    EvalJobItem,
    EvalMatch,
    EvalMatchRevision,
    EvalPrediction,
    EvalRun,
    LessonAsr,
    PromptVersion,
    StandardItem,
)
from app.services.generation import generate_dimension_json
from app.services.gold_match_text import serialize_keypoints_for_match, texts_exact_match
from app.services.judge import run_judge
from app.services.llm_client import chat_completion
from app.services.metrics import aggregate_run_metrics, effective_level, merge_run_aggregates
from app.services.scoring import (
    build_scoring_user_message,
    default_scoring_prompt_text,
    parse_total_score_numeric,
    run_scoring_judge,
)


def _normalize_prompt_text(s: Optional[str]) -> str:
    """与前端一致的评分稿/提示词规范化（换行与首尾空白）。"""
    return (s or "").replace("\r\n", "\n").strip()


def get_active_prompt_version(db: Session, dimension_id: int) -> Optional[PromptVersion]:
    """当前维度下已激活的提示词版本行。"""
    return (
        db.query(PromptVersion)
        .filter(
            PromptVersion.dimension_id == dimension_id,
            PromptVersion.is_active.is_(True),
        )
        .first()
    )


def get_active_prompt_body(db: Session, dimension_id: int) -> Optional[str]:
    """当前维度已激活提示词正文（无则 None）。"""
    pv = get_active_prompt_version(db, dimension_id)
    return pv.body_markdown if pv else None


def get_effective_contestant_prompt_body(
    db: Session, dimension_id: int, run_cfg: dict[str, Any]
) -> tuple[Optional[str], Optional[int], bool]:
    """
    解析本次 Run 的选手提示词：Run 级覆盖优先，否则用维度激活版本。

    @returns (body_markdown, 激活版本 id 或 None, 是否使用了覆盖全文)
    """
    override = _normalize_prompt_text(str(run_cfg.get("contestant_prompt_body") or ""))
    if override:
        return override, None, True
    pv = get_active_prompt_version(db, dimension_id)
    if not pv:
        return None, None, False
    return pv.body_markdown, pv.id, False


def gold_items_payload(db: Session, lesson_id: int, dimension_id: int) -> list[dict[str, Any]]:
    rows = (
        db.query(StandardItem)
        .filter(
            StandardItem.lesson_id == lesson_id,
            StandardItem.dimension_id == dimension_id,
            StandardItem.is_active.is_(True),
        )
        .all()
    )
    return [
        {
            "id": r.id,
            "title": r.title,
            "evidence_text": r.evidence_text,
            "time_refs": r.time_refs or [],
        }
        for r in rows
    ]


def concat_standards_text(db: Session, lesson_id: int, dimension_id: int) -> str:
    """将课节维度下标准答案拼成一段文本，供评分模式作为选手输出。"""
    parts: list[str] = []
    for g in gold_items_payload(db, lesson_id, dimension_id):
        t = str(g.get("title") or "").strip()
        ev = str(g.get("evidence_text") or "").strip()
        parts.append(f"【{t}】\n{ev}" if t else ev)
    return "\n\n".join(p for p in parts if p)


DEFAULT_STANDARD_EXTRACT_PROMPT = """你是教学数据分析助手。下面是某课节、某维度下的标准答案条目拼接文本。请只输出一段「可量化指标要点」的精炼总结（纯文本，不要 JSON，不要 markdown 标题）。"""

DEFAULT_STANDARD_TO_OUTPUT_PROMPT = """你扮演被评测的大模型。根据下面「从标准答案提炼的指标要点」，写一段你在课堂教评场景下可能给出的分析结论（纯文本一段，不要 JSON）。语气自然。"""


def _reference_text_for_gold_match(
    db: Session,
    lesson_id: int,
    dimension_id: int,
    job_extra: dict[str, Any],
) -> str:
    """参考答案：表格列 reference_answer 优先，否则库内 standard 拼接。"""
    ra = (job_extra or {}).get("reference_answer")
    if ra is not None and str(ra).strip():
        return str(ra).strip()
    return concat_standards_text(db, lesson_id, dimension_id)


async def _run_gold_match_pipeline(
    db: Session,
    item: EvalJobItem,
    dim: Dimension,
    asr_row: LessonAsr | None,
    run_cfg: dict[str, Any],
    job_extra: dict[str, Any],
    settings: Any,
) -> EvalPrediction:
    """
    标准答案匹配：按 input_source 得到 candidate 文本，与 reference 做规范化后完全相等判定。

    @returns 已 flush 的 EvalPrediction（尚未 commit）
    """
    gms = str(run_cfg.get("gold_match_input_source") or "lesson_asr").strip()
    ref_text = _reference_text_for_gold_match(db, item.lesson_id, item.dimension_id, job_extra)
    if not ref_text.strip():
        raise ValueError("标准答案匹配需要参考答案（维护库内 standard 或 CSV 列 reference_answer）")

    keypoints: list[Any] = []
    raw_gen = ""
    prompt_version_id: Optional[int] = None

    if gms == "excel_row":
        cand = str(job_extra.get("contestant_output") or "").strip()
        if not cand:
            raise ValueError("标准答案匹配（表格行）需在 CSV 中填写 contestant_output")
    elif gms == "lesson_asr":
        body, pv_id, used_override = get_effective_contestant_prompt_body(
            db, item.dimension_id, run_cfg
        )
        if not body:
            raise ValueError("该维度无激活的提示词版本，且未提供选手提示词覆盖")
        src = str(run_cfg.get("contestant_source") or "asr").strip()
        if src == "standard":
            std_in = concat_standards_text(db, item.lesson_id, item.dimension_id)
            if not std_in.strip():
                raise ValueError("评测输入为课节 Standard 时，该课节维度下需已有 standard")
            asr_text = std_in
        else:
            asr_text = _resolve_asr_text(asr_row, run_cfg, job_extra)
        raw_gen, keypoints = await generate_dimension_json(
            body, asr_text, dim.name, model=settings.generation_model
        )
        cand = serialize_keypoints_for_match(keypoints)
        if not used_override:
            prompt_version_id = pv_id
    elif gms == "standard_derived":
        std_blob = concat_standards_text(db, item.lesson_id, item.dimension_id)
        if not std_blob.strip():
            raise ValueError("标准答案衍生模式需要该课节维度下已有 standard")
        extract_p = (run_cfg.get("standard_extract_prompt") or "").strip() or DEFAULT_STANDARD_EXTRACT_PROMPT
        gen_p = (run_cfg.get("standard_to_output_prompt") or "").strip() or DEFAULT_STANDARD_TO_OUTPUT_PROMPT
        extracted = await chat_completion(
            [
                {"role": "system", "content": extract_p},
                {"role": "user", "content": std_blob},
            ],
            model=settings.generation_model,
            temperature=0.2,
        )
        raw_gen = extracted
        simulated = await chat_completion(
            [
                {"role": "system", "content": gen_p},
                {"role": "user", "content": extracted},
            ],
            model=settings.generation_model,
            temperature=0.3,
        )
        cand = simulated.strip()
        keypoints = []
    else:
        raise ValueError(f"未知 gold_match_input_source: {gms}")

    exact = texts_exact_match(cand, ref_text)
    gm_block: dict[str, Any] = {
        "exact_match": exact,
        "candidate_text": cand,
        "reference_text": ref_text,
        "input_source": gms,
    }
    pred_row = EvalPrediction(
        eval_run_id=item.eval_run_id,
        job_item_id=item.id,
        lesson_id=item.lesson_id,
        dimension_id=item.dimension_id,
        raw_json=raw_gen if isinstance(raw_gen, str) else str(raw_gen),
        parsed_json={"keypoints": keypoints, "gold_match": gm_block},
        prompt_version_id=prompt_version_id,
    )
    db.add(pred_row)
    db.flush()
    lvl = "full" if exact else "wrong"
    reason = "全文精准匹配一致" if exact else "全文精准匹配不一致"
    db.add(
        EvalMatch(
            prediction_id=pred_row.id,
            gold_id=None,
            pred_key_index=None,
            auto_match_level=lvl,
            auto_reason=reason,
            final_match_level=lvl,
            final_notes="",
            review_status="pending_review",
        )
    )
    return pred_row


def _resolve_asr_text(
    asr_row: LessonAsr | None,
    run_cfg: dict[str, Any],
    job_extra: dict[str, Any] | None,
) -> str:
    je = job_extra or {}
    if je.get("prompt_user"):
        return str(je["prompt_user"])
    if run_cfg.get("prompt_user"):
        return str(run_cfg["prompt_user"])
    if asr_row:
        return asr_row.raw_text
    raise ValueError("课节缺少 ASR 且未提供 prompt_user")


def keypoint_refs_lines(kp: Any) -> tuple[str, list[dict[str, str]]]:
    """从模型 keypoint 抽取 references 行与 time_refs。"""
    if not isinstance(kp, dict):
        return "", []
    refs = kp.get("references") or []
    lines: list[str] = []
    out: list[dict[str, str]] = []
    if isinstance(refs, list):
        for r in refs:
            if isinstance(r, dict):
                t = str(r.get("time", "")).strip()
                tx = str(r.get("text", "")).strip()
                if t and tx:
                    lines.append(f"[{t}]{tx}")
                    out.append({"time": t, "text": tx})
    ev = "\n".join(lines)
    if not ev:
        ev = str(kp.get("evidence_text") or kp.get("evidence") or "").strip()
    return ev, out


async def refresh_prediction_matches(db: Session, prediction_id: int) -> None:
    """
    用当前 prediction 的 keypoints 与数据库最新 gold 重新配对，不重跑生成。

    @raises ValueError score_llm 模式不支持
    """
    pred = db.query(EvalPrediction).filter(EvalPrediction.id == prediction_id).first()
    if not pred:
        raise ValueError("prediction 不存在")
    run = db.query(EvalRun).filter(EvalRun.id == pred.eval_run_id).first()
    eval_mode = (run.eval_mode if run else "teaching") or "teaching"
    if eval_mode == "judge_llm":
        eval_mode = "teaching"
    if eval_mode == "score_llm":
        raise ValueError("评分模式不支持刷新配对")
    if eval_mode == "gold_match":
        gm = (pred.parsed_json or {}).get("gold_match") or {}
        cand = gm.get("candidate_text")
        if cand is None:
            raise ValueError("该预测为旧版标准匹配或无 candidate_text，请重跑对应 Job")
        ji = db.query(EvalJobItem).filter(EvalJobItem.id == pred.job_item_id).first()
        extra = (ji.extra_payload if ji else {}) or {}
        ref_text = _reference_text_for_gold_match(db, pred.lesson_id, pred.dimension_id, extra)
        exact = texts_exact_match(str(cand), ref_text)
        pj = dict(pred.parsed_json or {})
        pj["gold_match"] = {**gm, "reference_text": ref_text, "exact_match": exact}
        pred.parsed_json = pj
        ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == pred.id).all()
        for m in ms:
            db.query(EvalMatchRevision).filter(EvalMatchRevision.match_id == m.id).delete()
            db.delete(m)
        db.flush()
        lvl = "full" if exact else "wrong"
        reason = "全文精准匹配一致" if exact else "全文精准匹配不一致"
        db.add(
            EvalMatch(
                prediction_id=pred.id,
                gold_id=None,
                pred_key_index=None,
                auto_match_level=lvl,
                auto_reason=reason,
                final_match_level=lvl,
                final_notes="",
                review_status="pending_review",
            )
        )
        db.commit()
        await recompute_run_metrics(db, pred.eval_run_id)
        return

    keypoints = (pred.parsed_json or {}).get("keypoints") or []
    gold = gold_items_payload(db, pred.lesson_id, pred.dimension_id)
    s = get_settings()
    pairs: list[dict[str, Any]] = []
    if gold or keypoints:
        pairs = await run_judge(gold, keypoints, model=s.judge_model)
    if not pairs and gold:
        for g in gold:
            pairs.append(
                {
                    "gold_id": g["id"],
                    "pred_key_index": None,
                    "match_level": "miss",
                    "reason": "未返回配对，记为漏检",
                }
            )
    if not pairs and keypoints and not gold:
        for i in range(len(keypoints)):
            pairs.append(
                {
                    "gold_id": None,
                    "pred_key_index": i,
                    "match_level": "wrong",
                    "reason": "无标准答案条目",
                }
            )
    ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == pred.id).all()
    for m in ms:
        db.query(EvalMatchRevision).filter(EvalMatchRevision.match_id == m.id).delete()
        db.delete(m)
    db.flush()
    for p in pairs:
        gid = p.get("gold_id")
        pidx = p.get("pred_key_index")
        lvl = (p.get("match_level") or "wrong").lower()
        if lvl not in ("full", "partial", "wrong", "miss"):
            lvl = "wrong"
        reason = str(p.get("reason", ""))
        try:
            gid_int = int(gid) if gid is not None else None
        except (TypeError, ValueError):
            gid_int = None
        try:
            pidx_int = int(pidx) if pidx is not None else None
        except (TypeError, ValueError):
            pidx_int = None
        db.add(
            EvalMatch(
                prediction_id=pred.id,
                gold_id=gid_int,
                pred_key_index=pidx_int,
                auto_match_level=lvl,
                auto_reason=reason,
                final_match_level=lvl,
                final_notes="",
                review_status="pending_review",
            )
        )
    db.commit()
    await recompute_run_metrics(db, pred.eval_run_id)


def recompute_run_metrics_sync(db: Session, eval_run_id: int) -> None:
    """根据 run 下所有 prediction 重算聚合指标（同步）。"""
    run = db.query(EvalRun).filter(EvalRun.id == eval_run_id).first()
    if not run:
        return
    preds = db.query(EvalPrediction).filter(EvalPrediction.eval_run_id == eval_run_id).all()
    if run.eval_mode == "score_llm":
        scores: list[float] = []
        for pr in preds:
            sr = (pr.parsed_json or {}).get("score_result")
            if isinstance(sr, dict):
                v = parse_total_score_numeric(sr)
                if v is not None:
                    scores.append(v)
        run.aggregated_metrics = {
            "avg_total_score": round(sum(scores) / len(scores), 4) if scores else 0.0,
            "score_count": len(scores),
            "mode": "score_llm",
        }
        db.commit()
        return
    if run.eval_mode == "gold_match":
        n_ok = 0
        n_tot = 0
        for pr in preds:
            ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == pr.id).all()
            if not ms:
                continue
            n_tot += 1
            m0 = ms[0]
            lvl = effective_level(
                m0.final_match_level,
                m0.auto_match_level,
                m0.review_status,
                run.metrics_mode,
            )
            if lvl == "full":
                n_ok += 1
        run.aggregated_metrics = {
            "exact_match_rate": round(n_ok / n_tot, 4) if n_tot else 0.0,
            "exact_match_count": n_ok,
            "total": n_tot,
            "mode": "gold_match",
        }
        db.commit()
        return
    per = []
    for pr in preds:
        ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == pr.id).all()
        mdicts = [
            {
                "final_match_level": x.final_match_level,
                "auto_match_level": x.auto_match_level,
                "review_status": x.review_status,
            }
            for x in ms
        ]
        per.append(aggregate_run_metrics(mdicts, metrics_mode=run.metrics_mode))
    run.aggregated_metrics = merge_run_aggregates(per) if per else {}
    db.commit()


async def recompute_run_metrics(db: Session, eval_run_id: int) -> None:
    """异步包装的重算（与同步逻辑一致）。"""
    recompute_run_metrics_sync(db, eval_run_id)


async def run_single_job_item(
    db: Session,
    job_item_id: int,
    *,
    allow_completed_rerun: bool = False,
) -> Optional[EvalPrediction]:
    """执行单个 eval_job_item：生成 +（裁判或规则）配对 + 写入 matches。"""
    item = db.query(EvalJobItem).filter(EvalJobItem.id == job_item_id).first()
    if not item:
        return None
    if item.status == "completed" and not allow_completed_rerun:
        return None
    s = get_settings()
    item.status = "running"
    db.commit()
    try:
        old_pred = (
            db.query(EvalPrediction).filter(EvalPrediction.job_item_id == item.id).first()
        )
        if old_pred:
            ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == old_pred.id).all()
            for m in ms:
                db.query(EvalMatchRevision).filter(EvalMatchRevision.match_id == m.id).delete()
            db.query(EvalMatch).filter(EvalMatch.prediction_id == old_pred.id).delete()
            db.delete(old_pred)
            db.commit()
        run = db.query(EvalRun).filter(EvalRun.id == item.eval_run_id).first()
        run_cfg = (run.config or {}) if run else {}
        job_extra = item.extra_payload or {}
        asr_row = db.query(LessonAsr).filter(LessonAsr.lesson_id == item.lesson_id).first()
        dim = db.query(Dimension).filter(Dimension.id == item.dimension_id).first()
        if not dim:
            raise ValueError("维度不存在")
        eval_mode = (run.eval_mode if run else "teaching") or "teaching"
        if eval_mode == "judge_llm":
            eval_mode = "teaching"

        if eval_mode == "score_llm":
            src = run_cfg.get("contestant_source") or "asr"
            prompt_vid: Optional[int] = None
            if src == "asr":
                body, pv_id, used_override = get_effective_contestant_prompt_body(
                    db, item.dimension_id, run_cfg
                )
                if not body:
                    raise ValueError("该维度无激活的提示词版本，且未提供选手提示词覆盖")
                asr_text = _resolve_asr_text(asr_row, run_cfg, job_extra)
                raw, keypoints = await generate_dimension_json(
                    body, asr_text, dim.name, model=s.generation_model
                )
                contestant = json.dumps(keypoints, ensure_ascii=False)
                if not used_override:
                    prompt_vid = pv_id
            elif src == "standard":
                raw = ""
                keypoints = []
                contestant = concat_standards_text(db, item.lesson_id, item.dimension_id)
                if not contestant.strip():
                    raise ValueError("该课节维度下无标准答案可作选手输出")
            else:
                raw = ""
                keypoints = []
                contestant = str(job_extra.get("contestant_output") or "").strip()
                if not contestant:
                    raise ValueError("Excel/自定义行缺少 contestant_output")
            sprompt = (
                run_cfg.get("scoring_prompt_text")
                or default_scoring_prompt_text()
            )
            asr_ctx = asr_row.raw_text[:8000] if asr_row else None
            user_msg = build_scoring_user_message(
                contestant,
                context_label="选手模型输出",
                asr_excerpt=asr_ctx,
            )
            score_result = await run_scoring_judge(sprompt, user_msg, model=s.judge_model)
            pred_row = EvalPrediction(
                eval_run_id=item.eval_run_id,
                job_item_id=item.id,
                lesson_id=item.lesson_id,
                dimension_id=item.dimension_id,
                raw_json=raw,
                parsed_json={
                    "keypoints": keypoints,
                    "score_result": score_result,
                },
                prompt_version_id=prompt_vid,
            )
            db.add(pred_row)
            item.status = "completed"
            item.last_error = None
            db.commit()
            db.refresh(pred_row)
            await recompute_run_metrics(db, item.eval_run_id)
            return pred_row

        if eval_mode == "gold_match":
            pred_row = await _run_gold_match_pipeline(
                db, item, dim, asr_row, run_cfg, job_extra, s
            )
            item.status = "completed"
            item.last_error = None
            db.commit()
            db.refresh(pred_row)
            await recompute_run_metrics(db, item.eval_run_id)
            return pred_row

        body, pv_id, used_override = get_effective_contestant_prompt_body(
            db, item.dimension_id, run_cfg
        )
        if not body:
            raise ValueError("该维度无激活的提示词版本，且未提供选手提示词覆盖")
        asr_text = _resolve_asr_text(asr_row, run_cfg, job_extra)
        raw, keypoints = await generate_dimension_json(
            body, asr_text, dim.name, model=s.generation_model
        )
        gold = gold_items_payload(db, item.lesson_id, item.dimension_id)
        pairs: list[dict[str, Any]] = []
        if gold or keypoints:
            pairs = await run_judge(gold, keypoints, model=s.judge_model)
        if not pairs and gold:
            for g in gold:
                pairs.append(
                    {
                        "gold_id": g["id"],
                        "pred_key_index": None,
                        "match_level": "miss",
                        "reason": "未返回配对，记为漏检",
                    }
                )
        if not pairs and keypoints and not gold:
            for i in range(len(keypoints)):
                pairs.append(
                    {
                        "gold_id": None,
                        "pred_key_index": i,
                        "match_level": "wrong",
                        "reason": "无标准答案条目",
                    }
                )
        pred_row = EvalPrediction(
            eval_run_id=item.eval_run_id,
            job_item_id=item.id,
            lesson_id=item.lesson_id,
            dimension_id=item.dimension_id,
            raw_json=raw,
            parsed_json={"keypoints": keypoints},
            prompt_version_id=None if used_override else pv_id,
        )
        db.add(pred_row)
        db.flush()
        for p in pairs:
            gid = p.get("gold_id")
            pidx = p.get("pred_key_index")
            lvl = (p.get("match_level") or "wrong").lower()
            if lvl not in ("full", "partial", "wrong", "miss"):
                lvl = "wrong"
            reason = str(p.get("reason", ""))
            try:
                gid_int = int(gid) if gid is not None else None
            except (TypeError, ValueError):
                gid_int = None
            try:
                pidx_int = int(pidx) if pidx is not None else None
            except (TypeError, ValueError):
                pidx_int = None
            m = EvalMatch(
                prediction_id=pred_row.id,
                gold_id=gid_int,
                pred_key_index=pidx_int,
                auto_match_level=lvl,
                auto_reason=reason,
                final_match_level=lvl,
                final_notes="",
                review_status="pending_review",
            )
            db.add(m)
        item.status = "completed"
        item.last_error = None
        db.commit()
        db.refresh(pred_row)
        await recompute_run_metrics(db, item.eval_run_id)
        return pred_row
    except Exception as e:  # noqa: BLE001
        item.status = "failed"
        msg = str(e).strip()
        item.last_error = msg or f"{type(e).__name__}（无错误文案）"
        db.commit()
        return None


def apply_human_override(
    db: Session,
    match_id: int,
    new_level: str,
    notes: str,
    reviewer: str = "local",
    confirm: bool = False,
) -> Optional[EvalMatch]:
    """人工终裁修改单条 match，并追加审计。"""
    m = db.query(EvalMatch).filter(EvalMatch.id == match_id).first()
    if not m:
        return None
    old = m.final_match_level
    m.final_match_level = new_level
    m.final_notes = notes
    if confirm:
        m.review_status = "confirmed"
    db.add(
        EvalMatchRevision(
            match_id=m.id,
            old_level=old,
            new_level=new_level,
            notes=notes,
            reviewer=reviewer,
        )
    )
    db.commit()
    db.refresh(m)
    pred = db.query(EvalPrediction).filter(EvalPrediction.id == m.prediction_id).first()
    if pred:
        recompute_run_metrics_sync(db, pred.eval_run_id)
    return m
