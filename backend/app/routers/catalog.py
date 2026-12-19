"""数据资源目录系统：目录分类、目录编制与状态流转、资源挂接查询。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/catalog", tags=["数据资源目录"])

STATUS_TEXT = {"draft": "草稿", "pending": "待审核", "published": "已发布", "online": "已上线", "offline": "已下线", "rejected": "已退回"}


@router.get("/categories")
def list_categories(cat_type: str = "", user: dict = Depends(current_user)):
    where, params = "1=1", []
    if cat_type:
        where += " AND cat_type=?"
        params.append(cat_type)
    data = db.rows(f"""SELECT c.*, (SELECT COUNT(*) FROM catalog_item i WHERE i.category_id=c.id) AS catalog_count,
                              (SELECT COUNT(*) FROM catalog_item i WHERE i.category_id=c.id AND i.status='online') AS online_count
                       FROM catalog_category c WHERE {where} ORDER BY sort, id""", params)
    return ok(data)


class CategoryBody(BaseModel):
    name: str
    code: str = ""
    parent_id: int = 0
    cat_type: str = "主题目录"
    sort: int = 0


@router.post("/categories")
def create_category(body: CategoryBody, request: Request, user: dict = Depends(current_user)):
    data = body.dict()
    if not data["code"]:
        data["code"] = f"CAT{db.scalar('SELECT COALESCE(MAX(id),0)+1 FROM catalog_category')}"
    cid = db.insert("catalog_category", data)
    write_log(user, "数据资源目录", "新增目录分类", body.name, "", client_ip(request))
    return ok({"id": cid}, msg="分类已创建")


@router.put("/categories/{cid}")
def update_category(cid: int, body: CategoryBody, request: Request, user: dict = Depends(current_user)):
    db.update("catalog_category", cid, body.dict())
    write_log(user, "数据资源目录", "修改目录分类", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/categories/{cid}")
def delete_category(cid: int, request: Request, user: dict = Depends(current_user)):
    if db.scalar("SELECT COUNT(*) FROM catalog_item WHERE category_id=?", (cid,)):
        fail("该分类下存在目录，无法删除")
    db.run("DELETE FROM catalog_category WHERE id=?", (cid,))
    write_log(user, "数据资源目录", "删除目录分类", str(cid), "", client_ip(request))
    return ok(msg="已删除")


@router.get("/items")
def list_items(keyword: str = "", status: str = "", cat_type: str = "", category_id: int = 0, dept: str = "", share_type: str = "",
               page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if keyword:
        where.append("(i.name LIKE ? OR i.code LIKE ? OR i.dept_name LIKE ?)")
        params += [f"%{keyword}%"] * 3
    if status:
        where.append("i.status=?")
        params.append(status)
    if cat_type:
        where.append("c.cat_type=?")
        params.append(cat_type)
    if category_id:
        where.append("i.category_id=?")
        params.append(category_id)
    if dept:
        where.append("i.dept_name=?")
        params.append(dept)
    if share_type:
        where.append("i.share_type=?")
        params.append(share_type)
    sql = f"""SELECT i.*, c.name AS category_name, c.cat_type FROM catalog_item i
              LEFT JOIN catalog_category c ON c.id=i.category_id WHERE {' AND '.join(where)}"""
    data, total = db.paginate(sql, params, page, page_size, "i.id DESC")
    for d in data:
        d["status_text"] = STATUS_TEXT.get(d["status"], d["status"])
        d["resource_count"] = db.scalar("SELECT COUNT(*) FROM resource_item WHERE catalog_id=?", (d["id"],))
    counts = {r["status"]: r["value"] for r in db.rows("SELECT status, COUNT(*) AS value FROM catalog_item GROUP BY status")}
    return ok({"list": data, "total": total, "counts": counts})


@router.get("/items/{item_id}")
def get_item(item_id: int, user: dict = Depends(current_user)):
    item = db.one("SELECT i.*, c.name AS category_name, c.cat_type FROM catalog_item i LEFT JOIN catalog_category c ON c.id=i.category_id WHERE i.id=?", (item_id,))
    if not item:
        fail("目录不存在", status=404)
    item["resources"] = db.rows("SELECT * FROM resource_item WHERE catalog_id=? ORDER BY id", (item_id,))
    item["status_text"] = STATUS_TEXT.get(item["status"], item["status"])
    return ok(item)


class CatalogBody(BaseModel):
    name: str
    category_id: int
    dept_name: str
    share_type: str = "有条件共享"
    open_type: str = "有条件开放"
    update_cycle: str = "每月"
    description: str = ""
    item_count: int = 0
    owner: str = ""


@router.post("/items")
def create_item(body: CatalogBody, request: Request, user: dict = Depends(current_user)):
    if db.scalar("SELECT COUNT(*) FROM catalog_item WHERE name=? AND category_id=?", (body.name, body.category_id)):
        fail("同一分类下已存在同名目录")
    org = db.one("SELECT id FROM sys_org WHERE name=?", (body.dept_name,))
    seq = db.scalar("SELECT COALESCE(MAX(id),0)+1 FROM catalog_item")
    data = body.dict()
    data.update({"code": f"JSSJ-{body.category_id:02d}-{seq:04d}", "org_id": org["id"] if org else None,
                 "status": "draft", "version": "V1.0", "data_count": 0,
                 "owner": body.owner or user["real_name"], "created_at": now()})
    iid = db.insert("catalog_item", data)
    write_log(user, "数据资源目录", "新增目录", body.name, "创建草稿目录", client_ip(request))
    return ok({"id": iid}, msg="目录草稿已创建")


@router.put("/items/{item_id}")
def update_item(item_id: int, body: CatalogBody, request: Request, user: dict = Depends(current_user)):
    item = db.one("SELECT * FROM catalog_item WHERE id=?", (item_id,))
    if not item:
        fail("目录不存在", status=404)
    if item["status"] in ("online", "offline"):
        fail("已上线/已下线目录需先撤回后才能修改")
    db.update("catalog_item", item_id, body.dict())
    write_log(user, "数据资源目录", "修改目录", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/items/{item_id}")
def delete_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    item = db.one("SELECT * FROM catalog_item WHERE id=?", (item_id,))
    if not item:
        fail("目录不存在", status=404)
    if item["status"] != "draft":
        fail("仅草稿状态的目录可以删除")
    db.run("DELETE FROM resource_item WHERE catalog_id=?", (item_id,))
    db.run("DELETE FROM catalog_item WHERE id=?", (item_id,))
    write_log(user, "数据资源目录", "删除目录", item["name"], "", client_ip(request))
    return ok(msg="已删除")


def _transition(item_id: int, from_status: tuple, to: dict, user: dict, action: str, request: Request, extra: dict | None = None):
    item = db.one("SELECT * FROM catalog_item WHERE id=?", (item_id,))
    if not item:
        fail("目录不存在", status=404)
    if item["status"] not in from_status:
        fail(f"当前状态「{STATUS_TEXT.get(item['status'], item['status'])}」不允许执行该操作")
    data = dict(to)
    if extra:
        data.update(extra)
    db.update("catalog_item", item_id, data)
    write_log(user, "数据资源目录", action, item["name"], f"{STATUS_TEXT.get(item['status'])} → {STATUS_TEXT.get(data['status'])}", client_ip(request))
    return item


@router.post("/items/{item_id}/submit")
def submit_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    item = _transition(item_id, ("draft", "rejected"), {"status": "pending"}, user, "提交目录审核", request)
    db.insert("todo", {"title": f"{item['dept_name']}提交的“{item['name']}”目录待审核", "todo_type": "目录审核", "biz_module": "catalog", "biz_id": item_id, "org_name": item["dept_name"], "assignee": "admin", "status": "pending", "priority": "普通", "due_at": now()[:10], "created_at": now()})
    return ok(msg="已提交审核")


@router.post("/items/{item_id}/approve")
def approve_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    if user["role_code"] not in ("admin", "center_auditor"):
        fail("仅中心管理员/中心审核员可审核目录", status=403)
    _transition(item_id, ("pending",), {"status": "published", "published_at": now()}, user, "审核通过目录", request)
    db.run("UPDATE todo SET status='done' WHERE biz_module='catalog' AND biz_id=? AND status='pending'", (item_id,))
    return ok(msg="审核通过，目录已发布")


@router.post("/items/{item_id}/reject")
def reject_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    if user["role_code"] not in ("admin", "center_auditor"):
        fail("仅中心管理员/中心审核员可审核目录", status=403)
    _transition(item_id, ("pending",), {"status": "rejected"}, user, "退回目录", request)
    db.run("UPDATE todo SET status='done' WHERE biz_module='catalog' AND biz_id=? AND status='pending'", (item_id,))
    return ok(msg="已退回")


@router.post("/items/{item_id}/online")
def online_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    item = _transition(item_id, ("published", "offline"), {"status": "online"}, user, "目录上线", request)
    # 首次上线时自动挂接一个默认库表资源
    if not db.scalar("SELECT COUNT(*) FROM resource_item WHERE catalog_id=?", (item_id,)):
        db.insert("resource_item", {"catalog_id": item_id, "name": item["name"], "res_type": "库表", "format": "数据库表",
                                    "update_cycle": item["update_cycle"], "data_count": item.get("data_count") or 0,
                                    "provider_dept": item["dept_name"], "status": "online", "description": item.get("description") or "",
                                    "api_url": "", "created_at": now()})
    return ok(msg="目录已上线")


@router.post("/items/{item_id}/offline")
def offline_item(item_id: int, request: Request, user: dict = Depends(current_user)):
    _transition(item_id, ("online",), {"status": "offline"}, user, "目录下线", request)
    return ok(msg="目录已下线")


@router.get("/stats")
def catalog_stats(user: dict = Depends(current_user)):
    by_type = db.rows("""SELECT c.cat_type AS name, COUNT(i.id) AS value FROM catalog_category c
                         JOIN catalog_item i ON i.category_id=c.id GROUP BY c.cat_type""")
    by_status = db.rows("SELECT status AS name, COUNT(*) AS value FROM catalog_item GROUP BY status")
    by_cycle = db.rows("SELECT update_cycle AS name, COUNT(*) AS value FROM catalog_item GROUP BY update_cycle")
    by_dept = db.rows("SELECT dept_name AS name, COUNT(*) AS value FROM catalog_item GROUP BY dept_name ORDER BY value DESC LIMIT 10")
    by_share = db.rows("SELECT share_type AS name, COUNT(*) AS value FROM catalog_item GROUP BY share_type")
    return ok({"by_type": by_type, "by_status": by_status, "by_cycle": by_cycle, "by_dept": by_dept, "by_share": by_share,
               "total": db.scalar("SELECT COUNT(*) FROM catalog_item"), "online": db.scalar("SELECT COUNT(*) FROM catalog_item WHERE status='online'"),
               "items": db.scalar("SELECT COALESCE(SUM(item_count),0) FROM catalog_item"), "rows": db.scalar("SELECT COALESCE(SUM(data_count),0) FROM catalog_item")})


# ---------------- 资源（供门户资源申请/共享网站查询） ----------------
@router.get("/resources")
def list_resources(keyword: str = "", res_type: str = "", dept: str = "", cat_type: str = "", page: int = 1, page_size: int = 10, user: dict = Depends(current_user)):
    where, params = ["r.status='online'"], []
    if keyword:
        where.append("(r.name LIKE ? OR r.provider_dept LIKE ?)")
        params += [f"%{keyword}%", f"%{keyword}%"]
    if res_type:
        where.append("r.res_type=?")
        params.append(res_type)
    if dept:
        where.append("r.provider_dept=?")
        params.append(dept)
    if cat_type:
        where.append("c.cat_type=?")
        params.append(cat_type)
    sql = f"""SELECT r.*, i.name AS catalog_name, i.code AS catalog_code, i.share_type, i.open_type, c.name AS category_name, c.cat_type
              FROM resource_item r LEFT JOIN catalog_item i ON i.id=r.catalog_id LEFT JOIN catalog_category c ON c.id=i.category_id
              WHERE {' AND '.join(where)}"""
    data, total = db.paginate(sql, params, page, page_size, "r.id DESC")
    return ok({"list": data, "total": total})
