"""标签画像系统：标签分类目录、标签管理、标签地图、画像管理。"""
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from .. import db
from ..deps import client_ip, current_user, fail, now, ok, write_log

router = APIRouter(prefix="/api/tag", tags=["标签画像"])


@router.get("/categories")
def list_categories(subject: str = "", user: dict = Depends(current_user)):
    where, params = "1=1", []
    if subject:
        where += " AND subject=?"
        params.append(subject)
    data = db.rows(f"""SELECT c.*, (SELECT COUNT(*) FROM tag t WHERE t.category_id=c.id) AS tag_count
                       FROM tag_category c WHERE {where} ORDER BY sort, id""", params)
    return ok(data)


class CategoryBody(BaseModel):
    name: str
    code: str = ""
    parent_id: int = 0
    subject: str = "人口"
    sort: int = 0


@router.post("/categories")
def create_category(body: CategoryBody, request: Request, user: dict = Depends(current_user)):
    data = body.dict()
    if not data["code"]:
        data["code"] = f"TAG_C{db.scalar('SELECT COALESCE(MAX(id),0)+1 FROM tag_category')}"
    cid = db.insert("tag_category", data)
    write_log(user, "标签画像", "新增标签分类", body.name, body.subject, client_ip(request))
    return ok({"id": cid}, msg="标签分类已创建")


@router.put("/categories/{cid}")
def update_category(cid: int, body: CategoryBody, request: Request, user: dict = Depends(current_user)):
    db.update("tag_category", cid, body.dict())
    write_log(user, "标签画像", "修改标签分类", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/categories/{cid}")
def delete_category(cid: int, request: Request, user: dict = Depends(current_user)):
    if db.scalar("SELECT COUNT(*) FROM tag WHERE category_id=?", (cid,)):
        fail("该分类下存在标签，无法删除")
    db.run("DELETE FROM tag_category WHERE id=?", (cid,))
    write_log(user, "标签画像", "删除标签分类", str(cid), "", client_ip(request))
    return ok(msg="已删除")


@router.get("/tags")
def list_tags(category_id: int = 0, subject: str = "", keyword: str = "", page: int = 1, page_size: int = 12, user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if category_id:
        where.append("t.category_id=?")
        params.append(category_id)
    if subject:
        where.append("t.subject=?")
        params.append(subject)
    if keyword:
        where.append("(t.name LIKE ? OR t.description LIKE ?)")
        params += [f"%{keyword}%"] * 2
    sql = f"""SELECT t.*, c.name AS category_name FROM tag t LEFT JOIN tag_category c ON c.id=t.category_id WHERE {' AND '.join(where)}"""
    data, total = db.paginate(sql, params, page, page_size, "t.ref_count DESC, t.id")
    return ok({"list": data, "total": total})


class TagBody(BaseModel):
    name: str
    category_id: int
    subject: str = "人口"
    tag_type: str = "静态"
    share_type: str = "公共"
    rule: str = ""
    refresh_cycle: str = "每日"
    description: str = ""
    owner_dept: str = "省大数据管理中心"


@router.post("/tags")
def create_tag(body: TagBody, request: Request, user: dict = Depends(current_user)):
    if db.scalar("SELECT COUNT(*) FROM tag WHERE name=? AND category_id=?", (body.name, body.category_id)):
        fail("该分类下已存在同名标签")
    data = {**body.dict(), "star": 4, "ref_count": 0, "view_count": 0, "status": "enabled", "created_at": now()}
    tid = db.insert("tag", data)
    write_log(user, "标签画像", "创建标签", body.name, body.subject, client_ip(request))
    return ok({"id": tid}, msg="标签已创建")


@router.put("/tags/{tid}")
def update_tag(tid: int, body: TagBody, request: Request, user: dict = Depends(current_user)):
    db.update("tag", tid, body.dict())
    write_log(user, "标签画像", "修改标签", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/tags/{tid}")
def delete_tag(tid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM tag WHERE id=?", (tid,))
    write_log(user, "标签画像", "删除标签", str(tid), "", client_ip(request))
    return ok(msg="已删除")


@router.get("/portraits")
def list_portraits(subject: str = "", keyword: str = "", user: dict = Depends(current_user)):
    where, params = ["1=1"], []
    if subject:
        where.append("subject=?")
        params.append(subject)
    if keyword:
        where.append("(name LIKE ? OR description LIKE ?)")
        params += [f"%{keyword}%"] * 2
    data = db.rows(f"SELECT * FROM portrait WHERE {' AND '.join(where)} ORDER BY id", params)
    for d in data:
        ids = [int(x) for x in (d["tag_ids"] or "").split(",") if x.strip().isdigit()]
        d["tags"] = db.rows(f"SELECT id, name FROM tag WHERE id IN ({','.join('?' * len(ids))})", ids) if ids else []
    return ok(data)


class PortraitBody(BaseModel):
    name: str
    subject: str = "人口"
    tag_ids: str = ""
    description: str = ""
    color: str = "#1f6feb"


@router.post("/portraits")
def create_portrait(body: PortraitBody, request: Request, user: dict = Depends(current_user)):
    data = {**body.dict(), "user_count": 0, "status": "enabled", "updated_at": now()}
    pid = db.insert("portrait", data)
    write_log(user, "标签画像", "新建画像", body.name, body.subject, client_ip(request))
    return ok({"id": pid}, msg="画像已创建")


@router.put("/portraits/{pid}")
def update_portrait(pid: int, body: PortraitBody, request: Request, user: dict = Depends(current_user)):
    db.update("portrait", pid, {**body.dict(), "updated_at": now()})
    write_log(user, "标签画像", "修改画像", body.name, "", client_ip(request))
    return ok(msg="已保存")


@router.delete("/portraits/{pid}")
def delete_portrait(pid: int, request: Request, user: dict = Depends(current_user)):
    db.run("DELETE FROM portrait WHERE id=?", (pid,))
    write_log(user, "标签画像", "删除画像", str(pid), "", client_ip(request))
    return ok(msg="已删除")


@router.get("/overview")
def overview(user: dict = Depends(current_user)):
    summary = {
        "tag_total": db.scalar("SELECT COUNT(*) FROM tag"),
        "category_total": db.scalar("SELECT COUNT(*) FROM tag_category"),
        "portrait_total": db.scalar("SELECT COUNT(*) FROM portrait"),
        "public_tag": db.scalar("SELECT COUNT(*) FROM tag WHERE share_type='公共'"),
        "dynamic_tag": db.scalar("SELECT COUNT(*) FROM tag WHERE tag_type='动态'"),
        "ref_total": db.scalar("SELECT COALESCE(SUM(ref_count),0) FROM tag"),
    }
    by_subject = db.rows("SELECT subject AS name, COUNT(*) AS value FROM tag GROUP BY subject")
    by_type = db.rows("SELECT tag_type AS name, COUNT(*) AS value FROM tag GROUP BY tag_type")
    top = db.rows("SELECT name, subject, ref_count, view_count, star FROM tag ORDER BY ref_count DESC LIMIT 8")
    cats = db.rows("""SELECT c.id, c.name, c.subject, COUNT(t.id) AS tag_count FROM tag_category c
                      LEFT JOIN tag t ON t.category_id=c.id GROUP BY c.id ORDER BY c.subject, c.sort""")
    return ok({"summary": summary, "by_subject": by_subject, "by_type": by_type, "top": top, "cats": cats})
