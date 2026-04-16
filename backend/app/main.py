"""FastAPI 应用入口。"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.config import get_settings
from app.database import Base, engine
from app.routers import courses, dashboard, dimensions, eval_router, import_router, report_router
from app.seed import (
    ensure_default_dimension_group,
    ensure_default_prompt_from_file,
    seed_dimensions_if_empty,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """启动时建表、种子数据。"""
    Base.metadata.create_all(bind=engine)
    from app.database import SessionLocal

    db = SessionLocal()
    try:
        ensure_default_dimension_group(db)
        seed_dimensions_if_empty(db)
        root = Path(__file__).resolve().parents[2]
        ex_prompt = root / "example" / "prompt"
        if ex_prompt.is_dir():
            mapping = [
                ("B51", ex_prompt / "B51 理论联系实际-250825.txt", "250825"),
                ("B33", ex_prompt / "B33 跨学科联系-250221.txt", "250221"),
                ("A61", ex_prompt / "A61 课堂纪律管理-20250620.txt", "20250620"),
            ]
            for code, path, label in mapping:
                if path.is_file():
                    ensure_default_prompt_from_file(db, code, str(path), label)
    finally:
        db.close()
    yield


app = FastAPI(title="教评 LLM 评测框架", lifespan=lifespan)
settings = get_settings()
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dimensions.dim_router, prefix="/api/dimensions")
app.include_router(dimensions.group_router, prefix="/api")
app.include_router(courses.router, prefix="/api")
app.include_router(import_router.router, prefix="/api")
app.include_router(eval_router.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(report_router.router, prefix="/api")


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    """浏览器访问根路径时进入 API 文档，避免误报 404。"""
    return RedirectResponse(url="/docs", status_code=307)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
