"""应用入口：注册路由、初始化数据库、托管前端静态资源。"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .config import APP_NAME, APP_VERSION, FRONTEND_DIR
from .routers import auth, catalog, collect, demand, evaluation, monitor, portal, search, share, system, tag
from .seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    seed_if_empty()
    yield


app = FastAPI(title=APP_NAME, version=APP_VERSION, lifespan=lifespan, docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    return JSONResponse(status_code=exc.status_code, content={"code": exc.status_code, "msg": str(exc.detail), "data": None})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    msg = "参数校验失败"
    if errors:
        loc = ".".join(str(x) for x in errors[0].get("loc", []) if x != "body")
        msg = f"参数校验失败：{loc} {errors[0].get('msg', '')}"
    return JSONResponse(status_code=422, content={"code": 422, "msg": msg, "data": None})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=500, content={"code": 500, "msg": f"服务器内部错误：{exc}", "data": None})


for r in (auth.router, portal.router, catalog.router, share.router, collect.router, demand.router, monitor.router, evaluation.router, tag.router, system.router, search.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"code": 0, "msg": "ok", "data": {"app": APP_NAME, "version": APP_VERSION}}


# 前端静态资源（放在最后，避免覆盖 /api 路由）
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
