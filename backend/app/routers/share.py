"""数据共享开放管理系统 + 公共数据开放网站：资源申请审批、共享任务、数据异议、开放服务。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/share", tags=["共享开放管理"])

STATUS_TEXT = {"pending_center": "待中心审核", "pending_provider": "待提供部门审核", "approved": "已通过", "rejected": "已退回", "withdrawn": "已撤销"}
OBJ_TEXT = {"pending": "待受理", "accepted": "已受理", "processing": "处理中", "replied": "已反馈", "closed": "已办结"}


def _add_message(title: str, content: str, msg_type: str, sender: str, receiver: str, org: str, link: str, level: str = "普通"):
    db.insert("message", {"title": title, "content": content, "msg_type": msg_type, "sender": sender, "receiver": receiver,
                          "receiver_org": org, "level": level, "status": "unread", "biz_link": link, "created_at": now()})


def _username_of(real_name: str, default: str = "admin") -> str:
    u = db.one("SELECT username FROM sys_user WHERE real_name=?", (real_name,))
    return u["username"] if u else default


# ---------------- 资源申请 / 审批 ----------------
@router.get("/orders")
def list_orders(status: str = "", scope: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if scope:
        where.append("scope=?")
        params.append(scope)
    if keyword:
        where.append("(order_no LIKE ? OR resource_name LIKE ? OR apply_org LIKE ? OR provider_dept LIKE ?)")
        params += [f"%{keyword}%"] * 4
    data, total = db.paginate(f"SELECT * FROM apply_order WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["status_text"] = STATUS_TEXT.get(d["status"], d["status"])
    counts = {r["status"]: r["value"] for r in db.rows("SELECT status, COUNT(*) AS value FROM apply_order GROUP BY status")}
    return ok({"list": data, "total": total, "counts": counts})


@router.get("/orders/{order_id}")
def get_order(order_id: int, user: dict = Depends(current_user)):
    o = db.one("SELECT * FROM apply_order WHERE id=?", (order_id,))
    if not o:
        fail("申请单不存在", status=404)
    o["status_text"] = STATUS_TEXT.get(o["status"], o["status"])
    o["logs"] = db.rows("SELECT * FROM apply_log WHERE order_id=? ORDER BY id", (order_id,))
    return ok(o)


class OrderBody(BaseModel):
    resource_id: int
    purpose: str
    scope: str = "共享"
    freq: str = "每日"
    expire_months: int = 12


@router.post("/orders")
def create_order(body: OrderBody, request: Request, user: dict = Depends(current_user)):
    r = db.one("SELECT * FROM resource_item WHERE id=?", (body.resource_id,))
    if not r:
        fail("资源不存在", status=404)
    if not body.purpose.strip():
        fail("请填写申请用途")
    if body.scope == "共享" and r["provider_dept"] == user.get("org_name"):
        fail("不能申请本部门提供的资源")
    if body.scope == "共享" and r["res_type"] == "库表":
        pass
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM apply_order")
    order_no = f"SQ2026{seq:05d}"
    from datetime import datetime, timedelta
    expire = (datetime.now() + timedelta(days=30 * body.expire_months)).strftime("%Y-%m-%d")
    oid = db.insert("apply_order", {
        "order_no": order_no, "resource_id": r["id"], "resource_name": r["name"], "res_type": r["res_type"],
        "apply_org": user.get("org_name", ""), "apply_user": user["real_name"], "provider_dept": r["provider_dept"],
        "purpose": body.purpose.strip(), "scope": body.scope, "freq": body.freq, "status": "pending_center",
        "current_node": "大数据中心审核", "expire_at": expire, "created_at": now(), "updated_at": now(),
    })
    db.insert("apply_log", {"order_id": oid, "node": "申请发起", "action": "提交", "operator": user["real_name"], "comment": body.purpose.strip(), "created_at": now()})
    if body.scope == "共享":
        db.insert("todo", {"title": f"{user.get('org_name')}申请{body.scope}“{r['name']}”待审核", "todo_type": "资源申请", "biz_module": "share", "biz_id": oid, "org_name": user.get("org_name", ""), "assignee": "admin", "status": "pending", "priority": "普通", "due_at": now()[:10], "created_at": now()})
        _add_message("资源申请待审核", f"{user.get('org_name')}申请共享“{r['name']}”，请及时审核。", "待办提醒", "共享开放管理系统", "admin", "省大数据管理中心", "#/share/approval")
    write_log(user, "数据共享开放管理", "发起资源申请", order_no, r["name"], client_ip(request))
    return ok({"id": oid, "order_no": order_no}, msg="申请已提交，等待大数据中心审核")


class AuditBody(BaseModel):
    comment: str = ""


@router.post("/orders/{order_id}/approve")
def approve_order(order_id: int, body: AuditBody, request: Request, user: dict = Depends(current_user)):
    o = db.one("SELECT * FROM apply_order WHERE id=?", (order_id,))
    if not o:
        fail("申请单不存在", status=404)
    if o["status"] == "pending_center":
        if user["role_code"] not in ("admin", "center_auditor"):
            fail("当前节点需大数据中心审核员处理", status=403)
        db.update("apply_order", order_id, {"status": "pending_provider", "current_node": "资源提供部门审核", "updated_at": now()})
        db.insert("apply_log", {"order_id": order_id, "node": "大数据中心审核", "action": "通过", "operator": user["real_name"], "comment": body.comment or "同意，转资源提供部门审核。", "created_at": now()})
        db.run("UPDATE todo SET status='done' WHERE biz_module='share' AND biz_id=? AND status='pending'", (order_id,))
        prov_user = _username_of(db.scalar("SELECT real_name FROM sys_user WHERE org_id=(SELECT id FROM sys_org WHERE name=?) AND role_code='dept_admin'", (o["provider_dept"],), default=""), "deptadmin")
        _add_message("资源申请待部门审核", f"{o['apply_org']}申请“{o['resource_name']}”，请提供部门审核。", "待办提醒", "共享开放管理系统", prov_user, o["provider_dept"], "#/share/approval")
        db.insert("todo", {"title": f"{o['apply_org']}申请“{o['resource_name']}”待部门审核", "todo_type": "资源申请", "biz_module": "share", "biz_id": order_id, "org_name": o["provider_dept"], "assignee": "deptadmin", "status": "pending", "priority": "普通", "due_at": now()[:10], "created_at": now()})
        write_log(user, "数据共享开放管理", "审核资源申请（中心）", o["order_no"], body.comment, client_ip(request))
        return ok(msg="已通过，转资源提供部门审核")
    if o["status"] == "pending_provider":
        if user["role_code"] not in ("admin", "dept_admin", "center_auditor"):
            fail("当前节点需资源提供部门管理员处理", status=403)
        db.update("apply_order", order_id, {"status": "approved", "current_node": "已完成", "remark": body.comment, "updated_at": now()})
        db.insert("apply_log", {"order_id": order_id, "node": "资源提供部门审核", "action": "通过", "operator": user["real_name"], "comment": body.comment or "同意提供数据。", "created_at": now()})
        db.run("UPDATE todo SET status='done' WHERE biz_module='share' AND biz_id=? AND status='pending'", (order_id,))
        seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM share_task")
        while db.one("SELECT id FROM share_task WHERE task_no=?", (f"RW2026{seq:04d}",)):
            seq += 1
        db.insert("share_task", {"task_no": f"RW2026{seq:04d}", "order_id": order_id, "resource_name": o["resource_name"], "mode": o["res_type"],
                                 "freq": o["freq"], "status": "running", "progress": 10, "last_run_at": now(),
                                 "total_rows": 0, "today_rows": 0, "owner": "李运维", "created_at": now()})
        _add_message("资源申请已通过", f"您申请的“{o['resource_name']}”已通过审核，共享任务已自动创建。", "待办提醒", "共享开放管理系统", _username_of(o["apply_user"], "dept"), o["apply_org"], "#/share/my")
        write_log(user, "数据共享开放管理", "审核资源申请（部门）", o["order_no"], body.comment, client_ip(request))
        return ok(msg="审核通过，共享任务已自动创建")
    fail("当前状态不允许审核")


@router.post("/orders/{order_id}/reject")
def reject_order(order_id: int, body: AuditBody, request: Request, user: dict = Depends(current_user)):
    o = db.one("SELECT * FROM apply_order WHERE id=?", (order_id,))
    if not o:
        fail("申请单不存在", status=404)
    if o["status"] not in ("pending_center", "pending_provider"):
        fail("当前状态不允许退回")
    node = "大数据中心审核" if o["status"] == "pending_center" else "资源提供部门审核"
    db.update("apply_order", order_id, {"status": "rejected", "current_node": "已退回", "remark": body.comment, "updated_at": now()})
    db.insert("apply_log", {"order_id": order_id, "node": node, "action": "退回", "operator": user["real_name"], "comment": body.comment or "材料不符合要求，退回。", "created_at": now()})
    db.run("UPDATE todo SET status='done' WHERE biz_module='share' AND biz_id=? AND status='pending'", (order_id,))
    _add_message("资源申请被退回", f"您申请的“{o['resource_name']}”被退回：{body.comment or '材料不符合要求'}。", "待办提醒", "共享开放管理系统", _username_of(o["apply_user"], "dept"), o["apply_org"], "#/share/my")
    write_log(user, "数据共享开放管理", "退回资源申请", o["order_no"], body.comment, client_ip(request))
    return ok(msg="已退回")


@router.post("/orders/{order_id}/withdraw")
def withdraw_order(order_id: int, request: Request, user: dict = Depends(current_user)):
    o = db.one("SELECT * FROM apply_order WHERE id=?", (order_id,))
    if not o:
        fail("申请单不存在", status=404)
    if o["status"] not in ("pending_center", "pending_provider"):
        fail("仅审批中的申请可以撤销")
    db.update("apply_order", order_id, {"status": "withdrawn", "current_node": "已撤销", "updated_at": now()})
    db.insert("apply_log", {"order_id": order_id, "node": "申请撤销", "action": "撤销", "operator": user["real_name"], "comment": "申请人主动撤销", "created_at": now()})
    db.run("UPDATE todo SET status='done' WHERE biz_module='share' AND biz_id=? AND status='pending'", (order_id,))
    write_log(user, "数据共享开放管理", "撤销资源申请", o["order_no"], "", client_ip(request))
    return ok(msg="申请已撤销")


# ---------------- 共享任务 ----------------
@router.get("/tasks")
def list_tasks(status: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(task_no LIKE ? OR resource_name LIKE ?)")
        params += [f"%{keyword}%"] * 2
    data, total = db.paginate(f"SELECT * FROM share_task WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


@router.post("/tasks/{task_id}/toggle")
def toggle_task(task_id: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM share_task WHERE id=?", (task_id,))
    if not t:
        fail("任务不存在", status=404)
    new_status = "paused" if t["status"] == "running" else "running"
    db.update("share_task", task_id, {"status": new_status})
    write_log(user, "数据共享开放管理", "暂停共享任务" if new_status == "paused" else "恢复共享任务", t["task_no"], "", client_ip(request))
    return ok(msg="任务已暂停" if new_status == "paused" else "任务已恢复")


# ---------------- 数据异议 ----------------
@router.get("/objections")
def list_objections(status: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(no LIKE ? OR resource_name LIKE ? OR apply_org LIKE ?)")
        params += [f"%{keyword}%"] * 3
    data, total = db.paginate(f"SELECT * FROM objection WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["status_text"] = OBJ_TEXT.get(d["status"], d["status"])
    return ok({"list": data, "total": total})


class ObjectionBody(BaseModel):
    resource_name: str
    apply_org: str = ""
    obj_type: str = "信息错误"
    description: str


@router.post("/objections")
def create_objection(body: ObjectionBody, request: Request, user: dict = Depends(current_user)):
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM objection")
    r = db.one("SELECT provider_dept FROM resource_item WHERE name=?", (body.resource_name,)) or {}
    oid = db.insert("objection", {"no": f"YY2026{seq:04d}", "resource_name": body.resource_name, "apply_org": body.apply_org or user.get("org_name", ""),
                                  "obj_type": body.obj_type, "description": body.description, "status": "pending", "provider_dept": r.get("provider_dept", ""),
                                  "handler": "", "reply": "", "created_at": now(), "updated_at": now()})
    write_log(user, "数据共享开放管理", "提交数据异议", body.resource_name, body.obj_type, client_ip(request))
    return ok({"id": oid}, msg="数据异议已提交")


@router.post("/objections/{obj_id}/action")
def objection_action(obj_id: int, request: Request, user: dict = Depends(current_user), action: str = "", reply: str = ""):
    o = db.one("SELECT * FROM objection WHERE id=?", (obj_id,))
    if not o:
        fail("异议不存在", status=404)
    if action == "accept" and o["status"] == "pending":
        db.update("objection", obj_id, {"status": "accepted", "handler": user["real_name"], "updated_at": now()})
        msg = "已受理"
    elif action == "reply" and o["status"] in ("pending", "accepted", "processing"):
        if not reply.strip():
            fail("请填写反馈内容")
        db.update("objection", obj_id, {"status": "replied", "handler": user["real_name"], "reply": reply.strip(), "updated_at": now()})
        msg = "已反馈"
    elif action == "close" and o["status"] in ("replied", "processing", "accepted"):
        db.update("objection", obj_id, {"status": "closed", "updated_at": now()})
        msg = "已办结"
    else:
        fail("当前状态不允许该操作")
    write_log(user, "数据共享开放管理", f"数据异议-{msg}", o["no"], reply, client_ip(request))
    return ok(msg=msg)


# ---------------- 公共数据开放网站 ----------------
@router.get("/open/services")
def list_open_services(keyword: str = "", category: str = "", page: int = 1, page_size: int = 9, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(name LIKE ? OR description LIKE ?)")
        params += [f"%{keyword}%"] * 2
    if category:
        where.append("category=?")
        params.append(category)
    data, total = db.paginate(f"SELECT * FROM open_service WHERE {' AND '.join(where)}", params, page, page_size, "calls DESC")
    cats = db.rows("SELECT category AS name, COUNT(*) AS value FROM open_service GROUP BY category ORDER BY value DESC")
    return ok({"list": data, "total": total, "categories": cats})


@router.get("/open/overview")
def open_overview(user: dict = Depends(current_user)):
    summary = {
        "service_total": db.scalar("SELECT COUNT(*) FROM open_service"),
        "calls_total": db.scalar("SELECT COALESCE(SUM(calls),0) FROM open_service"),
        "applies_total": db.scalar("SELECT COALESCE(SUM(applies),0) FROM open_service"),
        "open_catalog": db.scalar("SELECT COUNT(*) FROM catalog_item WHERE open_type IN ('无条件开放','有条件开放') AND status='online'"),
        "open_dept": db.scalar("SELECT COUNT(DISTINCT provider_dept) FROM open_service"),
    }
    top = db.rows("SELECT name, category, calls, applies, provider_dept, method, path FROM open_service ORDER BY calls DESC LIMIT 8")
    cats = db.rows("SELECT category AS name, COUNT(*) AS value FROM open_service GROUP BY category ORDER BY value DESC")
    monthly = db.rows("SELECT period, value FROM stat_metric WHERE metric='开放调用量(万次)' ORDER BY period")
    return ok({"summary": summary, "top": top, "cats": cats, "monthly": monthly})


class OpenApplyBody(BaseModel):
    purpose: str
    applicant: str = ""


@router.post("/open/services/{sid}/apply")
def apply_open_service(sid: int, body: OpenApplyBody, request: Request, user: dict = Depends(current_user)):
    s = db.one("SELECT * FROM open_service WHERE id=?", (sid,))
    if not s:
        fail("服务不存在", status=404)
    if not body.purpose.strip():
        fail("请填写使用用途")
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM apply_order")
    order_no = f"KFSQ2026{seq:05d}"
    oid = db.insert("apply_order", {"order_no": order_no, "resource_id": sid, "resource_name": s["name"], "res_type": "接口",
                                    "apply_org": user.get("org_name", "") or "社会公众", "apply_user": body.applicant or user["real_name"],
                                    "provider_dept": s["provider_dept"], "purpose": body.purpose.strip(), "scope": "开放",
                                    "freq": "实时", "status": "pending_center", "current_node": "大数据中心审核",
                                    "expire_at": "", "created_at": now(), "updated_at": now()})
    db.insert("apply_log", {"order_id": oid, "node": "开放申请", "action": "提交", "operator": user["real_name"], "comment": body.purpose.strip(), "created_at": now()})
    write_log(user, "公共数据开放网站", "申请开放服务", s["name"], body.purpose, client_ip(request))
    return ok({"id": oid, "order_no": order_no}, msg="开放服务申请已提交")
