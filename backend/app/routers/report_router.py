"""报告下载。"""

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import EvalRun
from app.services.report_service import build_run_markdown, build_run_pdf

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/runs/{run_id}.md")
def report_md(run_id: int, db: Session = Depends(get_db)) -> PlainTextResponse:
    if not db.query(EvalRun).filter(EvalRun.id == run_id).first():
        raise HTTPException(404)
    md = build_run_markdown(db, run_id)
    return PlainTextResponse(md, media_type="text/markdown; charset=utf-8")


@router.get("/runs/{run_id}.pdf")
def report_pdf(run_id: int, db: Session = Depends(get_db)) -> Response:
    if not db.query(EvalRun).filter(EvalRun.id == run_id).first():
        raise HTTPException(404)
    data = build_run_pdf(db, run_id)
    return Response(content=data, media_type="application/pdf")
