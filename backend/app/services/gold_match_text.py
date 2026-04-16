"""标准答案全文精准匹配：规范化与 keypoints 序列化。"""

from __future__ import annotations

import json
from typing import Any


def normalize_for_exact_match(s: str) -> str:
    """
    用于「字符串完全相等」类比对的规范化：去首尾空白、统一行尾空白。

    @param s 原始文本
    @returns 规范化后的文本
    """
    t = (s or "").strip()
    t = "\n".join(line.rstrip() for line in t.splitlines())
    while "\n\n\n" in t:
        t = t.replace("\n\n\n", "\n\n")
    return t.strip()


def serialize_keypoints_for_match(keypoints: list[Any]) -> str:
    """
    将教评 keypoints 稳定序列化为字符串，便于与参考答案全文比对。

    @param keypoints 模型解析后的 keypoints 列表
    @returns JSON 字符串（ensure_ascii=False，结构稳定）
    """
    return json.dumps(keypoints, ensure_ascii=False, sort_keys=True, default=str)


def texts_exact_match(a: str, b: str) -> bool:
    """两段文本在规范化后是否完全一致。"""
    return normalize_for_exact_match(a) == normalize_for_exact_match(b)
