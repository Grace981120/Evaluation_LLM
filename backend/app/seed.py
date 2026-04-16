"""维度种子数据与别名。"""

from sqlalchemy.orm import Session

from app.models import Dimension, DimensionGroup, PromptVersion

DEFAULT_DIMENSIONS: list[tuple[str, str, int]] = [
    ("A61", "课堂考勤", 10),
    ("A62_REMIND", "学习状态管理-提醒", 20),
    ("B11", "课程目标", 40),
    ("B21", "课程重难点", 50),
    ("B31", "学科思维", 60),
    ("B32", "学科历史", 70),
    ("B33", "跨学科联系", 80),
    ("B34", "学科前沿", 90),
    ("B51", "理论联系实际", 100),
    ("C41", "课后任务", 110),
    ("C42", "提供扩展资源", 120),
    ("D11", "审辨思维", 130),
    ("D12", "表达能力", 140),
    ("D13", "合作能力", 150),
    ("D14", "课程思政", 160),
]

# standard 文件表头 -> 维度 code（示例与历史命名）
DIMENSION_HEADER_ALIASES: dict[str, str] = {
    "A61 课堂纪律管理": "A61",
    "A61 课堂考勤": "A61",
    "A62 学习状态管理-提醒": "A62_REMIND",
    "A62 学习状态管理-询问": "A62_ASK",
    "B3 学科特点": "B31",
    "C11 教师提问": "D11",
    "C12 反馈评价": "D12",
    "C31 师生互动": "D13",
}


def ensure_default_dimension_group(db: Session) -> DimensionGroup:
    """保证存在默认一级分组「AI教评」。"""
    g = db.query(DimensionGroup).filter(DimensionGroup.name == "AI教评").first()
    if g:
        return g
    g = DimensionGroup(name="AI教评", sort_order=0)
    db.add(g)
    db.commit()
    db.refresh(g)
    return g


def seed_dimensions_if_empty(db: Session) -> None:
    """若尚无维度则插入默认列表。"""
    if db.query(Dimension).first() is not None:
        return
    grp = ensure_default_dimension_group(db)
    for code, name, order in DEFAULT_DIMENSIONS:
        db.add(
            Dimension(
                group_id=grp.id,
                code=code,
                name=name,
                sort_order=order,
                is_active=True,
            )
        )
    db.commit()


def ensure_default_prompt_from_file(db: Session, dimension_code: str, file_path: str, label: str) -> None:
    """从 example 文件创建一条激活版本（若该维度尚无版本）。"""
    dim = db.query(Dimension).filter(Dimension.code == dimension_code).first()
    if not dim:
        return
    if db.query(PromptVersion).filter(PromptVersion.dimension_id == dim.id).first():
        return
    try:
        with open(file_path, encoding="utf-8") as f:
            body = f.read()
    except OSError:
        return
    db.add(
        PromptVersion(
            dimension_id=dim.id,
            version_label=label,
            body_markdown=body,
            is_active=True,
        )
    )
    db.commit()
