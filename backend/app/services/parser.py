"""ASR / standard 文本解析。"""

from __future__ import annotations

import re
import zipfile
from dataclasses import dataclass, field
from io import BytesIO
from pathlib import Path

from app.seed import DIMENSION_HEADER_ALIASES

# 文件名：{课程名}_{YYYY-MM-DD}_第N节_asr.txt
ASR_NAME_RE = re.compile(
    r"^(?P<course>.+)_(?P<date>\d{4}-\d{2}-\d{2})_第(?P<idx>\d+)节_asr\.txt$",
)
# 支持 …_standard.txt / .json 与 …_standard_B11.txt（维度 code 提示）
STD_NAME_RE = re.compile(
    r"^(?P<course>.+)_(?P<date>\d{4}-\d{2}-\d{2})_第(?P<idx>\d+)节_standard(?:_(?P<fdim>[A-Za-z0-9_]+))?\.(txt|json)$",
)

TIME_LINE_RE = re.compile(r"^\[(\d{1,2}:\d{2})\](.*)$")


@dataclass
class ParsedLessonKey:
    """从文件名解析的课程/课节键。"""

    course_name: str
    session_date: str
    session_index: int


@dataclass
class ParsedStandardFilename:
    """standard 文件名：课节键 + 可选的维度 code 后缀（如 _standard_B11）。"""

    course_name: str
    session_date: str
    session_index: int
    file_dimension_code: str | None = None


@dataclass
class StandardBlock:
    """单个维度块。"""

    header_line: str
    dimension_code: str | None
    raw_lines: list[str] = field(default_factory=list)


@dataclass
class StandardGoldItem:
    """一条 gold（知识要点 + 引文）。"""

    title_line: str
    evidence_lines: list[str] = field(default_factory=list)


def parse_filename_asr(name: str) -> ParsedLessonKey | None:
    m = ASR_NAME_RE.match(name.strip())
    if not m:
        return None
    return ParsedLessonKey(
        course_name=m.group("course"),
        session_date=m.group("date"),
        session_index=int(m.group("idx")),
    )


def parse_filename_standard_full(name: str) -> ParsedStandardFilename | None:
    m = STD_NAME_RE.match(name.strip())
    if not m:
        return None
    fdim = m.group("fdim")
    return ParsedStandardFilename(
        course_name=m.group("course"),
        session_date=m.group("date"),
        session_index=int(m.group("idx")),
        file_dimension_code=fdim.strip() if fdim else None,
    )


def parse_filename_standard(name: str) -> ParsedLessonKey | None:
    """兼容旧调用：仅返回课节三要素。"""
    p = parse_filename_standard_full(name)
    if not p:
        return None
    return ParsedLessonKey(
        course_name=p.course_name,
        session_date=p.session_date,
        session_index=p.session_index,
    )


def normalize_dimension_header(line: str) -> str:
    return line.strip().replace("\t", " ").strip()


def resolve_dimension_code(header_line: str, known_codes: set[str]) -> str | None:
    """将 standard 文件中的维度标题行解析为维度 code。"""
    norm = normalize_dimension_header(header_line)
    for alias, code in sorted(DIMENSION_HEADER_ALIASES.items(), key=lambda x: -len(x[0])):
        if norm.startswith(alias):
            return code if code in known_codes else None
    parts = norm.split()
    if parts and parts[0] in known_codes:
        return parts[0]
    return None


def split_standard_blocks(text: str, known_codes: set[str]) -> list[StandardBlock]:
    """按维度标题切分 standard 全文。"""
    lines = text.splitlines()
    blocks: list[StandardBlock] = []
    current: StandardBlock | None = None
    for line in lines:
        stripped = line.strip()
        if not stripped:
            if current is not None:
                current.raw_lines.append(line)
            continue
        code = resolve_dimension_code(stripped, known_codes)
        if code is not None:
            if current is not None:
                blocks.append(current)
            current = StandardBlock(header_line=stripped, dimension_code=code, raw_lines=[line])
            continue
        if current is not None:
            current.raw_lines.append(line)
    if current is not None:
        blocks.append(current)
    return blocks


def parse_standard_block_items(block: StandardBlock) -> list[StandardGoldItem]:
    """从单个维度块解析多条「知识要点」条目。"""
    items: list[StandardGoldItem] = []
    current: StandardGoldItem | None = None
    for line in block.raw_lines[1:]:
        s = line.strip()
        if s.startswith("知识要点：") or s.startswith("知识要点:"):
            if current:
                items.append(current)
            current = StandardGoldItem(title_line=s, evidence_lines=[])
        elif s == "暂无数据":
            continue
        elif current is not None:
            current.evidence_lines.append(line.rstrip("\n"))
        elif s and not s.startswith(block.header_line[:3]):
            pass
    if current:
        items.append(current)
    return items


def extract_time_refs_from_evidence(evidence_lines: list[str]) -> tuple[str, list[dict[str, str]]]:
    """合并引文行并提取 [mm:ss] 时间戳。"""
    refs: list[dict[str, str]] = []
    buf: list[str] = []
    for ln in evidence_lines:
        m = TIME_LINE_RE.match(ln.strip())
        if m:
            refs.append({"time": m.group(1), "text": m.group(2).strip()})
            buf.append(ln.strip())
        elif ln.strip():
            buf.append(ln.strip())
    return "\n".join(buf), refs


def list_zip_members(data: bytes) -> list[str]:
    with zipfile.ZipFile(BytesIO(data)) as zf:
        return [n for n in zf.namelist() if not n.endswith("/")]


def read_zip_member(data: bytes, name: str) -> bytes:
    with zipfile.ZipFile(BytesIO(data)) as zf:
        return zf.read(name)


def read_text_file(path: Path) -> str:
    return path.read_text(encoding="utf-8")
