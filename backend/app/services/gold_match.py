"""标准答案与预测 keypoints 的规则匹配（不调用裁判模型）。"""

from __future__ import annotations

import re
from typing import Any, Optional


def _blob_from_mapping(d: dict[str, Any]) -> str:
    """从 gold 或 keypoint 字典抽取可比对的文本。"""
    parts: list[str] = []
    for k in ("title", "evidence_text", "text", "content", "evidence"):
        v = d.get(k)
        if isinstance(v, str) and v.strip():
            parts.append(v.strip())
    return " ".join(parts).lower()


def _tokenize(s: str) -> set[str]:
    """中英文粗分词：连续字母数字与连续 CJK 各为一 token。"""
    if not s:
        return set()
    tokens = re.findall(r"[\w]+|[\u4e00-\u9fff]", s)
    return {t.lower() for t in tokens if len(t) >= 1}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def _pair_score(gold_text: str, pred_text: str) -> float:
    if not gold_text and not pred_text:
        return 0.0
    if gold_text and pred_text:
        if pred_text in gold_text or gold_text in pred_text:
            return 0.88
        return _jaccard(_tokenize(gold_text), _tokenize(pred_text))
    return 0.0


def run_gold_match_rules(
    gold_items: list[dict[str, Any]],
    pred_keypoints: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    贪心一对一配对：基于包含关系与词级 Jaccard。

    @returns 与裁判模型相同形状的 pairs 列表。
    """
    gold_rows: list[tuple[int, str]] = []
    for g in gold_items:
        gid = int(g["id"])
        blob = _blob_from_mapping(g)
        gold_rows.append((gid, blob))

    pred_rows: list[tuple[int, str]] = []
    for i, kp in enumerate(pred_keypoints):
        if isinstance(kp, dict):
            blob = _blob_from_mapping(kp)
        else:
            blob = str(kp).lower()
        pred_rows.append((i, blob))

    candidates: list[tuple[float, int, int]] = []
    for gid, gt in gold_rows:
        for pi, pt in pred_rows:
            sc = _pair_score(gt, pt)
            if sc > 0:
                candidates.append((sc, gid, pi))
    candidates.sort(key=lambda x: -x[0])

    used_g: set[int] = set()
    used_p: set[int] = set()
    pairs: list[dict[str, Any]] = []
    threshold = 0.12

    for sc, gid, pi in candidates:
        if gid in used_g or pi in used_p:
            continue
        if sc < threshold:
            break
        lvl = "full" if sc >= 0.5 else "partial"
        pairs.append(
            {
                "gold_id": gid,
                "pred_key_index": pi,
                "match_level": lvl,
                "reason": f"规则匹配（score≈{sc:.2f}）",
            }
        )
        used_g.add(gid)
        used_p.add(pi)

    for gid, _ in gold_rows:
        if gid not in used_g:
            pairs.append(
                {
                    "gold_id": gid,
                    "pred_key_index": None,
                    "match_level": "miss",
                    "reason": "规则匹配：无对应预测",
                }
            )

    for pi, _ in pred_rows:
        if pi not in used_p:
            pairs.append(
                {
                    "gold_id": None,
                    "pred_key_index": pi,
                    "match_level": "wrong",
                    "reason": "规则匹配：无对应标准",
                }
            )

    return pairs


def _gold_title(g: dict[str, Any]) -> str:
    return str(g.get("title") or "").strip()


def _pred_title(kp: Any) -> str:
    if isinstance(kp, dict):
        return str(kp.get("title") or kp.get("summary") or "").strip()
    return str(kp).strip()


def run_gold_match_exact_title(
    gold_items: list[dict[str, Any]],
    pred_keypoints: list[Any],
) -> list[dict[str, Any]]:
    """
    以 gold 与预测的 title 字符串完全相等（strip 后）为准的精准配对（pred 仍兼容 summary 等旧字段）。

    @returns 与裁判模型相同形状的 pairs 列表。
    """
    used_p: set[int] = set()
    pairs: list[dict[str, Any]] = []
    for g in gold_items:
        gid = int(g["id"])
        gt = _gold_title(g)
        pi_found: Optional[int] = None
        for pi, kp in enumerate(pred_keypoints):
            if pi in used_p:
                continue
            if gt and _pred_title(kp) == gt:
                pi_found = pi
                break
        if pi_found is not None:
            used_p.add(pi_found)
            pairs.append(
                {
                    "gold_id": gid,
                    "pred_key_index": pi_found,
                    "match_level": "full",
                    "reason": "title 精准匹配",
                }
            )
        else:
            pairs.append(
                {
                    "gold_id": gid,
                    "pred_key_index": None,
                    "match_level": "miss",
                    "reason": "精准匹配：无同 title 的预测",
                }
            )
    for pi, kp in enumerate(pred_keypoints):
        if pi not in used_p:
            pairs.append(
                {
                    "gold_id": None,
                    "pred_key_index": pi,
                    "match_level": "wrong",
                    "reason": "精准匹配：无对应标准 title",
                }
            )
    return pairs
