"""认证接口：登录、当前用户、修改密码、个人资料。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log
from ..security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["认证"])


class LoginBody(BaseModel):
    username: str
    password: str


class PasswordBody(BaseModel):
    old_password: str
    new_password: str


class ProfileBody(BaseModel):
    real_name: str | None = None
    phone: str | None = None
    email: str | None = None
    post: str | None = None


@router.post("/login")
def login(body: LoginBody, request: Request):
    ip = client_ip(request)
    user = db.one("SELECT * FROM sys_user WHERE username=?", (body.username.strip(),))
    if not user or not verify_password(body.password, user["password_hash"]):
        db.insert("log_login", {"username": body.username, "real_name": user["real_name"] if user else "", "ip": ip, "result": "失败", "reason": "账号或密码错误", "created_at": now()})
        fail("账号或密码错误", status=401)
    if user["status"] != "active":
        db.insert("log_login", {"username": user["username"], "real_name": user["real_name"], "ip": ip, "result": "失败", "reason": "账号已停用", "created_at": now()})
        fail("账号已停用，请联系系统管理员", status=403)
    org = db.one("SELECT * FROM sys_org WHERE id=?", (user["org_id"],)) or {}
    db.run("UPDATE sys_user SET last_login=? WHERE id=?", (now(), user["id"]))
    db.insert("log_login", {"username": user["username"], "real_name": user["real_name"], "ip": ip, "result": "成功", "reason": "", "created_at": now()})
    token = create_token({"uid": user["id"], "username": user["username"], "role": user["role_code"]})
    info = {k: user[k] for k in ("id", "username", "real_name", "org_id", "post", "phone", "email", "role_code", "status", "last_login")}
    info["org_name"] = org.get("name", "")
    return ok({"token": token, "user": info})


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return ok({k: user[k] for k in ("id", "username", "real_name", "org_id", "org_name", "post", "phone", "email", "role_code", "role_name", "status", "last_login")})


@router.post("/change-password")
def change_password(body: PasswordBody, user: dict = Depends(current_user), request: Request = None):
    if not verify_password(body.old_password, user["password_hash"]):
        fail("原密码不正确")
    if len(body.new_password) < 6:
        fail("新密码长度不能少于 6 位")
    db.run("UPDATE sys_user SET password_hash=? WHERE id=?", (hash_password(body.new_password), user["id"]))
    write_log(user, "个人中心", "修改密码", user["username"], "修改登录密码", client_ip(request) if request else "")
    return ok(msg="密码修改成功，请重新登录")


@router.put("/profile")
def update_profile(body: ProfileBody, user: dict = Depends(current_user), request: Request = None):
    data = {k: v for k, v in body.dict().items() if v is not None}
    if data:
        db.update("sys_user", user["id"], data)
    write_log(user, "个人中心", "修改资料", user["username"], "更新个人资料", client_ip(request) if request else "")
    return ok(msg="个人资料已更新")
