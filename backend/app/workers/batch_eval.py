"""批量评测后台任务。"""

from __future__ import annotations

import asyncio

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import EvalJobItem, EvalRun
from app.services.eval_service import run_single_job_item


async def process_eval_run_async(run_id: int) -> None:
    """顺序处理 run 下所有 queued 的 job item（可中断恢复）。"""
    db = SessionLocal()
    try:
        run = db.query(EvalRun).filter(EvalRun.id == run_id).first()
        if not run:
            return
        db.query(EvalJobItem).filter(
            EvalJobItem.eval_run_id == run_id,
            EvalJobItem.status == "running",
        ).update({"status": "queued"})
        run.status = "running"
        db.commit()
        while True:
            item = (
                db.query(EvalJobItem)
                .filter(
                    EvalJobItem.eval_run_id == run_id,
                    EvalJobItem.status == "queued",
                )
                .order_by(EvalJobItem.id)
                .first()
            )
            if not item:
                break
            await run_single_job_item(db, item.id)
            db.expire_all()
        run = db.query(EvalRun).filter(EvalRun.id == run_id).first()
        if run:
            failed = (
                db.query(EvalJobItem)
                .filter(
                    EvalJobItem.eval_run_id == run_id,
                    EvalJobItem.status == "failed",
                )
                .count()
            )
            run.status = "completed_with_errors" if failed else "completed"
            db.commit()
    finally:
        db.close()


def process_eval_run_background(run_id: int) -> None:
    """在线程/后台任务入口中调用。"""
    asyncio.run(process_eval_run_async(run_id))
