"""教评维度生成：根据提示词与 ASR 调用模型。"""

from __future__ import annotations

import json
from typing import Any

from app.config import get_settings
from app.services.llm_client import chat_completion, parse_json_array_or_object


async def generate_dimension_json(
    prompt_markdown: str,
    asr_text: str,
    dimension_display_name: str,
    model: str | None = None,
) -> tuple[str, list[dict[str, Any]]]:
    """
    调用模型输出教评 JSON。

    @returns (raw_text, parsed_keypoints_list) — parsed 为顶层数组中首元素的 keypoints 或兼容结构
    """
    s = get_settings()
    user = (
        f"以下为本节课 ASR 文本：\n\n{asr_text}\n\n"
        f"请严格按照提示词要求，仅针对维度「{dimension_display_name}」输出 JSON。"
    )
    content = await chat_completion(
        [
            {"role": "system", "content": prompt_markdown},
            {"role": "user", "content": user},
        ],
        model=model or s.generation_model,
        temperature=0.3,
        response_format_json=False,
    )
    parsed = parse_json_array_or_object(content)
    keypoints: list[dict[str, Any]] = []
    if isinstance(parsed, list) and parsed:
        first = parsed[0]
        if isinstance(first, dict) and "keypoints" in first:
            keypoints = list(first["keypoints"])
    elif isinstance(parsed, dict) and "keypoints" in parsed:
        keypoints = list(parsed["keypoints"])
    return content, keypoints
