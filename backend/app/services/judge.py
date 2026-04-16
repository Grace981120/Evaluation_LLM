"""裁判模型：gold 与预测 keypoints 匹配分级。"""

from __future__ import annotations

import json
from typing import Any

from app.services.llm_client import chat_completion, parse_json_array_or_object

JUDGE_SYSTEM = """你是课堂教评评测的裁判。给定标准答案 gold 列表与模型预测 keypoints 列表，
请为每一对「最可能对应」的 gold 与 pred 判定匹配等级，并标记未匹配的 gold（漏检）与未匹配的 pred（虚警）。

匹配等级枚举（必须使用英文小写）：
- full: 语义与时间依据高度一致，算完全匹配
- partial: 部分一致或时间/表述有偏差
- wrong: 模型识别错误或与 gold 明显不符
- miss: gold 未被任何 pred 覆盖（仅用于 gold 侧，pred_key_index 为 null）

输出严格 JSON 对象，格式如下：
{
  "pairs": [
    {
      "gold_id": <整数或 null>,
      "pred_key_index": <整数从0开始或 null>,
      "match_level": "full|partial|wrong|miss",
      "reason": "<简短理由>"
    }
  ]
}

规则：
1. 每个 gold_id 至多出现在一条 pair 中；每个 pred_key_index 至多出现在一条 pair 中。
2. 无法匹配的 pred 作为一条 pair：gold_id=null, pred_key_index=索引, match_level=wrong 或 partial。
3. 无法匹配的 gold：gold_id=整数, pred_key_index=null, match_level=miss。
"""


def build_judge_user_payload(
    gold_items: list[dict[str, Any]],
    pred_keypoints: list[dict[str, Any]],
) -> str:
    """构造裁判 user 内容。"""
    return json.dumps(
        {"gold_items": gold_items, "pred_keypoints": pred_keypoints},
        ensure_ascii=False,
    )


async def run_judge(
    gold_items: list[dict[str, Any]],
    pred_keypoints: list[dict[str, Any]],
    model: str | None = None,
) -> list[dict[str, Any]]:
    """调用裁判模型，返回 pairs 列表。"""
    content = await chat_completion(
        [
            {"role": "system", "content": JUDGE_SYSTEM},
            {
                "role": "user",
                "content": build_judge_user_payload(gold_items, pred_keypoints),
            },
        ],
        model=model,
        temperature=0.1,
        response_format_json=False,
    )
    parsed = parse_json_array_or_object(content)
    if isinstance(parsed, dict) and "pairs" in parsed:
        return list(parsed["pairs"])
    if isinstance(parsed, list):
        return parsed
    raise ValueError("裁判输出格式无效")
