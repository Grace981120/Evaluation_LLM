"""评测报告 Markdown / PDF。"""

from __future__ import annotations

import json
from io import BytesIO

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.models import EvalMatch, EvalPrediction, EvalRun


def build_run_markdown(db: Session, run_id: int) -> str:
    """生成评测 Markdown 报告。"""
    run = db.query(EvalRun).filter(EvalRun.id == run_id).first()
    if not run:
        return ""
    lines = [
        f"# 评测报告 — Run #{run.id}",
        "",
        f"- 名称: {run.name}",
        f"- 模型: {run.model_name}",
        f"- 状态: {run.status}",
        f"- 指标模式: {run.metrics_mode}",
        f"- 评测模式: {getattr(run, 'eval_mode', 'teaching')}",
        "",
        "## 聚合指标",
        "",
        "```json",
        json.dumps(run.aggregated_metrics or {}, ensure_ascii=False, indent=2),
        "```",
        "",
        "## Bad cases（final≠auto 或 wrong/miss）",
        "",
    ]
    preds = db.query(EvalPrediction).filter(EvalPrediction.eval_run_id == run_id).all()
    if getattr(run, "eval_mode", "") == "score_llm":
        lines.append("## 评分结果（score_llm）")
        lines.append("")
        for p in preds:
            sr = (p.parsed_json or {}).get("score_result")
            lines.append(f"- prediction #{p.id}: {json.dumps(sr, ensure_ascii=False) if sr else '—'}")
        lines.append("")
    if getattr(run, "eval_mode", "") == "gold_match":
        lines.append("## 标准答案全文匹配（gold_match）")
        lines.append("")
        for p in preds:
            gm = (p.parsed_json or {}).get("gold_match") or {}
            lines.append(
                f"- prediction #{p.id}: exact_match={gm.get('exact_match')} "
                f"input_source={gm.get('input_source')}"
            )
        lines.append("")
    for p in preds:
        ms = db.query(EvalMatch).filter(EvalMatch.prediction_id == p.id).all()
        for m in ms:
            if m.auto_match_level != m.final_match_level or m.auto_match_level in (
                "wrong",
                "miss",
            ):
                lines.append(
                    f"- prediction={p.id} match={m.id} gold={m.gold_id} "
                    f"pred_idx={m.pred_key_index} auto={m.auto_match_level} "
                    f"final={m.final_match_level}"
                )
                lines.append(f"  - 理由: {m.auto_reason}")
    return "\n".join(lines)


def build_run_pdf(db: Session, run_id: int) -> bytes:
    """简易 PDF（纯文本流式），避免中文字体缺失时乱码风险由前端优先用 MD。"""
    text = build_run_markdown(db, run_id)
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4
    y = height - 40
    c.setFont("Helvetica", 9)
    for line in text.splitlines():
        if y < 40:
            c.showPage()
            y = height - 40
        # ASCII 为主；中文可能显示为方框，大赛演示可以前端导出 MD
        safe = line.encode("ascii", errors="replace").decode("ascii")
        c.drawString(40, y, safe[:120])
        y -= 12
    c.save()
    return buf.getvalue()
