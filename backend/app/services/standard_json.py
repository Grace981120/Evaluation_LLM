"""教评标准答案 JSON（与 example B11 结构一致）校验与归一化。"""

from __future__ import annotations

import json
import re
from typing import Optional, Union

from pydantic import BaseModel, field_validator

from app.seed import DIMENSION_HEADER_ALIASES


class StandardJsonReference(BaseModel):
    """单条时间戳引文。"""

    text: str
    time: str

    @field_validator("text", "time")
    @classmethod
    def strip_nonempty(cls, v: str) -> str:
        s = v.strip() if isinstance(v, str) else str(v)
        if not s:
            raise ValueError("references 中 text、time 不能为空")
        return s


class StandardJsonKeypoint(BaseModel):
    """以 title 为粒度的一条要点。"""

    title: str
    references: list[StandardJsonReference]
    hash: Optional[str] = None
    reason: Optional[str] = None
    confidence: Optional[Union[float, str, int]] = None

    @field_validator("title")
    @classmethod
    def title_nonempty(cls, v: str) -> str:
        s = v.strip() if isinstance(v, str) else str(v)
        if not s:
            raise ValueError("keypoint.title 不能为空")
        return s

    @field_validator("references")
    @classmethod
    def refs_min_one(cls, v: list[StandardJsonReference]) -> list[StandardJsonReference]:
        if not v:
            raise ValueError("keypoint.references 至少包含一项")
        return v


class StandardJsonBlock(BaseModel):
    """文件中的一个维度块。"""

    keypoints: list[StandardJsonKeypoint]
    name: Optional[str] = None

    @field_validator("keypoints")
    @classmethod
    def kp_min_one(cls, v: list[StandardJsonKeypoint]) -> list[StandardJsonKeypoint]:
        if not v:
            raise ValueError("keypoints 不能为空数组")
        return v


def looks_like_standard_json(text: str) -> bool:
    """粗略判断是否为 JSON 数组（避免误判纯文本 standard）。"""
    s = text.lstrip("\ufeff").strip()
    return len(s) > 0 and s[0] == "["


def dimension_code_from_name_field(name: Optional[str], known_codes: set[str]) -> Optional[str]:
    """
    从 JSON 内 name（如「B11 课程目标」）解析维度 code。

    @param name JSON 对象的 name 字段
    @param known_codes 数据库中的维度 code 集合
    """
    if not name or not name.strip():
        return None
    norm = name.strip().replace("\t", " ")
    for alias, code in sorted(DIMENSION_HEADER_ALIASES.items(), key=lambda x: -len(x[0])):
        if norm.startswith(alias) and code in known_codes:
            return code
    first = norm.split()[0] if norm.split() else ""
    if first in known_codes:
        return first
    m = re.match(r"^([A-Za-z0-9_]+)", norm)
    if m and m.group(1) in known_codes:
        return m.group(1)
    return None


def pick_json_block(
    blocks: list[StandardJsonBlock],
    target_dimension_code: Optional[str],
    known_codes: set[str],
) -> StandardJsonBlock:
    """
    顶层多个对象时：优先 name 与 target_dimension_code 匹配的块，否则取第一个。

    @param target_dimension_code 文件名或导入参数指定的 code
    """
    if not blocks:
        raise ValueError("JSON 顶层数组为空")
    if target_dimension_code and target_dimension_code in known_codes:
        for b in blocks:
            code = dimension_code_from_name_field(b.name, known_codes)
            if code == target_dimension_code:
                return b
    return blocks[0]


def parse_standard_json_text(raw: str) -> list[StandardJsonBlock]:
    """
    解析并校验标准答案 JSON 文本。

    @returns 校验后的块列表（通常取 pick_json_block 之一进行导入）
    @raises ValueError 格式或必填字段不满足时
    """
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"JSON 解析失败: {e}") from e
    if not isinstance(data, list):
        raise ValueError("标准答案 JSON 顶层须为数组")
    if not data:
        raise ValueError("标准答案 JSON 数组不能为空")
    out: list[StandardJsonBlock] = []
    for i, item in enumerate(data):
        if not isinstance(item, dict):
            raise ValueError(f"顶层索引 [{i}] 须为对象")
        out.append(StandardJsonBlock.model_validate(item))
    return out


def keypoints_to_db_rows(
    block: StandardJsonBlock,
) -> list[tuple[str, str, list[dict[str, str]]]]:
    """
    将块内 keypoints 转为 StandardItem 入库字段（与示例 JSON 一致：仅有 title + references）。

    @returns (title, evidence_text, time_refs) 每条一条；不再写入 summary（库表列仍存空串以兼容旧库）
    """
    rows: list[tuple[str, str, list[dict[str, str]]]] = []
    for kp in block.keypoints:
        refs_dicts = [{"time": r.time, "text": r.text} for r in kp.references]
        lines = [f"[{r.time}]{r.text}" for r in kp.references]
        evidence = "\n".join(lines)
        title = kp.title[:512]
        rows.append((title, evidence, refs_dicts))
    return rows
