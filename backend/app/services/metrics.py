"""根据 eval_matches 计算 P/R/F1 与错误类型统计。"""

from __future__ import annotations

from typing import Any

# 与裁判/前端统一的等级字符串
LEVEL_FULL = "full"
LEVEL_PARTIAL = "partial"
LEVEL_WRONG = "wrong"
LEVEL_MISS = "miss"
LEVEL_FP = "false_positive"  # 虚警：无 gold 的 pred


def effective_level(
    final_level: str,
    auto_level: str,
    review_status: str,
    metrics_mode: str,
) -> str:
    """按 run 的 metrics_mode 决定采用终裁还是自动。"""
    if metrics_mode == "confirmed_only" and review_status != "confirmed":
        return auto_level
    return final_level


def level_to_counts(level: str, partial_weight: float = 0.5) -> tuple[float, float, float]:
    """返回 (tp_weight, fp, fn) 近似贡献。"""
    if level == LEVEL_FULL:
        return 1.0, 0.0, 0.0
    if level == LEVEL_PARTIAL:
        return partial_weight, 0.0, 0.0
    if level == LEVEL_WRONG:
        return 0.0, 1.0, 0.0
    if level == LEVEL_MISS:
        return 0.0, 0.0, 1.0
    if level == LEVEL_FP:
        return 0.0, 1.0, 0.0
    return 0.0, 0.0, 0.0


def aggregate_run_metrics(
    matches: list[dict[str, Any]],
    metrics_mode: str = "final_or_auto",
    partial_weight: float = 0.5,
) -> dict[str, Any]:
    """聚合单次 prediction 的多条 match（或整 run 扁平列表）。"""
    tp = 0.0
    fp = 0.0
    fn = 0.0
    by_type: dict[str, int] = {}
    for m in matches:
        lvl = effective_level(
            m.get("final_match_level") or m.get("auto_match_level"),
            m.get("auto_match_level", ""),
            m.get("review_status", "pending_review"),
            metrics_mode,
        )
        by_type[lvl] = by_type.get(lvl, 0) + 1
        t, f, n = level_to_counts(lvl, partial_weight)
        tp += t
        fp += f
        fn += n
    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
    return {
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "tp_weight": tp,
        "fp": fp,
        "fn": fn,
        "error_type_counts": by_type,
    }


def merge_run_aggregates(per_prediction_metrics: list[dict[str, Any]]) -> dict[str, Any]:
    """合并多个课节×维度的指标为 run 级。"""
    tp = sum(p["tp_weight"] for p in per_prediction_metrics)
    fp = sum(p["fp"] for p in per_prediction_metrics)
    fn = sum(p["fn"] for p in per_prediction_metrics)
    err: dict[str, int] = {}
    for p in per_prediction_metrics:
        for k, v in p.get("error_type_counts", {}).items():
            err[k] = err.get(k, 0) + v
    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
    return {
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "tp_weight": tp,
        "fp": fp,
        "fn": fn,
        "error_type_counts": err,
    }
