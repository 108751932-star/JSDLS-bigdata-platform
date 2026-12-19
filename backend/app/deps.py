"""FastAPI 公共依赖与统一响应格式。"""
from datetime import datetime

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import db
from .security import decode_token

bearer = HTTPBearer(auto_error=False)

ROLE_NAMES = {
    "admin": "中心管理员",
    "center_auditor": "中心审核员",
    "dept_admin": "部门管理员",
    "dept_operator": "部门操作员",
    "sys_admin": "系统管理员",
}


def now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def today() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def ok(data=None, msg: str = "ok", **extra):
    body = {"code": 0, "msg": msg, "data": data}
    body.update(extra)
    return body


def fail(msg: str, code: int = 1, status: int = 400):
    raise HTTPException(status_code=status, detail=msg)


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if cred is None:
        raise HTTPException(status_code=401, detail="未登录或登录已过期")
    payload = decode_token(cred.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="未登录或登录已过期")
    user = db.one("SELECT * FROM sys_user WHERE id=?", (payload.get("uid"),))
    if not user or user["status"] != "active":
        raise HTTPException(status_code=401, detail="账号不存在或已停用")
    org = db.one("SELECT * FROM sys_org WHERE id=?", (user.get("org_id"),)) or {}
    user["org_name"] = org.get("name", "")
    user["role_name"] = ROLE_NAMES.get(user["role_code"], user["role_code"])
    return user


def require_roles(*roles: str):
    def _checker(user: dict = Depends(current_user)) -> dict:
        if "admin" in roles or user["role_code"] in roles:
            return user
        raise HTTPException(status_code=403, detail="当前角色无权执行该操作")

    return _checker


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


def write_log(user: dict | None, module: str, action: str, target: str = "", detail: str = "", ip: str = "127.0.0.1"):
    """写操作日志，供各业务接口调用。"""
    try:
        db.insert("log_operation", {
            "username": user.get("username") if user else "system",
            "real_name": user.get("real_name") if user else "系统",
            "module": module, "action": action, "target": target, "detail": detail,
            "ip": ip, "created_at": now(),
        })
    except Exception:
        pass
