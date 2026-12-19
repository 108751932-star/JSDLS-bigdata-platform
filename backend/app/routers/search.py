"""统一全文检索：跨目录、资源、开放服务、公告、知识库、标签、需求的综合检索。"""
from fastapi import APIRouter, Depends

from .. import db
from ..deps import current_user, ok

router = APIRouter(prefix="/api/search", tags=["统一全文检索"])

HOT_WORDS = ["人口信息", "企业登记", "医保参保", "数据归集", "共享申请", "电子证照", "目录编制", "接口服务", "评估指标", "开放数据"]


@router.get("")
def search(q: str = "", scope: str = "", page: int = 1, page_size: int = 8, user: dict = Depends(current_user)):
    q = (q or "").strip()
    if not q:
        return ok({"q": q, "groups": [], "total": 0})
    kw = f"%{q}%"
    groups = []

    def add(scope_key: str, title: str, items: list, link_prefix: str):
        if scope and scope != scope_key:
            return
        groups.append({"scope": scope_key, "title": title, "count": len(items), "items": items[:page_size]})

    catalogs = db.rows("SELECT id, name, code, dept_name, status, description FROM catalog_item WHERE name LIKE ? OR code LIKE ? OR description LIKE ? ORDER BY id LIMIT 50", (kw, kw, kw))
    add("catalog", "资源目录", [{"id": c["id"], "title": c["name"], "sub": f"{c['code']} · {c['dept_name']}", "tag": {"online": "已上线", "published": "已发布", "pending": "待审核", "draft": "草稿", "offline": "已下线", "rejected": "已退回"}.get(c["status"], c["status"]), "link": "#/catalog/list?keyword=" + q} for c in catalogs], "#/catalog")

    resources = db.rows("SELECT id, name, res_type, provider_dept, description FROM resource_item WHERE status='online' AND (name LIKE ? OR description LIKE ?) LIMIT 50", (kw, kw))
    add("resource", "数据资源", [{"id": r["id"], "title": r["name"], "sub": f"{r['res_type']} · {r['provider_dept']}", "tag": r["res_type"], "link": "#/portal/resources?keyword=" + q} for r in resources], "#/portal/resources")

    services = db.rows("SELECT id, name, category, method, path, provider_dept FROM open_service WHERE name LIKE ? OR description LIKE ? LIMIT 50", (kw, kw))
    add("open", "开放服务", [{"id": s["id"], "title": s["name"], "sub": f"{s['method']} {s['path']} · {s['provider_dept']}", "tag": s["category"], "link": "#/open/portal?keyword=" + q} for s in services], "#/open/portal")

    notices = db.rows("SELECT id, title, category, published_at FROM notice WHERE status='published' AND (title LIKE ? OR content LIKE ?) LIMIT 50", (kw, kw))
    add("notice", "通知公告", [{"id": n["id"], "title": n["title"], "sub": f"{n['category']} · {n['published_at']}", "tag": n["category"], "link": "#/portal/notices?id=" + str(n["id"])} for n in notices], "#/portal/notices")

    kb = db.rows("SELECT id, title, category, file_type FROM kb_doc WHERE title LIKE ? LIMIT 50", (kw,))
    add("kb", "知识中心", [{"id": k["id"], "title": k["title"], "sub": f"{k['category']} · {k['file_type']}", "tag": k["category"], "link": "#/portal/kb?keyword=" + q} for k in kb], "#/portal/kb")

    tags = db.rows("SELECT id, name, subject, description FROM tag WHERE name LIKE ? OR description LIKE ? LIMIT 50", (kw, kw))
    add("tag", "标签", [{"id": t["id"], "title": t["name"], "sub": f"{t['subject']} · {t['description']}", "tag": t["subject"], "link": "#/tag/list?keyword=" + q} for t in tags], "#/tag")

    demands = db.rows("SELECT id, no, name, org_name, status FROM demand WHERE name LIKE ? OR description LIKE ? LIMIT 50", (kw, kw))
    add("demand", "数据需求", [{"id": d["id"], "title": d["name"], "sub": f"{d['no']} · {d['org_name']}", "tag": d["status"], "link": "#/demand/list?keyword=" + q} for d in demands], "#/demand")

    total = sum(g["count"] for g in groups)
    return ok({"q": q, "groups": groups, "total": total})


@router.get("/hot")
def hot(user: dict = Depends(current_user)):
    # 热词基于真实数据词频 + 固定业务热词
    words = []
    for w in HOT_WORDS:
        cnt = db.scalar("SELECT COUNT(*) FROM catalog_item WHERE name LIKE ?", (f"%{w[:2]}%",), 0)
        words.append({"word": w, "count": cnt + 100 + len(w) * 7})
    words.sort(key=lambda x: -x["count"])
    return ok(words)
