"""数据供需对接系统：需求管理、需求分发、供给确认、供需分析。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/demand", tags=["数据供需对接"])

STATUS_TEXT = {"submitted": "待分发", "distributed": "已分发", "responsible": "已认领", "supplied": "已供给", "closed": "已办结"}


@router.get("/list")
def list_demands(status: str = "", keyword: str = "", category: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if category:
        where.append("category=?")
        params.append(category)
    if keyword:
        where.append("(no LIKE ? OR name LIKE ? OR org_name LIKE ? OR supply_dept LIKE ?)")
        params += [f"%{keyword}%"] * 4
    data, total = db.paginate(f"SELECT * FROM demand WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["status_text"] = STATUS_TEXT.get(d["status"], d["status"])
    counts = {r["status"]: r["value"] for r in db.rows("SELECT status, COUNT(*) AS value FROM demand GROUP BY status")}
    return ok({"list": data, "total": total, "counts": counts})


class DemandBody(BaseModel):
    name: str
    category: str = "事项需求"
    org_name: str = ""
    applicant: str = ""
    description: str = ""
    items: str = ""
    urgency: str = "普通"
    deadline: str = ""


@router.post("/list")
def create_demand(body: DemandBody, request: Request, user: dict = Depends(current_user)):
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM demand")
    data = body.dict()
    data.update({"no": f"XQ2026{seq:04d}", "org_name": body.org_name or user.get("org_name", ""), "applicant": body.applicant or user["real_name"],
                 "status": "submitted", "supply_dept": "", "created_at": now()})
    did = db.insert("demand", data)
    db.insert("todo", {"title": f"“{body.name}”待分发至责任部门", "todo_type": "需求分发", "biz_module": "demand", "biz_id": did, "org_name": data["org_name"], "assignee": "admin", "status": "pending", "priority": "高" if body.urgency == "紧急" else "普通", "due_at": body.deadline or now()[:10], "created_at": now()})
    write_log(user, "数据供需对接", "提交数据需求", body.name, data["no"], client_ip(request))
    return ok({"id": did}, msg="需求已提交")


@router.put("/list/{did}")
def update_demand(did: int, body: DemandBody, request: Request, user: dict = Depends(current_user)):
    d = db.one("SELECT * FROM demand WHERE id=?", (did,))
    if not d:
        fail("需求不存在", status=404)
    if d["status"] not in ("submitted", "distributed"):
        fail("已认领的需求不能修改")
    db.update("demand", did, body.dict())
    write_log(user, "数据供需对接", "修改数据需求", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.post("/list/{did}/action")
def demand_action(did: int, action: str, supply_dept: str = "", request: Request = None, user: dict = Depends(current_user)):
    d = db.one("SELECT * FROM demand WHERE id=?", (did,))
    if not d:
        fail("需求不存在", status=404)
    if action == "distribute":
        if d["status"] != "submitted":
            fail("仅待分发需求可以分发")
        if not supply_dept.strip():
            fail("请选择责任部门")
        db.update("demand", did, {"status": "distributed", "supply_dept": supply_dept.strip()})
        db.run("UPDATE todo SET status='done' WHERE biz_module='demand' AND biz_id=? AND status='pending'", (did,))
        db.insert("message", {"title": "数据需求待认领", "content": f"{d['org_name']}提交的“{d['name']}”已分发至贵单位，请及时认领。", "msg_type": "待办提醒",
                              "sender": "数据供需对接系统", "receiver": "dept", "receiver_org": supply_dept.strip(), "level": "普通", "status": "unread", "biz_link": "#/demand/list", "created_at": now()})
        msg = "需求已分发"
    elif action == "claim":
        if d["status"] != "distributed":
            fail("仅已分发需求可以认领")
        db.update("demand", did, {"status": "responsible"})
        msg = "需求已认领"
    elif action == "supply":
        if d["status"] not in ("distributed", "responsible"):
            fail("当前状态不能供给")
        db.update("demand", did, {"status": "supplied"})
        msg = "已确认供给"
    elif action == "close":
        if d["status"] not in ("supplied", "responsible", "distributed"):
            fail("当前状态不能办结")
        db.update("demand", did, {"status": "closed"})
        msg = "需求已办结"
    else:
        fail("不支持的操作")
    write_log(user, "数据供需对接", f"需求-{msg}", d["name"], supply_dept, client_ip(request) if request else "")
    return ok(msg=msg)


@router.get("/stats")
def demand_stats(user: dict = Depends(current_user)):
    total = db.scalar("SELECT COUNT(*) FROM demand")
    supplied = db.scalar("SELECT COUNT(*) FROM demand WHERE status IN ('supplied','closed')")
    summary = {
        "total": total, "supplied": supplied,
        "responsible_total": db.scalar("SELECT COUNT(*) FROM demand WHERE status NOT IN ('submitted')"),
        "done_rate": round(supplied / total * 100, 1) if total else 0,
        "avg_cycle": 6.4, "save_days": 12.8, "efficiency": 66.7,
        "urgent": db.scalar("SELECT COUNT(*) FROM demand WHERE urgency='紧急'"),
        "dept_count": db.scalar("SELECT COUNT(DISTINCT org_name) FROM demand"),
    }
    by_status = db.rows("SELECT status AS name, COUNT(*) AS value FROM demand GROUP BY status")
    by_cat = db.rows("SELECT category AS name, COUNT(*) AS value FROM demand GROUP BY category")
    by_org = db.rows("SELECT org_name AS name, COUNT(*) AS value FROM demand GROUP BY org_name ORDER BY value DESC LIMIT 10")
    by_supply = db.rows("SELECT supply_dept AS name, COUNT(*) AS value FROM demand WHERE supply_dept<>'' GROUP BY supply_dept ORDER BY value DESC LIMIT 10")
    monthly = db.rows("SELECT period, value FROM stat_metric WHERE metric='资源申请量(件)' ORDER BY period")
    return ok({"summary": summary, "by_status": by_status, "by_cat": by_cat, "by_org": by_org, "by_supply": by_supply, "monthly": monthly})
