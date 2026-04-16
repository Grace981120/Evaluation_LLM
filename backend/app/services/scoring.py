"""裁判模型评分模式：对选手输出打分。"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.services.llm_client import chat_completion, parse_json_array_or_object


def default_scoring_prompt_text() -> str:
    """从仓库 example 读取默认评分 prompt。"""
    root = Path(__file__).resolve().parents[3]
    p = root / "example" / "prompt" / "评分模式示例prompt.txt"
    try:
        return p.read_text(encoding="utf-8")
    except OSError:
        return "请根据输入输出 JSON：{total_score, dimensions:[{dimension,score,reason,suggestion}]}"


async def run_scoring_judge(
    scoring_prompt: str,
    user_message: str,
    model: str | None = None,
) -> dict[str, Any]:
    """
    调用裁判模型，解析 total_score 与 dimensions。

    @param scoring_prompt 作为 system 角色
    @param user_message 选手输出与上下文描述
    """
    content = await chat_completion(
        [
            {"role": "system", "content": scoring_prompt},
            {"role": "user", "content": user_message},
        ],
        model=model,
        temperature=0.2,
        response_format_json=False,
    )
    parsed = parse_json_array_or_object(content)
    if isinstance(parsed, dict):
        return parsed
    raise ValueError("评分输出须为 JSON 对象")


def build_scoring_user_message(
    contestant_output: str,
    *,
    context_label: str = "选手模型输出",
    asr_excerpt: str | None = None,
) -> str:
    """构造评分 user 文本。"""
    parts = [
        json.dumps({context_label: contestant_output}, ensure_ascii=False),
    ]
    if asr_excerpt and asr_excerpt.strip():
        parts.append("参考课堂 ASR 摘录（若有）：\n" + asr_excerpt[:12000])
    return "\n\n".join(parts)


def parse_total_score_numeric(score_result: dict[str, Any]) -> float | None:
    """从 score_result 抽取 total_score 数值。"""
    raw = score_result.get("total_score")
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    try:
        return float(str(raw).strip())
    except ValueError:
        return None
