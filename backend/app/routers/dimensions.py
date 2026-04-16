"""维度分组、评测指标与提示词版本 API。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Dimension, DimensionGroup, PromptVersion, StandardItem
from app.schemas import (
    DimensionCreate,
    DimensionGroupCreate,
    DimensionGroupOut,
    DimensionGroupUpdate,
    DimensionOut,
    DimensionUpdate,
    PromptVersionCreate,
    PromptVersionOut,
    PromptVersionUpdate,
)

# 指标 CRUD 与提示词（挂载在 /api/dimensions 下）
dim_router = APIRouter(tags=["dimensions"])

# 一级分组 CRUD（挂载在 /api 根下，与 /api/dimensions 并列）
group_router = APIRouter(tags=["dimension-groups"])

# 兼容旧代码：历史上 main 引用 dimensions.router（与 dim_router 同一对象）
router = dim_router


def _dimension_out(d: Dimension, group_name: str) -> DimensionOut:
    return DimensionOut(
        id=d.id,
        group_id=d.group_id,
        group_name=group_name,
        code=d.code,
        name=d.name,
        sort_order=d.sort_order,
        is_active=d.is_active,
    )


@group_router.get("/dimension-groups", response_model=list[DimensionGroupOut])
def list_dimension_groups(db: Session = Depends(get_db)) -> list[DimensionGroup]:
    return db.query(DimensionGroup).order_by(DimensionGroup.sort_order, DimensionGroup.id).all()


@group_router.post("/dimension-groups", response_model=DimensionGroupOut)
def create_dimension_group(
    body: DimensionGroupCreate,
    db: Session = Depends(get_db),
) -> DimensionGroup:
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "名称不能为空")
    g = DimensionGroup(name=name, sort_order=body.sort_order)
    db.add(g)
    db.commit()
    db.refresh(g)
    return g


@group_router.patch("/dimension-groups/{gid}", response_model=DimensionGroupOut)
def update_dimension_group(
    gid: int,
    body: DimensionGroupUpdate,
    db: Session = Depends(get_db),
) -> DimensionGroup:
    g = db.query(DimensionGroup).filter(DimensionGroup.id == gid).first()
    if not g:
        raise HTTPException(404)
    if body.name is not None:
        nn = body.name.strip()
        if not nn:
            raise HTTPException(400, "名称不能为空")
        g.name = nn
    if body.sort_order is not None:
        g.sort_order = body.sort_order
    db.commit()
    db.refresh(g)
    return g


@group_router.delete("/dimension-groups/{gid}")
def delete_dimension_group(gid: int, db: Session = Depends(get_db)) -> dict[str, str]:
    if db.query(Dimension).filter(Dimension.group_id == gid).first():
        raise HTTPException(400, "分组下仍有评测指标，请先迁移或删除指标")
    g = db.query(DimensionGroup).filter(DimensionGroup.id == gid).first()
    if not g:
        raise HTTPException(404)
    db.delete(g)
    db.commit()
    return {"ok": "true"}


@dim_router.get("", response_model=list[DimensionOut])
def list_dimensions(
    include_inactive: bool = Query(False, description="为 true 时包含已停用维度（提示词管理用）"),
    db: Session = Depends(get_db),
) -> list[DimensionOut]:
    q = (
        db.query(Dimension)
        .options(joinedload(Dimension.group))
        .join(DimensionGroup, Dimension.group_id == DimensionGroup.id)
        .order_by(DimensionGroup.sort_order, DimensionGroup.id, Dimension.sort_order, Dimension.id)
    )
    if not include_inactive:
        q = q.filter(Dimension.is_active.is_(True))
    rows = q.all()
    return [
        _dimension_out(d, d.group.name if d.group else "")
        for d in rows
    ]


@dim_router.post("", response_model=DimensionOut)
def create_dimension(
    body: DimensionCreate,
    db: Session = Depends(get_db),
) -> DimensionOut:
    if not db.query(DimensionGroup).filter(DimensionGroup.id == body.group_id).first():
        raise HTTPException(404, "一级分组不存在")
    if db.query(Dimension).filter(Dimension.code == body.code).first():
        raise HTTPException(400, "code 已存在")
    d = Dimension(
        group_id=body.group_id,
        code=body.code.strip(),
        name=body.name.strip(),
        sort_order=body.sort_order,
        is_active=True,
    )
    db.add(d)
    db.commit()
    db.refresh(d)
    g = db.query(DimensionGroup).filter(DimensionGroup.id == d.group_id).first()
    return _dimension_out(d, g.name if g else "")


@dim_router.patch("/{dim_id}", response_model=DimensionOut)
def update_dimension(
    dim_id: int,
    body: DimensionUpdate,
    db: Session = Depends(get_db),
) -> DimensionOut:
    d = db.query(Dimension).filter(Dimension.id == dim_id).first()
    if not d:
        raise HTTPException(404)
    data = body.model_dump(exclude_unset=True)
    if "group_id" in data and data["group_id"] is not None:
        if not db.query(DimensionGroup).filter(DimensionGroup.id == data["group_id"]).first():
            raise HTTPException(404, "一级分组不存在")
        d.group_id = data["group_id"]
    if "code" in data and data["code"] is not None:
        new_code = str(data["code"]).strip()
        if not new_code:
            raise HTTPException(400, "code 不能为空")
        if new_code != d.code and db.query(Dimension).filter(Dimension.code == new_code).first():
            raise HTTPException(400, "code 已存在")
        d.code = new_code
    if "name" in data and data["name"] is not None:
        d.name = str(data["name"]).strip()
    if "sort_order" in data and data["sort_order"] is not None:
        d.sort_order = data["sort_order"]
    if "is_active" in data and data["is_active"] is not None:
        d.is_active = data["is_active"]
    db.commit()
    db.refresh(d)
    g = db.query(DimensionGroup).filter(DimensionGroup.id == d.group_id).first()
    return _dimension_out(d, g.name if g else "")


@dim_router.delete("/{dim_id}")
def delete_dimension(dim_id: int, db: Session = Depends(get_db)) -> dict[str, str]:
    if db.query(StandardItem).filter(StandardItem.dimension_id == dim_id).first():
        raise HTTPException(400, "维度已被 standard 引用，无法删除")
    db.query(PromptVersion).filter(PromptVersion.dimension_id == dim_id).delete()
    db.query(Dimension).filter(Dimension.id == dim_id).delete()
    db.commit()
    return {"ok": "true"}


@dim_router.get("/{dim_id}/prompts", response_model=list[PromptVersionOut])
def list_prompts(dim_id: int, db: Session = Depends(get_db)) -> list[PromptVersion]:
    return (
        db.query(PromptVersion)
        .filter(PromptVersion.dimension_id == dim_id)
        .order_by(PromptVersion.created_at.desc())
        .all()
    )


@dim_router.post("/{dim_id}/prompts", response_model=PromptVersionOut)
def create_prompt(
    dim_id: int,
    body: PromptVersionCreate,
    db: Session = Depends(get_db),
) -> PromptVersion:
    if not db.query(Dimension).filter(Dimension.id == dim_id).first():
        raise HTTPException(404)
    if body.is_active:
        db.query(PromptVersion).filter(PromptVersion.dimension_id == dim_id).update(
            {"is_active": False}
        )
    pv = PromptVersion(
        dimension_id=dim_id,
        version_label=body.version_label,
        body_markdown=body.body_markdown,
        is_active=body.is_active,
    )
    db.add(pv)
    db.commit()
    db.refresh(pv)
    return pv


@dim_router.patch("/{dim_id}/prompts/{pid}/activate", response_model=PromptVersionOut)
def activate_prompt(dim_id: int, pid: int, db: Session = Depends(get_db)) -> PromptVersion:
    pv = (
        db.query(PromptVersion)
        .filter(PromptVersion.id == pid, PromptVersion.dimension_id == dim_id)
        .first()
    )
    if not pv:
        raise HTTPException(404)
    db.query(PromptVersion).filter(PromptVersion.dimension_id == dim_id).update(
        {"is_active": False}
    )
    pv.is_active = True
    db.commit()
    db.refresh(pv)
    return pv


@dim_router.patch("/{dim_id}/prompts/{pid}", response_model=PromptVersionOut)
def update_prompt(
    dim_id: int,
    pid: int,
    payload: PromptVersionUpdate,
    db: Session = Depends(get_db),
) -> PromptVersion:
    """更新提示词版本正文或标签。"""
    pv = (
        db.query(PromptVersion)
        .filter(PromptVersion.id == pid, PromptVersion.dimension_id == dim_id)
        .first()
    )
    if not pv:
        raise HTTPException(404)
    if payload.version_label is not None:
        pv.version_label = payload.version_label
    if payload.body_markdown is not None:
        pv.body_markdown = payload.body_markdown
    db.commit()
    db.refresh(pv)
    return pv


@dim_router.delete("/{dim_id}/prompts/{pid}")
def delete_prompt(dim_id: int, pid: int, db: Session = Depends(get_db)) -> dict[str, str]:
    pv = (
        db.query(PromptVersion)
        .filter(PromptVersion.id == pid, PromptVersion.dimension_id == dim_id)
        .first()
    )
    if not pv:
        raise HTTPException(404)
    db.delete(pv)
    db.commit()
    return {"ok": "true"}
