"""SQLite 访问层：连接管理、查询辅助、建表 DDL。"""
import sqlite3
from contextlib import contextmanager
from typing import Any, Iterable

from .config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS sys_org (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, code TEXT UNIQUE, parent_id INTEGER DEFAULT 0,
  org_type TEXT DEFAULT '省级部门', contact TEXT, phone TEXT, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sys_user (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  real_name TEXT, org_id INTEGER, post TEXT, phone TEXT, email TEXT,
  role_code TEXT DEFAULT 'dept_operator', status TEXT DEFAULT 'active',
  last_login TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS sys_role (
  code TEXT PRIMARY KEY, name TEXT, description TEXT, permissions TEXT
);
CREATE TABLE IF NOT EXISTS sys_app (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, code TEXT UNIQUE, url TEXT, category TEXT, status TEXT DEFAULT 'enabled',
  sso INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS sys_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT, real_name TEXT, action TEXT, target TEXT, detail TEXT, ip TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS catalog_category (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, code TEXT, parent_id INTEGER DEFAULT 0, cat_type TEXT, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS catalog_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE, name TEXT, category_id INTEGER, org_id INTEGER, dept_name TEXT,
  share_type TEXT, open_type TEXT, update_cycle TEXT, description TEXT,
  status TEXT DEFAULT 'draft', version TEXT DEFAULT 'V1.0', data_count INTEGER DEFAULT 0,
  item_count INTEGER DEFAULT 0, owner TEXT, published_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS resource_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  catalog_id INTEGER, name TEXT, res_type TEXT, format TEXT, update_cycle TEXT,
  data_count INTEGER DEFAULT 0, provider_dept TEXT, status TEXT DEFAULT 'online',
  description TEXT, api_url TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS apply_order (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT UNIQUE, resource_id INTEGER, resource_name TEXT, res_type TEXT,
  apply_org TEXT, apply_user TEXT, provider_dept TEXT, purpose TEXT,
  scope TEXT DEFAULT '共享', freq TEXT, status TEXT DEFAULT 'pending_center',
  current_node TEXT, remark TEXT, expire_at TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS apply_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER, node TEXT, action TEXT, operator TEXT, comment TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS share_task (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_no TEXT UNIQUE, order_id INTEGER, resource_name TEXT, mode TEXT, freq TEXT,
  status TEXT DEFAULT 'running', progress INTEGER DEFAULT 100, last_run_at TEXT,
  total_rows INTEGER DEFAULT 0, today_rows INTEGER DEFAULT 0, owner TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS objection (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT UNIQUE, resource_name TEXT, apply_org TEXT, obj_type TEXT, description TEXT,
  status TEXT DEFAULT 'pending', provider_dept TEXT, handler TEXT, reply TEXT,
  created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS open_service (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, category TEXT, method TEXT DEFAULT 'GET', path TEXT, description TEXT,
  status TEXT DEFAULT 'online', calls INTEGER DEFAULT 0, applies INTEGER DEFAULT 0,
  provider_dept TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS collect_task (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT UNIQUE, name TEXT, dept_name TEXT, res_type TEXT, source TEXT,
  target_table TEXT, cycle TEXT, status TEXT DEFAULT 'pending', progress INTEGER DEFAULT 0,
  rows INTEGER DEFAULT 0, quality_rate REAL DEFAULT 100, deadline TEXT, owner TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS collect_job (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER, name TEXT, job_type TEXT, status TEXT DEFAULT 'running',
  last_run TEXT, next_run TEXT, rows INTEGER DEFAULT 0, duration_ms INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS quality_rule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, rule_type TEXT, target_table TEXT, expression TEXT, level TEXT DEFAULT '中', enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS quality_issue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER, dept_name TEXT, table_name TEXT, field TEXT, rule_name TEXT,
  total INTEGER DEFAULT 0, issue_count INTEGER DEFAULT 0, status TEXT DEFAULT 'open', created_at TEXT
);

CREATE TABLE IF NOT EXISTS demand (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT UNIQUE, name TEXT, category TEXT, org_name TEXT, applicant TEXT, description TEXT,
  items TEXT, status TEXT DEFAULT 'submitted', supply_dept TEXT, urgency TEXT DEFAULT '普通',
  deadline TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS indicator (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT, name TEXT, category TEXT, weight REAL DEFAULT 0, max_score REAL DEFAULT 10,
  min_score REAL DEFAULT 0, method TEXT, freq TEXT, status TEXT DEFAULT 'enabled', description TEXT
);
CREATE TABLE IF NOT EXISTS eval_model (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, description TEXT, indicator_ids TEXT, status TEXT DEFAULT 'enabled', created_at TEXT
);
CREATE TABLE IF NOT EXISTS eval_task (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, model_id INTEGER, period TEXT, cycle TEXT, objects TEXT,
  status TEXT DEFAULT 'draft', start_at TEXT, end_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS eval_result (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER, dept_name TEXT, total_score REAL, rank INTEGER,
  detail TEXT, status TEXT DEFAULT 'generated', created_at TEXT
);
CREATE TABLE IF NOT EXISTS appeal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  result_id INTEGER, dept_name TEXT, reason TEXT, status TEXT DEFAULT 'submitted',
  reply TEXT, handler TEXT, created_at TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS tag_category (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, code TEXT, parent_id INTEGER DEFAULT 0, subject TEXT DEFAULT '人口', sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, category_id INTEGER, subject TEXT, tag_type TEXT DEFAULT '静态',
  share_type TEXT DEFAULT '公共', rule TEXT, refresh_cycle TEXT, description TEXT,
  owner_dept TEXT, star INTEGER DEFAULT 4, ref_count INTEGER DEFAULT 0, view_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'enabled', created_at TEXT
);
CREATE TABLE IF NOT EXISTS portrait (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, subject TEXT, tag_ids TEXT, description TEXT, color TEXT DEFAULT '#1f6feb',
  user_count INTEGER DEFAULT 0, status TEXT DEFAULT 'enabled', updated_at TEXT
);

CREATE TABLE IF NOT EXISTS alert_rule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, metric TEXT, threshold TEXT, level TEXT DEFAULT '一般', channel TEXT DEFAULT '站内消息',
  enabled INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS alert_event (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_name TEXT, level TEXT DEFAULT '一般', object TEXT, content TEXT,
  status TEXT DEFAULT 'open', created_at TEXT, resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS msg_type (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE, name TEXT, source_system TEXT, description TEXT, enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS msg_channel (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE, name TEXT, channel_type TEXT, config TEXT, enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS msg_rule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  msg_type_id INTEGER, channel_ids TEXT, template TEXT, enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS message (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT, content TEXT, msg_type TEXT, sender TEXT, receiver TEXT, receiver_org TEXT,
  level TEXT DEFAULT '普通', status TEXT DEFAULT 'unread', biz_link TEXT, created_at TEXT
);

CREATE TABLE IF NOT EXISTS log_login (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT, real_name TEXT, ip TEXT, result TEXT DEFAULT '成功', reason TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS log_operation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT, real_name TEXT, module TEXT, action TEXT, target TEXT, detail TEXT, ip TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS log_access (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT, real_name TEXT, module TEXT, path TEXT, ip TEXT, result TEXT DEFAULT '正常', created_at TEXT
);
CREATE TABLE IF NOT EXISTS log_service (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caller TEXT, service_name TEXT, method TEXT, path TEXT, status_code INTEGER DEFAULT 200,
  duration_ms INTEGER DEFAULT 0, result TEXT DEFAULT '成功', created_at TEXT
);

CREATE TABLE IF NOT EXISTS notice (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT, category TEXT DEFAULT '通知公告', content TEXT, source TEXT,
  pinned INTEGER DEFAULT 0, status TEXT DEFAULT 'published', publisher TEXT,
  views INTEGER DEFAULT 0, published_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS todo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT, todo_type TEXT, biz_module TEXT, biz_id INTEGER, org_name TEXT,
  assignee TEXT, status TEXT DEFAULT 'pending', priority TEXT DEFAULT '普通',
  due_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS project (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT, phase TEXT, owner_unit TEXT, manager TEXT, progress INTEGER DEFAULT 0,
  status TEXT DEFAULT '进行中', milestone TEXT, start_at TEXT, end_at TEXT, description TEXT
);
CREATE TABLE IF NOT EXISTS kb_doc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT, category TEXT, file_type TEXT, size TEXT, downloads INTEGER DEFAULT 0, created_at TEXT
);
CREATE TABLE IF NOT EXISTS stat_metric (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metric TEXT, period TEXT, value REAL
);
"""


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@contextmanager
def get_conn():
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(SCHEMA)


def rows(sql: str, params: Iterable[Any] = ()) -> list[dict]:
    with get_conn() as conn:
        cur = conn.execute(sql, tuple(params))
        return [dict(r) for r in cur.fetchall()]


def one(sql: str, params: Iterable[Any] = ()) -> dict | None:
    with get_conn() as conn:
        cur = conn.execute(sql, tuple(params))
        r = cur.fetchone()
        return dict(r) if r else None


def scalar(sql: str, params: Iterable[Any] = (), default=0):
    r = one(sql, params)
    if not r:
        return default
    v = list(r.values())[0]
    return default if v is None else v


def run(sql: str, params: Iterable[Any] = ()) -> int:
    with get_conn() as conn:
        cur = conn.execute(sql, tuple(params))
        return cur.lastrowid


def update(table: str, row_id: int, data: dict) -> None:
    """按主键更新指定字段（仅允许字母数字下划线字段名）。"""
    fields = [k for k in data if k.replace("_", "").isalnum()]
    if not fields:
        return
    sets = ", ".join(f"{k}=?" for k in fields)
    run(f"UPDATE {table} SET {sets} WHERE id=?", [data[k] for k in fields] + [row_id])


def insert(table: str, data: dict) -> int:
    fields = [k for k in data if k.replace("_", "").isalnum()]
    ph = ",".join("?" for _ in fields)
    return run(f"INSERT INTO {table} ({','.join(fields)}) VALUES ({ph})", [data[k] for k in fields])


def paginate(sql: str, params: Iterable[Any], page: int, page_size: int, order_by: str = "id DESC"):
    """返回 (列表, 总数)。sql 为不带 LIMIT 的 SELECT。"""
    total = scalar(f"SELECT COUNT(*) FROM ({sql}) t", params, 0)
    page = max(1, page)
    page_size = min(max(1, page_size), 500)
    data = rows(f"{sql} ORDER BY {order_by} LIMIT ? OFFSET ?", list(params) + [page_size, (page - 1) * page_size])
    return data, total
