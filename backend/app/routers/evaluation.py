"""统计分析评估系统：指标体系、评估模型、评估任务、评估结果、申诉管理。"""
import json
import random

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/evaluation", tags=["统计分析评估"])

APPEAL_TEXT = {"submitted": "待受理", "accepted": "已受理", "replied": "已反馈", "rejected": "不予受理", "closed": "已办结"}
EVAL_DEPTS = ["省公安厅", "省民政厅", "省人力资源和社会保障厅", "省教育厅", "省卫生健康委员会", "省市场监督管理局", "省自然资源厅", "省住房和城乡建设厅", "省交通运输厅", "省医疗保障局", "南京市", "苏州市", "无锡市"]


# ---------------- 指标 ----------------
class IndicatorBody(BaseModel):
    code: str = ""
    name: str
    category: str = "归集"
    weight: float = 10
    max_score: float = 10
    min_score: float = 0
    method: str = ""
    freq: str = "月度"
    status: str = "enabled"
    description: str = ""


@router.get("/indicators")
def list_indicators(category: str = "", keyword: str = "", status: str = "", user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if category:
        where.append("category=?")
        params.append(category)
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(name LIKE ? OR code LIKE ?)")
        params += [f"%{keyword}%"] * 2
    data = db.rows(f"SELECT * FROM indicator WHERE {' AND '.join(where)} ORDER BY id", params)
    return ok(data)


@router.post("/indicators")
def create_indicator(body: IndicatorBody, request: Request, user: dict = Depends(current_user)):
    data = body.dict()
    if not data["code"]:
        data["code"] = f"ZB{db.scalar('SELECT COALESCE(MAX(id),0)+1 FROM indicator'):02d}"
    iid = db.insert("indicator", data)
    write_log(user, "统计分析评估", "新增指标", body.name, data["code"], client_ip(request))
    return ok({"id": iid}, msg="指标已创建")


@router.put("/indicators/{iid}")
def update_indicator(iid: int, body: IndicatorBody, request: Request, user: dict = Depends(current_user)):
    db.update("indicator", iid, body.dict())
    write_log(user, "统计分析评估", "修改指标", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/indicators/{iid}")
def delete_indicator(iid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM indicator WHERE id=?", (iid,))
    write_log(user, "统计分析评估", "删除指标", str(iid), "", client_ip(request))
    return ok(msg="已删除")


@router.post("/indicators/{iid}/toggle")
def toggle_indicator(iid: int, request: Request, user: dict = Depends(current_user)):
    i = db.one("SELECT * FROM indicator WHERE id=?", (iid,))
    if not i:
        fail("指标不存在", status=404)
    ns = "disabled" if i["status"] == "enabled" else "enabled"
    db.update("indicator", iid, {"status": ns})
    write_log(user, "统计分析评估", "启用指标" if ns == "enabled" else "停用指标", i["name"], "", client_ip(request))
    return ok(msg="已启用" if ns == "enabled" else "已停用")


# ---------------- 模型 ----------------
class ModelBody(BaseModel):
    name: str
    description: str = ""
    indicator_ids: str = ""
    status: str = "enabled"


@router.get("/models")
def list_models(user: dict = Depends(current_user)):
    data = db.rows("SELECT * FROM eval_model ORDER BY id DESC")
    for d in data:
        ids = [int(x) for x in (d["indicator_ids"] or "").split(",") if x.strip().isdigit()]
        d["indicator_count"] = len(ids)
        d["weight_sum"] = sum(db.scalar("SELECT weight FROM indicator WHERE id=?", (i,), 0) for i in ids)
        d["indicators"] = db.rows(f"SELECT id, code, name, weight, category FROM indicator WHERE id IN ({','.join('?' * len(ids))})", ids) if ids else []
    return ok(data)


@router.post("/models")
def create_model(body: ModelBody, request: Request, user: dict = Depends(current_user)):
    mid = db.insert("eval_model", {**body.dict(), "created_at": now()})
    write_log(user, "统计分析评估", "新建评估模型", body.name, "", client_ip(request))
    return ok({"id": mid}, msg="模型已创建")


@router.put("/models/{mid}")
def update_model(mid: int, body: ModelBody, request: Request, user: dict = Depends(current_user)):
    db.update("eval_model", mid, body.dict())
    write_log(user, "统计分析评估", "修改评估模型", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/models/{mid}")
def delete_model(mid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM eval_model WHERE id=?", (mid,))
    write_log(user, "统计分析评估", "删除评估模型", str(mid), "", client_ip(request))
    return ok(msg="已删除")


# ---------------- 任务 ----------------
class EvalTaskBody(BaseModel):
    name: str
    model_id: int
    period: str = "2026Q4"
    cycle: str = "季度"
    objects: str = "省级部门、设区市"
    start_at: str = ""
    end_at: str = ""


@router.get("/tasks")
def list_tasks(user: dict = Depends(current_user)):
    data = db.rows("SELECT t.*, m.name AS model_name FROM eval_task t LEFT JOIN eval_model m ON m.id=t.model_id ORDER BY t.id DESC")
    for d in data:
        d["result_count"] = db.scalar("SELECT COUNT(*) FROM eval_result WHERE task_id=?", (d["id"],))
    return ok(data)


@router.post("/tasks")
def create_task(body: EvalTaskBody, request: Request, user: dict = Depends(current_user)):
    if not db.one("SELECT id FROM eval_model WHERE id=?", (body.model_id,)):
        fail("评估模型不存在")
    data = body.dict()
    data.update({"status": "draft", "start_at": body.start_at or now()[:10], "end_at": body.end_at or now()[:10], "created_at": now()})
    tid = db.insert("eval_task", data)
    write_log(user, "统计分析评估", "新增评估任务", body.name, "", client_ip(request))
    return ok({"id": tid}, msg="评估任务已创建")


@router.put("/tasks/{tid}")
def update_task(tid: int, body: EvalTaskBody, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM eval_task WHERE id=?", (tid,))
    if not t:
        fail("任务不存在", status=404)
    if t["status"] == "finished":
        fail("已完成的评估任务不能修改")
    db.update("eval_task", tid, body.dict())
    write_log(user, "统计分析评估", "修改评估任务", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.post("/tasks/{tid}/run")
def run_task(tid: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM eval_task WHERE id=?", (tid,))
    if not t:
        fail("任务不存在", status=404)
    if t["status"] == "finished":
        fail("该评估任务已执行完成")
    model = db.one("SELECT * FROM eval_model WHERE id=?", (t["model_id"],))
    ind_ids = [int(x) for x in ((model or {}).get("indicator_ids") or "").split(",") if x.strip().isdigit()]
    inds = db.rows(f"SELECT * FROM indicator WHERE id IN ({','.join('?' * len(ind_ids))})", ind_ids) if ind_ids else []
    rnd = random.Random(tid * 1000 + 7)
    scores = sorted([(d, round(rnd.uniform(72, 98), 1)) for d in EVAL_DEPTS], key=lambda x: -x[1])
    db.run("DELETE FROM eval_result WHERE task_id=?", (tid,))
    for rank, (dept, sc) in enumerate(scores, start=1):
        detail = {}
        for ind in inds:
            mx = ind["max_score"] or 10
            detail[ind["name"]] = round(min(mx, max(0, mx * (sc / 100) + rnd.uniform(-mx * 0.08, mx * 0.08))), 1)
        db.insert("eval_result", {"task_id": tid, "dept_name": dept, "total_score": sc, "rank": rank, "detail": json.dumps(detail, ensure_ascii=False), "status": "generated", "created_at": now()})
    db.update("eval_task", tid, {"status": "finished", "end_at": now()[:10]})
    write_log(user, "统计分析评估", "执行评估任务", t["name"], f"生成 {len(scores)} 个评估对象结果", client_ip(request))
    return ok(msg=f"评估完成，已生成 {len(scores)} 条评估结果")


@router.post("/tasks/{tid}/toggle")
def toggle_task(tid: int, request: Request, user: dict = Depends(current_user)):
    t = db.one("SELECT * FROM eval_task WHERE id=?", (tid,))
    if not t:
        fail("任务不存在", status=404)
    ns = "running" if t["status"] in ("draft", "paused") else "paused"
    db.update("eval_task", tid, {"status": ns})
    write_log(user, "统计分析评估", "启动评估任务" if ns == "running" else "暂停评估任务", t["name"], "", client_ip(request))
    return ok(msg="任务已启动" if ns == "running" else "任务已暂停")


@router.get("/results")
def list_results(task_id: int = 0, keyword: str = "", user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if task_id:
        where.append("r.task_id=?")
        params.append(task_id)
    if keyword:
        where.append("r.dept_name LIKE ?")
        params.append(f"%{keyword}%")
    data = db.rows(f"""SELECT r.*, t.name AS task_name, t.period FROM eval_result r LEFT JOIN eval_task t ON t.id=r.task_id
                       WHERE {' AND '.join(where)} ORDER BY r.task_id DESC, r.rank""", params)
    for d in data:
        try:
            d["detail"] = json.loads(d["detail"] or "{}")
        except Exception:
            d["detail"] = {}
    return ok(data)


# ---------------- 申诉 ----------------
class AppealBody(BaseModel):
    result_id: int
    reason: str
    dept_name: str = ""


@router.get("/appeals")
def list_appeals(status: str = "", keyword: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if status:
        where.append("status=?")
        params.append(status)
    if keyword:
        where.append("(dept_name LIKE ? OR reason LIKE ?)")
        params += [f"%{keyword}%"] * 2
    data, total = db.paginate(f"SELECT * FROM appeal WHERE {' AND '.join(where)}", params, page, page_size, "id DESC")
    for d in data:
        d["status_text"] = APPEAL_TEXT.get(d["status"], d["status"])
    return ok({"list": data, "total": total})


@router.post("/appeals")
def create_appeal(body: AppealBody, request: Request, user: dict = Depends(current_user)):
    r = db.one("SELECT * FROM eval_result WHERE id=?", (body.result_id,))
    if not r:
        fail("评估结果不存在", status=404)
    if not body.reason.strip():
        fail("请填写申诉理由")
    aid = db.insert("appeal", {"result_id": body.result_id, "dept_name": body.dept_name or r["dept_name"], "reason": body.reason.strip(),
                               "status": "submitted", "reply": "", "handler": "", "created_at": now(), "updated_at": now()})
    db.insert("todo", {"title": f"{body.dept_name or r['dept_name']}对评估结果提出申诉，待受理", "todo_type": "评估申诉", "biz_module": "evaluation", "biz_id": aid,
                       "org_name": body.dept_name or r["dept_name"], "assignee": "auditor", "status": "pending", "priority": "普通", "due_at": now()[:10], "created_at": now()})
    write_log(user, "统计分析评估", "提交评估申诉", body.dept_name or r["dept_name"], body.reason[:40], client_ip(request))
    return ok({"id": aid}, msg="申诉已提交")


@router.post("/appeals/{aid}/action")
def appeal_action(aid: int, action: str, reply: str = "", request: Request = None, user: dict = Depends(current_user)):
    a = db.one("SELECT * FROM appeal WHERE id=?", (aid,))
    if not a:
        fail("申诉不存在", status=404)
    if action == "accept" and a["status"] == "submitted":
        db.update("appeal", aid, {"status": "accepted", "handler": user["real_name"], "updated_at": now()})
        msg = "已受理"
    elif action == "reply" and a["status"] in ("submitted", "accepted"):
        if not reply.strip():
            fail("请填写反馈内容")
        db.update("appeal", aid, {"status": "replied", "handler": user["real_name"], "reply": reply.strip(), "updated_at": now()})
        msg = "已反馈"
    elif action == "reject" and a["status"] in ("submitted", "accepted"):
        db.update("appeal", aid, {"status": "rejected", "handler": user["real_name"], "reply": reply.strip() or "不符合受理条件，不予受理。", "updated_at": now()})
        msg = "已不予受理"
    elif action == "close" and a["status"] in ("replied", "accepted"):
        db.update("appeal", aid, {"status": "closed", "updated_at": now()})
        msg = "已办结"
    else:
        fail("当前状态不允许该操作")
    db.run("UPDATE todo SET status='done' WHERE biz_module='evaluation' AND biz_id=? AND status='pending'", (aid,))
    write_log(user, "统计分析评估", f"评估申诉-{msg}", a["dept_name"], reply, client_ip(request) if request else "")
    return ok(msg=msg)


@router.get("/overview")
def overview(task_id: int = 0, user: dict = Depends(current_user)):
    tasks = db.rows("SELECT * FROM eval_task ORDER BY id DESC")
    tid = task_id or (tasks[0]["id"] if tasks else 0)
    results = db.rows("SELECT * FROM eval_result WHERE task_id=? ORDER BY rank", (tid,))
    for r in results:
        try:
            r["detail"] = json.loads(r["detail"] or "{}")
        except Exception:
            r["detail"] = {}
    # 指标维度平均得分（雷达图）
    cat_scores: dict[str, list] = {}
    for r in results:
        for k, v in r["detail"].items():
            ind = db.one("SELECT category FROM indicator WHERE name=?", (k,))
            cat = ind["category"] if ind else "其他"
            cat_scores.setdefault(cat, []).append(v)
    radar = [{"name": k, "value": round(sum(v) / len(v), 1)} for k, v in cat_scores.items()]
    inds = db.rows("SELECT id, name, category, weight, max_score FROM indicator WHERE status='enabled' ORDER BY id")
    by_cat = db.rows("SELECT category AS name, COUNT(*) AS value, SUM(weight) AS weight FROM indicator GROUP BY category")
    summary = {
        "indicator_total": db.scalar("SELECT COUNT(*) FROM indicator"),
        "indicator_enabled": db.scalar("SELECT COUNT(*) FROM indicator WHERE status='enabled'"),
        "model_total": db.scalar("SELECT COUNT(*) FROM eval_model"),
        "task_total": db.scalar("SELECT COUNT(*) FROM eval_task"),
        "result_total": db.scalar("SELECT COUNT(*) FROM eval_result"),
        "appeal_pending": db.scalar("SELECT COUNT(*) FROM appeal WHERE status IN ('submitted','accepted')"),
        "avg_score": round(sum(r["total_score"] for r in results) / len(results), 1) if results else 0,
        "top_dept": results[0]["dept_name"] if results else "",
        "current_task": next((t for t in tasks if t["id"] == tid), None),
    }
    appeals = db.rows("SELECT * FROM appeal ORDER BY id DESC LIMIT 5")
    return ok({"summary": summary, "tasks": tasks, "results": results, "radar": radar, "indicators": inds, "by_cat": by_cat, "appeals": appeals})
