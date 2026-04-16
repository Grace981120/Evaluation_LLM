"""看板：按产品组/维度聚合已完成评测预测的质量指标。"""

from __future__ import annotations

from collections import defaultdict
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import Dimension, DimensionGroup, EvalMatch, EvalPrediction, EvalRun
from app.services.eval_service import get_active_prompt_version
from app.services.metrics import aggregate_run_metrics
from app.services.scoring import parse_total_score_numeric


def _run_config(run: EvalRun) -> dict[str, Any]:
    return (run.config or {}) if isinstance(run.config, dict) else {}


def _include_prediction(
    pred: EvalPrediction,
    run: EvalRun,
    *,
    builtin_prompt_only: bool,
    match_active_version: bool,
    db: Session,
) -> bool:
    cfg = _run_config(run)
    if builtin_prompt_only:
        if cfg.get("contestant_prompt_is_custom"):
            return False
        em = (run.eval_mode or "teaching") or "teaching"
        if em == "score_llm" and cfg.get("scoring_prompt_is_custom"):
            return False
    if match_active_version:
        av = get_active_prompt_version(db, pred.dimension_id)
        aid = av.id if av else None
        if aid is None or pred.prompt_version_id is None:
            return False
        if pred.prompt_version_id != aid:
            return False
    return True


def _scalar_for_prediction(db: Session, pred: EvalPrediction, run: EvalRun) -> Optional[tuple[str, float]]:
    """返回 (metric_kind, value)，无法计算则 None。"""
    em = (run.eval_mode or "teaching") or "teaching"
    if em == "judge_llm":
        em = "teaching"
    if em == "score_llm":
        sr = (pred.parsed_json or {}).get("score_result")
        if not isinstance(sr, dict):
            return None
        v = parse_total_score_numeric(sr)
        if v is None:
            return None
        return ("score", float(v))
    if em == "gold_match":
        gm = (pred.parsed_json or {}).get("gold_match") or {}
        ex = gm.get("exact_match")
        if not isinstance(ex, bool):
            return None
        return ("exact", 1.0 if ex else 0.0)
    ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == pred.id).all()
    if not ms:
        return None
    mdicts = [
        {
            "final_match_level": x.final_match_level,
            "auto_match_level": x.auto_match_level,
            "review_status": x.review_status,
        }
        for x in ms
    ]
    agg = aggregate_run_metrics(mdicts, metrics_mode=run.metrics_mode)
    f1 = agg.get("f1")
    if f1 is None:
        return None
    return ("f1", float(f1))


def build_eval_summary(
    db: Session,
    *,
    builtin_prompt_only: bool = True,
    match_active_version: bool = True,
) -> dict[str, Any]:
    """
    聚合已完成 Run 的预测：按一级产品组与指标维度统计。

    @param builtin_prompt_only 为 True 时排除选手提示词覆盖、及评分模式下自定义评分稿的 Run
    @param match_active_version 为 True 时仅统计 prompt_version_id 与当前激活版本一致的预测
    """
    rows = (
        db.query(EvalPrediction, EvalRun, Dimension, DimensionGroup)
        .join(EvalRun, EvalPrediction.eval_run_id == EvalRun.id)
        .join(Dimension, EvalPrediction.dimension_id == Dimension.id)
        .join(DimensionGroup, Dimension.group_id == DimensionGroup.id)
        .filter(EvalRun.status == "completed")
        .all()
    )

    # (group_name, eval_mode) -> list of (kind, value)
    by_product_mode: dict[tuple[str, str], list[tuple[str, float]]] = defaultdict(list)
    # (dimension_id, eval_mode) -> list
    by_dim_mode: dict[tuple[int, str], list[tuple[str, float]]] = defaultdict(list)
    dim_meta: dict[int, dict[str, str]] = {}

    for pred, run, dim, grp in rows:
        if not _include_prediction(
            pred,
            run,
            builtin_prompt_only=builtin_prompt_only,
            match_active_version=match_active_version,
            db=db,
        ):
            continue
        tup = _scalar_for_prediction(db, pred, run)
        if tup is None:
            continue
        kind, val = tup
        em = (run.eval_mode or "teaching") or "teaching"
        if em == "judge_llm":
            em = "teaching"
        by_product_mode[(grp.name, em)].append((kind, val))
        by_dim_mode[(dim.id, em)].append((kind, val))
        dim_meta[dim.id] = {
            "dimension_id": dim.id,
            "code": dim.code,
            "name": dim.name,
            "group_name": grp.name,
        }

    def _avg_mode(samples: list[tuple[str, float]]) -> dict[str, Any]:
        if not samples:
            return {"n": 0, "avg_f1": None, "avg_exact_rate": None, "avg_score": None}
        kind0 = samples[0][0]
        vals = [v for _, v in samples]
        n = len(vals)
        if kind0 == "f1":
            return {"n": n, "avg_f1": round(sum(vals) / n, 4), "avg_exact_rate": None, "avg_score": None}
        if kind0 == "exact":
            return {"n": n, "avg_f1": None, "avg_exact_rate": round(sum(vals) / n, 4), "avg_score": None}
        return {"n": n, "avg_f1": None, "avg_exact_rate": None, "avg_score": round(sum(vals) / n, 4)}

    # 按产品组折叠
    product_names = sorted({g for (g, _) in by_product_mode.keys()})
    by_product: list[dict[str, Any]] = []
    for gname in product_names:
        modes_block: dict[str, Any] = {}
        for em in ("teaching", "gold_match", "score_llm"):
            samples = by_product_mode.get((gname, em), [])
            modes_block[em] = _avg_mode(samples)
        by_product.append({"group_name": gname, "modes": modes_block})

    # 按维度
    by_dimension: list[dict[str, Any]] = []
    for did in sorted(dim_meta.keys()):
        meta = dim_meta[did]
        modes_block = {}
        for em in ("teaching", "gold_match", "score_llm"):
            samples = by_dim_mode.get((did, em), [])
            modes_block[em] = _avg_mode(samples)
        by_dimension.append({**meta, "modes": modes_block})

    return {
        "filters": {
            "builtin_prompt_only": builtin_prompt_only,
            "match_active_version": match_active_version,
        },
        "by_product": by_product,
        "by_dimension": by_dimension,
    }
