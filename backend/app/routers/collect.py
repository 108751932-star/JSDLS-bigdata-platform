"""数据归集系统：归集任务、归集作业、校验规则、质量问题、归集统计。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/collect", tags=["数据归集"])

STATUS_TEXT = {"pending": "待执行", "processing": "执行中", "completed": "已完成", "overdue": "已超期", "paused": "已暂停"}


@router.get("/tasks")
def list_tasks(status: str = "", keyword: str = "", dept: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(no LIKE ? OR name LIKE ? OR dept_name LIKE ?)")
        params += [f"%{keyword}%"] * 3
    if dept:
        where.append("dept_name=?")
        params.append(dept)
    data, total = db.paginate(f"SELECT * FROM collect_task WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["status_text"] = STATUS_TEXT.get(d["status"], d["status"])
    counts = {r["status"]: r["value"] for r in db.rows("SELECT status, COUNT(*) AS value FROM collect_task GROUP BY status")}
    return ok({"list": data, "total": total, "counts": counts})


@router.get("/tasks/{task_id}")
def get_task(task_id: int, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM collect_task WHERE id=?", (task_id,))
    if not t:
        fail("任务不存在", status=404)
    t["status_text"] = STATUS_TEXT.get(t["status"], t["status"])
    t["jobs"] = db.rows("SELECT * FROM collect_job WHERE task_id=? ORDER BY id", (task_id,))
    t["issues"] = db.rows("SELECT * FROM quality_issue WHERE task_id=? ORDER BY id DESC", (task_id,))
    return ok(t)


class TaskBody(BaseModel):
    name: str
    dept_name: str
    res_type: str = "库表"
    source: str = "部门前置库"
    target_table: str = ""
    cycle: str = "每日"
    deadline: str = ""
    owner: str = ""
    rows: int = 0


@router.post("/tasks")
def create_task(body: TaskBody, request: Request, user: dict = Depends(current_user)):
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM collect_task")
    data = body.dict()
    if not data["target_table"]:
        data["target_table"] = f"ods_{body.dept_name[:4]}_{seq:02d}"
    data.update({"no": f"GJ2026{seq:04d}", "status": "pending", "progress": 0, "quality_rate": 100.0,
                 "owner": body.owner or user["real_name"], "created_at": now()})
    tid = db.insert("collect_task", data)
    write_log(user, "数据归集", "发起归集任务", body.name, body.dept_name, client_ip(request))
    return ok({"id": tid}, msg="归集任务已创建")


@router.put("/tasks/{task_id}")
def update_task(task_id: int, body: TaskBody, request: Request, user: dict = Depends(current_user)):
    db.update("collect_task", task_id, body.dict())
    write_log(user, "数据归集", "修改归集任务", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/tasks/{task_id}")
def delete_task(task_id: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM collect_task WHERE id=?", (task_id,))
    if not t:
        fail("任务不存在", status=404)
    if t["status"] not in ("pending", "paused"):
        fail("仅待执行或已暂停的任务可以删除")
    db.run("DELETE FROM collect_job WHERE task_id=?", (task_id,))
    db.run("DELETE FROM collect_task WHERE id=?", (task_id,))
    write_log(user, "数据归集", "删除归集任务", t["name"], "", client_ip(request))
    return ok(msg="已删除")


@router.post("/tasks/{task_id}/action")
def task_action(task_id: int, action: str, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM collect_task WHERE id=?", (task_id,))
    if not t:
        fail("任务不存在", status=404)
    if action == "start":
        if t["status"] not in ("pending", "paused", "overdue"):
            fail("当前状态不能启动")
        db.update("collect_task", task_id, {"status": "processing", "progress": max(t["progress"], 20)})
        msg = "任务已启动"
    elif action == "pause":
        if t["status"] != "processing":
            fail("仅执行中的任务可以暂停")
        db.update("collect_task", task_id, {"status": "paused"})
        msg = "任务已暂停"
    elif action == "complete":
        if t["status"] != "processing":
            fail("仅执行中的任务可以完成")
        db.update("collect_task", task_id, {"status": "completed", "progress": 100})
        msg = "任务已完成"
    elif action == "urge":
        db.insert("todo", {"title": f"归集任务督办：{t['dept_name']}「{t['name']}」", "todo_type": "归集督办", "biz_module": "collect", "biz_id": task_id,
                           "org_name": t["dept_name"], "assignee": "dept", "status": "pending", "priority": "高", "due_at": t["deadline"], "created_at": now()})
        db.insert("message", {"title": "归集任务督办提醒", "content": f"请加快完成归集任务“{t['name']}”，截止日期 {t['deadline']}。", "msg_type": "告警通知",
                              "sender": "数据归集系统", "receiver": "dept", "receiver_org": t["dept_name"], "level": "重要", "status": "unread",
                              "biz_link": "#/collect/tasks", "created_at": now()})
        msg = "督办提醒已发送"
    else:
        fail("不支持的操作")
    write_log(user, "数据归集", f"归集任务-{msg}", t["name"], t["dept_name"], client_ip(request))
    return ok(msg=msg)


# ---------------- 作业 ----------------
@router.get("/jobs")
def list_jobs(task_id: int = 0, status: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if task_id:
        where.append("j.task_id=?")
        params.append(task_id)
    if status:
        where.append("j.status=?")
        params.append(status)
    sql = f"""SELECT j.*, t.name AS task_name, t.dept_name FROM collect_job j LEFT JOIN collect_task t ON t.id=j.task_id WHERE {' AND '.join(where)}"""
    data, total = db.paginate(sql, params, page, page_size, "j.id DESC")
    return ok({"list": data, "total": total})


@router.post("/jobs/{job_id}/toggle")
def toggle_job(job_id: int, request: Request, user: dict = Depends(current_user)):
    j = db.one("SELECT * FROM collect_job WHERE id=?", (job_id,))
    if not j:
        fail("作业不存在", status=404)
    ns = "stopped" if j["status"] == "running" else "running"
    db.update("collect_job", job_id, {"status": ns})
    write_log(user, "数据归集", "暂停归集作业" if ns == "stopped" else "启动作业", j["name"], "", client_ip(request))
    return ok(msg="作业已暂停" if ns == "stopped" else "作业已启动")


# ---------------- 校验规则 ----------------
class RuleBody(BaseModel):
    name: str
    rule_type: str = "非空"
    target_table: str = ""
    expression: str = ""
    level: str = "中"
    enabled: int = 1


@router.get("/rules")
def list_rules(keyword: str = "", page: int = 1, page_size: int = 20, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(name LIKE ? OR target_table LIKE ?)")
        params += [f"%{keyword}%"] * 2
    data, total = db.paginate(f"SELECT * FROM quality_rule WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    return ok({"list": data, "total": total})


@router.post("/rules")
def create_rule(body: RuleBody, request: Request, user: dict = Depends(current_user)):
    rid = db.insert("quality_rule", body.dict())
    write_log(user, "数据归集", "新增校验规则", body.name, "", client_ip(request))
    return ok({"id": rid}, msg="规则已创建")


@router.put("/rules/{rid}")
def update_rule(rid: int, body: RuleBody, request: Request, user: dict = Depends(current_user)):
    db.update("quality_rule", rid, body.dict())
    write_log(user, "数据归集", "修改校验规则", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/rules/{rid}")
def delete_rule(rid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM quality_rule WHERE id=?", (rid,))
    write_log(user, "数据归集", "删除校验规则", str(rid), "", client_ip(request))
    return ok(msg="已删除")


# ---------------- 质量问题 ----------------
@router.get("/issues")
def list_issues(status: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(dept_name LIKE ? OR table_name LIKE ? OR rule_name LIKE ?)")
        params += [f"%{keyword}%"] * 3
    data, total = db.paginate(f"SELECT * FROM quality_issue WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["issue_rate"] = round(d["issue_count"] / d["total"] * 100, 2) if d["total"] else 0
    return ok({"list": data, "total": total})


@router.post("/issues/{issue_id}/action")
def issue_action(issue_id: int, action: str, request: Request, user: dict = Depends(current_user)):
    i = db.one("SELECT * FROM quality_issue WHERE id=?", (issue_id,))
    if not i:
        fail("问题记录不存在", status=404)
    if action == "notify":
        db.update("quality_issue", issue_id, {"status": "notified"})
        db.insert("message", {"title": "数据质量问题通知", "content": f"表 {i['table_name']} 字段 {i['field']} 触发规则“{i['rule_name']}”，问题数据 {i['issue_count']} 条，请及时整改。",
                              "msg_type": "告警通知", "sender": "数据归集系统", "receiver": "dept", "receiver_org": i["dept_name"], "level": "重要", "status": "unread",
                              "biz_link": "#/collect/quality", "created_at": now()})
        msg = "已推送数源部门"
    elif action == "fix":
        db.update("quality_issue", issue_id, {"status": "fixed"})
        msg = "已标记整改完成"
    elif action == "ignore":
        db.update("quality_issue", issue_id, {"status": "ignored"})
        msg = "已忽略"
    else:
        fail("不支持的操作")
    write_log(user, "数据归集", f"质量问题-{msg}", i["table_name"], i["rule_name"], client_ip(request))
    return ok(msg=msg)


@router.get("/stats")
def collect_stats(user: dict = Depends(current_user)):
    summary = {
        "task_total": db.scalar("SELECT COUNT(*) FROM collect_task"),
        "task_completed": db.scalar("SELECT COUNT(*) FROM collect_task WHERE status='completed'"),
        "task_overdue": db.scalar("SELECT COUNT(*) FROM collect_task WHERE status='overdue'"),
        "rows_total": db.scalar("SELECT COALESCE(SUM(rows),0) FROM collect_task"),
        "avg_quality": round(db.scalar("SELECT COALESCE(AVG(quality_rate),0) FROM collect_task"), 1),
        "issue_open": db.scalar("SELECT COUNT(*) FROM quality_issue WHERE status IN ('open','notified')"),
    }
    by_status = db.rows("SELECT status AS name, COUNT(*) AS value FROM collect_task GROUP BY status")
    by_type = db.rows("SELECT res_type AS name, COUNT(*) AS value FROM collect_task GROUP BY res_type")
    by_dept = db.rows("SELECT dept_name AS name, SUM(rows) AS value FROM collect_task GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    quality = db.rows("SELECT dept_name AS name, ROUND(AVG(quality_rate),1) AS value FROM collect_task GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    monthly = db.rows("SELECT period, value FROM stat_metric WHERE metric='归集量(亿条)' ORDER BY period")
    return ok({"summary": summary, "by_status": by_status, "by_type": by_type, "by_dept": by_dept, "quality": quality, "monthly": monthly})
