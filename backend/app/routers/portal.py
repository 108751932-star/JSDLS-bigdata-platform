"""工作门户：首页总览、待办、通知公告、项目管理、知识中心、我的消息、共享统计分析。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/portal", tags=["工作门户"])


@router.get("/overview")
def overview(user: dict = Depends(current_user)):
    catalog_total = db.scalar("SELECT COUNT(*) FROM catalog_item")
    catalog_online = db.scalar("SELECT COUNT(*) FROM catalog_item WHERE status='online'")
    resource_total = db.scalar("SELECT COUNT(*) FROM resource_item WHERE status='online'")
    apply_total = db.scalar("SELECT COUNT(*) FROM apply_order")
    apply_pending = db.scalar("SELECT COUNT(*) FROM apply_order WHERE status IN ('pending_center','pending_provider')")
    collect_rows = db.scalar("SELECT COALESCE(SUM(rows),0) FROM collect_task")
    open_calls = db.scalar("SELECT COALESCE(SUM(calls),0) FROM open_service")
    demand_total = db.scalar("SELECT COUNT(*) FROM demand")
    demand_done = db.scalar("SELECT COUNT(*) FROM demand WHERE status IN ('supplied','closed')")
    alert_open = db.scalar("SELECT COUNT(*) FROM alert_event WHERE status IN ('open','acked')")

    monthly = db.rows("SELECT metric, period, value FROM stat_metric ORDER BY period")
    series: dict[str, dict] = {}
    for r in monthly:
        series.setdefault(r["metric"], {"name": r["metric"], "periods": [], "values": []})
        series[r["metric"]]["periods"].append(r["period"])
        series[r["metric"]]["values"].append(r["value"])

    type_dist = db.rows("SELECT res_type AS name, COUNT(*) AS value FROM resource_item WHERE status='online' GROUP BY res_type")
    cat_dist = db.rows("""SELECT c.name AS name, COUNT(i.id) AS value FROM catalog_category c
                          LEFT JOIN catalog_item i ON i.category_id=c.id AND i.status='online'
                          WHERE c.parent_id=0 GROUP BY c.id ORDER BY value DESC LIMIT 8""")
    dept_rank = db.rows("""SELECT dept_name AS name, COUNT(*) AS value FROM catalog_item WHERE status='online'
                           GROUP BY dept_name ORDER BY value DESC LIMIT 8""")
    status_dist = db.rows("SELECT status AS name, COUNT(*) AS value FROM catalog_item GROUP BY status")
    todos = db.rows("SELECT * FROM todo WHERE status='pending' ORDER BY priority='高' DESC, id LIMIT 8")
    notices = db.rows("SELECT * FROM notice WHERE status='published' ORDER BY pinned DESC, published_at DESC LIMIT 6")
    alerts = db.rows("SELECT * FROM alert_event WHERE status IN ('open','acked') ORDER BY id DESC LIMIT 5")
    quality = db.rows("SELECT dept_name AS name, ROUND(AVG(quality_rate),1) AS value FROM collect_task GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    return ok({
        "cards": {
            "catalog_total": catalog_total, "catalog_online": catalog_online, "resource_total": resource_total,
            "apply_total": apply_total, "apply_pending": apply_pending, "collect_rows": collect_rows,
            "open_calls": open_calls, "demand_total": demand_total, "demand_done": demand_done,
            "alert_open": alert_open, "user_total": db.scalar("SELECT COUNT(*) FROM sys_user WHERE status='active'"),
            "org_total": db.scalar("SELECT COUNT(*) FROM sys_org WHERE parent_id=1"),
        },
        "series": list(series.values()), "type_dist": type_dist, "cat_dist": cat_dist,
        "dept_rank": dept_rank, "status_dist": status_dist, "todos": todos, "notices": notices,
        "alerts": alerts, "quality": quality,
    })


# ---------------- 待办 ----------------
@router.get("/todos")
def list_todos(status: str = "", keyword: str = "", page: int = 1, page_size: int = 20, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(title LIKE ? OR org_name LIKE ?)")
        params += [f"%{keyword}%", f"%{keyword}%"]
    data, total = db.paginate(f"SELECT * FROM todo WHERE {' AND '.join(where)}", params, page, page_size, "status='pending' DESC, id DESC")
    return ok({"list": data, "total": total})


@router.post("/todos/{todo_id}/done")
def done_todo(todo_id: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM todo WHERE id=?", (todo_id,))
    if not t:
        fail("待办不存在", status=404)
    db.update("todo", todo_id, {"status": "done"})
    write_log(user, "工作门户", "处理待办", t["title"], "", client_ip(request))
    return ok(msg="待办已办结")


# ---------------- 通知公告 ----------------
class NoticeBody(BaseModel):
    title: str
    category: str = "通知公告"
    content: str = ""
    source: str = "省大数据管理中心"
    pinned: int = 0
    status: str = "published"


@router.get("/notices")
def list_notices(category: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if category:
        where.append("category=?")
        params.append(category)
    if keyword:
        where.append("title LIKE ?")
        params.append(f"%{keyword}%")
    data, total = db.paginate(f"SELECT * FROM notice WHERE {' AND '.join(where)}", params, page, page_size, "pinned DESC, published_at DESC")
    return ok({"list": data, "total": total})


@router.get("/notices/{notice_id}")
def get_notice(notice_id: int, user: dict = Depends(current_user)):
    n = db.one("SELECT * FROM notice WHERE id=?", (notice_id,))
    if not n:
        fail("公告不存在", status=404)
    db.run("UPDATE notice SET views=views+1 WHERE id=?", (notice_id,))
    return ok(n)


@router.post("/notices")
def create_notice(body: NoticeBody, request: Request, user: dict = Depends(current_user)):
    if user["role_code"] not in ("admin", "sys_admin", "center_auditor"):
        fail("仅中心管理员、系统管理员可发布信息", status=403)
    data = body.dict()
    data.update({"publisher": user["real_name"], "views": 0, "published_at": now(), "created_at": now()})
    nid = db.insert("notice", data)
    write_log(user, "工作门户", "发布信息", body.title, body.category, client_ip(request))
    return ok({"id": nid}, msg="发布成功")


@router.put("/notices/{notice_id}")
def update_notice(notice_id: int, body: NoticeBody, request: Request, user: dict = Depends(current_user)):
    if user["role_code"] not in ("admin", "sys_admin", "center_auditor"):
        fail("无权限", status=403)
    db.update("notice", notice_id, body.dict())
    write_log(user, "工作门户", "修改信息", body.title, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/notices/{notice_id}")
def delete_notice(notice_id: int, request: Request, user: dict = Depends(current_user)):
    if user["role_code"] not in ("admin", "sys_admin"):
        fail("无权限", status=403)
    db.run("DELETE FROM notice WHERE id=?", (notice_id,))
    write_log(user, "工作门户", "删除信息", str(notice_id), "", client_ip(request))
    return ok(msg="已删除")


# ---------------- 项目管理 ----------------
class ProjectBody(BaseModel):
    name: str
    phase: str = "实施阶段"
    owner_unit: str = ""
    manager: str = ""
    progress: int = 0
    status: str = "进行中"
    milestone: str = ""
    start_at: str = ""
    end_at: str = ""
    description: str = ""


@router.get("/projects")
def list_projects(keyword: str = "", status: str = "", page: int = 1, page_size: int = 20, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(name LIKE ? OR manager LIKE ?)")
        params += [f"%{keyword}%", f"%{keyword}%"]
    if status:
        where.append("status=?")
        params.append(status)
    data, total = db.paginate(f"SELECT * FROM project WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


@router.post("/projects")
def create_project(body: ProjectBody, request: Request, user: dict = Depends(current_user)):
    pid = db.insert("project", body.dict())
    write_log(user, "统一项目管理", "新增项目", body.name, "", client_ip(request))
    return ok({"id": pid}, msg="项目已创建")


@router.put("/projects/{pid}")
def update_project(pid: int, body: ProjectBody, request: Request, user: dict = Depends(current_user)):
    db.update("project", pid, body.dict())
    write_log(user, "统一项目管理", "修改项目", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/projects/{pid}")
def delete_project(pid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM project WHERE id=?", (pid,))
    write_log(user, "统一项目管理", "删除项目", str(pid), "", client_ip(request))
    return ok(msg="已删除")


# ---------------- 知识中心 ----------------
@router.get("/kb")
def list_kb(category: str = "", keyword: str = "", page: int = 1, page_size: int = 20, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if category:
        where.append("category=?")
        params.append(category)
    if keyword:
        where.append("title LIKE ?")
        params.append(f"%{keyword}%")
    data, total = db.paginate(f"SELECT * FROM kb_doc WHERE {' AND '.join(where)}", params, page, page_size, "downloads DESC")
    return ok({"list": data, "total": total})


# ---------------- 我的消息（门户右上角） ----------------
@router.get("/my-messages")
def my_messages(unread_only: int = 0, limit: int = 12, user: dict = Depends(current_user)):
    where = "receiver IN (?, 'all')"
    params: list = [user["username"]]
    if unread_only:
        where += " AND status='unread'"
    data = db.rows(f"SELECT * FROM message WHERE {where} ORDER BY status='unread' DESC, id DESC LIMIT ?", params + [limit])
    unread = db.scalar("SELECT COUNT(*) FROM message WHERE receiver IN (?, 'all') AND status='unread'", (user["username"],))
    return ok({"list": data, "unread": unread})


@router.post("/my-messages/{msg_id}/read")
def read_message(msg_id: int, user: dict = Depends(current_user)):
    db.run("UPDATE message SET status='read' WHERE id=? AND status='unread'", (msg_id,))
    return ok(msg="已读")


@router.post("/my-messages/read-all")
def read_all(user: dict = Depends(current_user)):
    db.run("UPDATE message SET status='read' WHERE receiver IN (?, 'all') AND status='unread'", (user["username"],))
    return ok(msg="全部已读")


# ---------------- 共享统计分析 ----------------
@router.get("/share-stats")
def share_stats(user: dict = Depends(current_user)):
    apply_by_dept = db.rows("SELECT apply_org AS name, COUNT(*) AS value FROM apply_order GROUP BY apply_org ORDER BY value DESC LIMIT 10")
    provider_rank = db.rows("SELECT provider_dept AS name, COUNT(*) AS value FROM apply_order GROUP BY provider_dept ORDER BY value DESC LIMIT 10")
    status_dist = db.rows("SELECT status AS name, COUNT(*) AS value FROM apply_order GROUP BY status")
    hot = db.rows("SELECT resource_name AS name, COUNT(*) AS value FROM apply_order GROUP BY resource_name ORDER BY value DESC LIMIT 10")
    task_dist = db.rows("SELECT status AS name, COUNT(*) AS value FROM share_task GROUP BY status")
    obj_dist = db.rows("SELECT obj_type AS name, COUNT(*) AS value FROM objection GROUP BY obj_type")
    monthly = db.rows("SELECT period, value FROM stat_metric WHERE metric='资源申请量(件)' ORDER BY period")
    summary = {
        "apply_total": db.scalar("SELECT COUNT(*) FROM apply_order"),
        "approved": db.scalar("SELECT COUNT(*) FROM apply_order WHERE status='approved'"),
        "task_total": db.scalar("SELECT COUNT(*) FROM share_task"),
        "task_running": db.scalar("SELECT COUNT(*) FROM share_task WHERE status='running'"),
        "objection_total": db.scalar("SELECT COUNT(*) FROM objection"),
        "objection_closed": db.scalar("SELECT COUNT(*) FROM objection WHERE status IN ('replied','closed')"),
        "total_rows": db.scalar("SELECT COALESCE(SUM(total_rows),0) FROM share_task"),
    }
    return ok({"summary": summary, "apply_by_dept": apply_by_dept, "provider_rank": provider_rank, "status_dist": status_dist, "hot": hot, "task_dist": task_dist, "obj_dist": obj_dist, "monthly": monthly})
