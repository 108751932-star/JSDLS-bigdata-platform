"""数据运行监控系统：运行总览、告警事件、告警规则。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/monitor", tags=["数据运行监控"])


@router.get("/overview")
def overview(user: dict = Depends(current_user)):
    cards = {
        "catalog_online": db.scalar("SELECT COUNT(*) FROM catalog_item WHERE status='online'"),
        "catalog_total": db.scalar("SELECT COUNT(*) FROM catalog_item"),
        "collect_rows": db.scalar("SELECT COALESCE(SUM(rows),0) FROM collect_task"),
        "collect_processing": db.scalar("SELECT COUNT(*) FROM collect_task WHERE status='processing'"),
        "collect_overdue": db.scalar("SELECT COUNT(*) FROM collect_task WHERE status='overdue'"),
        "share_running": db.scalar("SELECT COUNT(*) FROM share_task WHERE status='running'"),
        "share_rows": db.scalar("SELECT COALESCE(SUM(total_rows),0) FROM share_task"),
        "open_calls": db.scalar("SELECT COALESCE(SUM(calls),0) FROM open_service"),
        "alert_open": db.scalar("SELECT COUNT(*) FROM alert_event WHERE status IN ('open','acked')"),
        "quality_avg": round(db.scalar("SELECT COALESCE(AVG(quality_rate),0) FROM collect_task"), 1),
        "issue_open": db.scalar("SELECT COUNT(*) FROM quality_issue WHERE status IN ('open','notified')"),
        "exchange_success": round(db.scalar("SELECT COALESCE(AVG(CASE WHEN status_code=200 THEN 100.0 ELSE 0 END),0) FROM log_service"), 1),
    }
    monthly = db.rows("SELECT metric, period, value FROM stat_metric ORDER BY period")
    series: dict[str, dict] = {}
    for r in monthly:
        s = series.setdefault(r["metric"], {"name": r["metric"], "periods": [], "values": []})
        s["periods"].append(r["period"])
        s["values"].append(r["value"])
    collect_status = db.rows("SELECT status AS name, COUNT(*) AS value FROM collect_task GROUP BY status")
    share_status = db.rows("SELECT status AS name, COUNT(*) AS value FROM share_task GROUP BY status")
    task_types = db.rows("SELECT res_type AS name, COUNT(*) AS value FROM collect_task GROUP BY res_type")
    dept_quality = db.rows("SELECT dept_name AS name, ROUND(AVG(quality_rate),1) AS value FROM collect_task GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    dept_rows = db.rows("SELECT dept_name AS name, SUM(rows) AS value FROM collect_task GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    service_top = db.rows("SELECT name, calls, applies, provider_dept, status_code FROM (SELECT s.name, s.calls, s.applies, s.provider_dept, 200 AS status_code FROM open_service s) ORDER BY calls DESC LIMIT 8")
    alerts = db.rows("SELECT * FROM alert_event ORDER BY status='open' DESC, id DESC LIMIT 8")
    issues = db.rows("SELECT * FROM quality_issue WHERE status IN ('open','notified') ORDER BY issue_count DESC LIMIT 6")
    return ok({"cards": cards, "series": list(series.values()), "collect_status": collect_status, "share_status": share_status,
               "task_types": task_types, "dept_quality": dept_quality, "dept_rows": dept_rows, "service_top": service_top,
               "alerts": alerts, "issues": issues})


@router.get("/alerts")
def list_alerts(status: str = "", level: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if level:
        where.append("level=?")
        params.append(level)
    if keyword:
        where.append("(content LIKE ? OR object LIKE ? OR rule_name LIKE ?)")
        params += [f"%{keyword}%"] * 3
    data, total = db.paginate(f"SELECT * FROM alert_event WHERE {' AND '.join(where)}", params, page, page_size, "status='open' DESC, id DESC")
    counts = {r["status"]: r["value"] for r in db.rows("SELECT status, COUNT(*) AS value FROM alert_event GROUP BY status")}
    return ok({"list": data, "total": total, "counts": counts})


@router.post("/alerts/{alert_id}/action")
def alert_action(alert_id: int, action: str, request: Request, user: dict = Depends(current_user)):
    a = db.one("SELECT * FROM alert_event WHERE id=?", (alert_id,))
    if not a:
        fail("告警不存在", status=404)
    if action == "ack":
        db.update("alert_event", alert_id, {"status": "acked"})
        msg = "已确认告警"
    elif action == "resolve":
        db.update("alert_event", alert_id, {"status": "resolved", "resolved_at": now()})
        msg = "告警已处置"
    else:
        fail("不支持的操作")
    write_log(user, "数据运行监控", msg, a["rule_name"], a["object"], client_ip(request))
    return ok(msg=msg)


class RuleBody(BaseModel):
    name: str
    metric: str
    threshold: str
    level: str = "一般"
    channel: str = "站内消息"
    enabled: int = 1


@router.get("/alert-rules")
def list_rules(user: dict = Depends(current_user)):
    return ok(db.rows("SELECT * FROM alert_rule ORDER BY id DESC"))


@router.post("/alert-rules")
def create_rule(body: RuleBody, request: Request, user: dict = Depends(current_user)):
    rid = db.insert("alert_rule", {**body.dict(), "created_at": now()})
    write_log(user, "数据运行监控", "新增告警规则", body.name, "", client_ip(request))
    return ok({"id": rid}, msg="告警规则已创建")


@router.put("/alert-rules/{rid}")
def update_rule(rid: int, body: RuleBody, request: Request, user: dict = Depends(current_user)):
    db.update("alert_rule", rid, body.dict())
    write_log(user, "数据运行监控", "修改告警规则", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/alert-rules/{rid}")
def delete_rule(rid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM alert_rule WHERE id=?", (rid,))
    write_log(user, "数据运行监控", "删除告警规则", str(rid), "", client_ip(request))
    return ok(msg="已删除")
