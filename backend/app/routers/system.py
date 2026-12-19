"""统一支撑系统：统一用户（组织/用户/角色/应用）、统一消息（类型/渠道/规则/消息）、统一日志。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log
from ..security import hash_password

router = APIRouter(prefix="/api/system", tags=["统一支撑"])


# ================= 组织 =================
class OrgBody(BaseModel):
    name: str
    code: str = ""
    parent_id: int = 1
    org_type: str = "省级部门"
    contact: str = ""
    phone: str = ""
    sort: int = 0


@router.get("/orgs")
def list_orgs(keyword: str = "", org_type: str = "", user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(o.name LIKE ? OR o.code LIKE ?)")
        params += [f"%{keyword}%"] * 2
    if org_type:
        where.append("o.org_type=?")
        params.append(org_type)
    data = db.rows(f"""SELECT o.*, (SELECT COUNT(*) FROM sys_user u WHERE u.org_id=o.id) AS user_count,
                              (SELECT COUNT(*) FROM catalog_item c WHERE c.org_id=o.id) AS catalog_count,
                              p.name AS parent_name
                       FROM sys_org o LEFT JOIN sys_org p ON p.id=o.parent_id WHERE {' AND '.join(where)} ORDER BY o.sort, o.id""", params)
    return ok(data)


@router.post("/orgs")
def create_org(body: OrgBody, request: Request, user: dict = Depends(current_user)):
    data = body.dict()
    if not data["code"]:
        data["code"] = f"ORG{db.scalar('SELECT COALESCE(MAX(id),0)+1 FROM sys_org'):03d}"
    if db.one("SELECT id FROM sys_org WHERE code=?", (data["code"],)):
        fail("机构编码已存在")
    oid = db.insert("sys_org", data)
    write_log(user, "统一用户管理", "新增组织机构", body.name, data["code"], client_ip(request))
    return ok({"id": oid}, msg="组织机构已创建")


@router.put("/orgs/{oid}")
def update_org(oid: int, body: OrgBody, request: Request, user: dict = Depends(current_user)):
    db.update("sys_org", oid, body.dict())
    write_log(user, "统一用户管理", "修改组织机构", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/orgs/{oid}")
def delete_org(oid: int, request: Request, user: dict = Depends(current_user)):
    if db.scalar("SELECT COUNT(*) FROM sys_user WHERE org_id=?", (oid,)):
        fail("该机构下存在用户，无法删除")
    if db.scalar("SELECT COUNT(*) FROM sys_org WHERE parent_id=?", (oid,)):
        fail("存在下级机构，无法删除")
    db.run("DELETE FROM sys_org WHERE id=?", (oid,))
    write_log(user, "统一用户管理", "删除组织机构", str(oid), "", client_ip(request))
    return ok(msg="已删除")


# ================= 用户 =================
class UserBody(BaseModel):
    username: str
    real_name: str
    org_id: int
    post: str = ""
    phone: str = ""
    email: str = ""
    role_code: str = "dept_operator"
    password: str = ""


@router.get("/users")
def list_users(keyword: str = "", org_id: int = 0, role_code: str = "", status: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(u.username LIKE ? OR u.real_name LIKE ? OR u.phone LIKE ?)")
        params += [f"%{keyword}%"] * 3
    if org_id:
        where.append("u.org_id=?")
        params.append(org_id)
    if role_code:
        where.append("u.role_code=?")
        params.append(role_code)
    if status:
        where.append("u.status=?")
        params.append(status)
    sql = f"""SELECT u.id, u.username, u.real_name, u.org_id, u.post, u.phone, u.email, u.role_code, u.status, u.last_login, u.created_at,
                     o.name AS org_name FROM sys_user u LEFT JOIN sys_org o ON o.id=u.org_id WHERE {' AND '.join(where)}"""
    data, total = db.paginate(sql, params, page, page_size, "u.id")
    role_map = {r["code"]: r["name"] for r in db.rows("SELECT code, name FROM sys_role")}
    for d in data:
        d["role_name"] = role_map.get(d["role_code"], d["role_code"])
    return ok({"list": data, "total": total})


@router.post("/users")
def create_user(body: UserBody, request: Request, user: dict = Depends(current_user)):
    if db.one("SELECT id FROM sys_user WHERE username=?", (body.username,)):
        fail("登录账号已存在")
    pwd = body.password or "123456"
    uid = db.insert("sys_user", {"username": body.username, "password_hash": hash_password(pwd), "real_name": body.real_name, "org_id": body.org_id,
                                 "post": body.post, "phone": body.phone, "email": body.email, "role_code": body.role_code, "status": "active",
                                 "created_at": now()})
    write_log(user, "统一用户管理", "新增用户", body.username, body.real_name, client_ip(request))
    return ok({"id": uid}, msg=f"用户已创建，初始密码：{pwd}")


@router.put("/users/{uid}")
def update_user(uid: int, body: UserBody, request: Request, user: dict = Depends(current_user)):
    target = db.one("SELECT * FROM sys_user WHERE id=?", (uid,))
    if not target:
        fail("用户不存在", status=404)
    if target["username"] == "admin" and body.role_code != "admin":
        fail("不能修改超级管理员的角色")
    data = {"real_name": body.real_name, "org_id": body.org_id, "post": body.post, "phone": body.phone, "email": body.email, "role_code": body.role_code}
    if body.username and body.username != target["username"]:
        if db.one("SELECT id FROM sys_user WHERE username=? AND id<>?", (body.username, uid)):
            fail("登录账号已存在")
        data["username"] = body.username
    db.update("sys_user", uid, data)
    write_log(user, "统一用户管理", "修改用户", target["username"], body.real_name, client_ip(request))
    return ok(msg="已保存")


@router.post("/users/{uid}/reset-password")
def reset_password(uid: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM sys_user WHERE id=?", (uid,))
    if not t:
        fail("用户不存在", status=404)
    db.run("UPDATE sys_user SET password_hash=? WHERE id=?", (hash_password("123456"), uid))
    write_log(user, "统一用户管理", "重置密码", t["username"], "", client_ip(request))
    return ok(msg="密码已重置为 123456")


@router.post("/users/{uid}/toggle")
def toggle_user(uid: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM sys_user WHERE id=?", (uid,))
    if not t:
        fail("用户不存在", status=404)
    if t["username"] == "admin":
        fail("不能停用超级管理员")
    ns = "disabled" if t["status"] == "active" else "active"
    db.run("UPDATE sys_user SET status=? WHERE id=?", (ns, uid))
    write_log(user, "统一用户管理", "启用用户" if ns == "active" else "停用用户", t["username"], "", client_ip(request))
    return ok(msg="已启用" if ns == "active" else "已停用")


@router.get("/roles")
def list_roles(user: dict = Depends(current_user)):
    data = db.rows("SELECT r.*, (SELECT COUNT(*) FROM sys_user u WHERE u.role_code=r.code) AS user_count FROM sys_role r ORDER BY r.rowid")
    return ok(data)


# ================= 应用 =================
class AppBody(BaseModel):
    name: str
    code: str
    url: str = ""
    category: str = "业务系统"
    status: str = "enabled"
    sso: int = 1


@router.get("/apps")
def list_apps(keyword: str = "", category: str = "", user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(name LIKE ? OR code LIKE ?)")
        params += [f"%{keyword}%"] * 2
    if category:
        where.append("category=?")
        params.append(category)
    return ok(db.rows(f"SELECT * FROM sys_app WHERE {' AND '.join(where)} ORDER BY id", params))


@router.post("/apps")
def create_app(body: AppBody, request: Request, user: dict = Depends(current_user)):
    if db.one("SELECT id FROM sys_app WHERE code=?", (body.code,)):
        fail("应用编码已存在")
    aid = db.insert("sys_app", {**body.dict(), "created_at": now()})
    write_log(user, "统一用户管理", "注册应用", body.name, body.code, client_ip(request))
    return ok({"id": aid}, msg="应用已注册")


@router.put("/apps/{aid}")
def update_app(aid: int, body: AppBody, request: Request, user: dict = Depends(current_user)):
    db.update("sys_app", aid, body.dict())
    write_log(user, "统一用户管理", "修改应用", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/apps/{aid}")
def delete_app(aid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM sys_app WHERE id=?", (aid,))
    write_log(user, "统一用户管理", "删除应用", str(aid), "", client_ip(request))
    return ok(msg="已删除")


@router.post("/apps/{aid}/toggle")
def toggle_app(aid: int, request: Request, user: dict = Depends(current_user)):
    a = db.one("SELECT * FROM sys_app WHERE id=?", (aid,))
    if not a:
        fail("应用不存在", status=404)
    ns = "disabled" if a["status"] == "enabled" else "enabled"
    db.update("sys_app", aid, {"status": ns})
    write_log(user, "统一用户管理", "启用应用" if ns == "enabled" else "停用应用", a["name"], "", client_ip(request))
    return ok(msg="已启用" if ns == "enabled" else "已停用")


@router.get("/audit")
def list_audit(keyword: str = "", page: int = 1, page_size: int = 15, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(username LIKE ? OR module LIKE ? OR action LIKE ? OR target LIKE ?)")
        params += [f"%{keyword}%"] * 4
    data, total = db.paginate(f"SELECT * FROM log_operation WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


# ================= 统一消息 =================
class MsgTypeBody(BaseModel):
    code: str
    name: str
    source_system: str = ""
    description: str = ""
    enabled: int = 1


@router.get("/msg-types")
def list_msg_types(user: dict = Depends(current_user)):
    data = db.rows("SELECT t.*, (SELECT COUNT(*) FROM msg_rule r WHERE r.msg_type_id=t.id) AS rule_count, (SELECT COUNT(*) FROM message m WHERE m.msg_type=t.name) AS msg_count FROM msg_type t ORDER BY t.id")
    return ok(data)


@router.post("/msg-types")
def create_msg_type(body: MsgTypeBody, request: Request, user: dict = Depends(current_user)):
    if db.one("SELECT id FROM msg_type WHERE code=?", (body.code,)):
        fail("消息类型编码已存在")
    mid = db.insert("msg_type", body.dict())
    write_log(user, "统一消息系统", "新增消息类型", body.name, body.code, client_ip(request))
    return ok({"id": mid}, msg="已创建")


@router.put("/msg-types/{mid}")
def update_msg_type(mid: int, body: MsgTypeBody, request: Request, user: dict = Depends(current_user)):
    db.update("msg_type", mid, body.dict())
    write_log(user, "统一消息系统", "修改消息类型", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/msg-types/{mid}")
def delete_msg_type(mid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM msg_rule WHERE msg_type_id=?", (mid,))
    db.run("DELETE FROM msg_type WHERE id=?", (mid,))
    write_log(user, "统一消息系统", "删除消息类型", str(mid), "", client_ip(request))
    return ok(msg="已删除")


class ChannelBody(BaseModel):
    code: str
    name: str
    channel_type: str = "站内"
    config: str = ""
    enabled: int = 1


@router.get("/msg-channels")
def list_channels(user: dict = Depends(current_user)):
    return ok(db.rows("SELECT * FROM msg_channel ORDER BY id"))


@router.post("/msg-channels")
def create_channel(body: ChannelBody, request: Request, user: dict = Depends(current_user)):
    if db.one("SELECT id FROM msg_channel WHERE code=?", (body.code,)):
        fail("渠道编码已存在")
    cid = db.insert("msg_channel", body.dict())
    write_log(user, "统一消息系统", "新增消息渠道", body.name, body.code, client_ip(request))
    return ok({"id": cid}, msg="已创建")


@router.put("/msg-channels/{cid}")
def update_channel(cid: int, body: ChannelBody, request: Request, user: dict = Depends(current_user)):
    db.update("msg_channel", cid, body.dict())
    write_log(user, "统一消息系统", "修改消息渠道", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/msg-channels/{cid}")
def delete_channel(cid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM msg_channel WHERE id=?", (cid,))
    write_log(user, "统一消息系统", "删除消息渠道", str(cid), "", client_ip(request))
    return ok(msg="已删除")


class MsgRuleBody(BaseModel):
    msg_type_id: int
    channel_ids: str
    template: str = ""
    enabled: int = 1


@router.get("/msg-rules")
def list_msg_rules(user: dict = Depends(current_user)):
    data = db.rows("SELECT r.*, t.name AS type_name FROM msg_rule r LEFT JOIN msg_type t ON t.id=r.msg_type_id ORDER BY r.id")
    chs = {c["code"]: c["name"] for c in db.rows("SELECT code, name FROM msg_channel")}
    for d in data:
        d["channel_names"] = "、".join(chs.get(c, c) for c in (d["channel_ids"] or "").split(",") if c)
    return ok(data)


@router.post("/msg-rules")
def create_msg_rule(body: MsgRuleBody, request: Request, user: dict = Depends(current_user)):
    rid = db.insert("msg_rule", body.dict())
    write_log(user, "统一消息系统", "新增发送规则", str(body.msg_type_id), body.channel_ids, client_ip(request))
    return ok({"id": rid}, msg="已创建")


@router.put("/msg-rules/{rid}")
def update_msg_rule(rid: int, body: MsgRuleBody, request: Request, user: dict = Depends(current_user)):
    db.update("msg_rule", rid, body.dict())
    write_log(user, "统一消息系统", "修改发送规则", str(body.msg_type_id), "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/msg-rules/{rid}")
def delete_msg_rule(rid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM msg_rule WHERE id=?", (rid,))
    write_log(user, "统一消息系统", "删除发送规则", str(rid), "", client_ip(request))
    return ok(msg="已删除")


class SendMsgBody(BaseModel):
    title: str
    content: str
    msg_type: str = "系统消息"
    receiver: str = "all"
    receiver_org: str = "全体用户"
    level: str = "普通"
    biz_link: str = ""


@router.get("/messages")
def list_messages(keyword: str = "", msg_type: str = "", status: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(title LIKE ? OR content LIKE ?)")
        params += [f"%{keyword}%"] * 2
    if msg_type:
        where.append("msg_type=?")
        params.append(msg_type)
    if status:
        where.append("status=?")
        params.append(status)
    data, total = db.paginate(f"SELECT * FROM message WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


@router.post("/messages")
def send_message(body: SendMsgBody, request: Request, user: dict = Depends(current_user)):
    mid = db.insert("message", {**body.dict(), "sender": user["real_name"], "status": "unread", "created_at": now()})
    write_log(user, "统一消息系统", "发送消息", body.title, body.receiver, client_ip(request))
    return ok({"id": mid}, msg="消息已发送")


@router.delete("/messages/{mid}")
def delete_message(mid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM message WHERE id=?", (mid,))
    write_log(user, "统一消息系统", "删除消息", str(mid), "", client_ip(request))
    return ok(msg="已删除")


# ================= 统一日志 =================
LOG_TABLES = {"login": "log_login", "operation": "log_operation", "access": "log_access", "service": "log_service"}


@router.get("/logs/{kind}")
def list_logs(kind: str, keyword: str = "", result: str = "", module: str = "", page: int = 1, page_size: int = 12, user: dict = Depends(current_user)):
    table = LOG_TABLES.get(kind)
    if not table:
        fail("日志类型不存在", status=404)
    where, params = ["1=1"], []
    if keyword:
        cols = {"login": ["username", "real_name", "ip"], "operation": ["username", "real_name", "module", "action", "target"],
                "access": ["username", "real_name", "module", "path"], "service": ["caller", "service_name", "path"]}[kind]
        where.append("(" + " OR ".join(f"{c} LIKE ?" for c in cols) + ")")
        params += [f"%{keyword}%"] * len(cols)
    if result:
        col = "result"
        where.append(f"{col}=?")
        params.append(result)
    if module and kind in ("operation", "access"):
        where.append("module=?")
        params.append(module)
    data, total = db.paginate(f"SELECT * FROM {table} WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


@router.get("/logs-overview")
def logs_overview(user: dict = Depends(current_user)):
    summary = {
        "login_total": db.scalar("SELECT COUNT(*) FROM log_login"), "login_fail": db.scalar("SELECT COUNT(*) FROM log_login WHERE result='失败'"),
        "op_total": db.scalar("SELECT COUNT(*) FROM log_operation"), "access_total": db.scalar("SELECT COUNT(*) FROM log_access"),
        "access_deny": db.scalar("SELECT COUNT(*) FROM log_access WHERE result='越权拦截'"),
        "service_total": db.scalar("SELECT COUNT(*) FROM log_service"), "service_fail": db.scalar("SELECT COUNT(*) FROM log_service WHERE status_code<>200"),
        "avg_duration": round(db.scalar("SELECT COALESCE(AVG(duration_ms),0) FROM log_service"), 0),
    }
    by_module = db.rows("SELECT module AS name, COUNT(*) AS value FROM log_operation GROUP BY module ORDER BY value DESC")
    by_service = db.rows("SELECT service_name AS name, COUNT(*) AS value FROM log_service GROUP BY service_name ORDER BY value DESC LIMIT 8")
    by_day = db.rows("SELECT substr(created_at,1,10) AS name, COUNT(*) AS value FROM log_login GROUP BY substr(created_at,1,10) ORDER BY name")
    return ok({"summary": summary, "by_module": by_module, "by_service": by_service, "by_day": by_day})


# ================= 系统总览 =================
@router.get("/overview")
def system_overview(user: dict = Depends(current_user)):
    return ok({
        "org_total": db.scalar("SELECT COUNT(*) FROM sys_org"), "user_total": db.scalar("SELECT COUNT(*) FROM sys_user"),
        "user_active": db.scalar("SELECT COUNT(*) FROM sys_user WHERE status='active'"), "role_total": db.scalar("SELECT COUNT(*) FROM sys_role"),
        "app_total": db.scalar("SELECT COUNT(*) FROM sys_app"), "app_sso": db.scalar("SELECT COUNT(*) FROM sys_app WHERE sso=1"),
        "msg_total": db.scalar("SELECT COUNT(*) FROM message"), "msg_unread": db.scalar("SELECT COUNT(*) FROM message WHERE status='unread'"),
        "log_total": db.scalar("SELECT (SELECT COUNT(*) FROM log_login)+(SELECT COUNT(*) FROM log_operation)+(SELECT COUNT(*) FROM log_access)+(SELECT COUNT(*) FROM log_service)"),
    })
