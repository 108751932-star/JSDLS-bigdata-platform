"""演示数据初始化：首次启动时写入一套完整、可联动查询的业务数据。"""
import json
import random
from datetime import datetime, timedelta

from . import db
from .security import hash_password

rnd = random.Random(20261219)


def _dt(days_ago: int, hh: int = 9, mm: int = 0) -> str:
    d = datetime(2026, 12, 19, hh, mm) - timedelta(days=days_ago)
    return d.strftime("%Y-%m-%d %H:%M:%S")


def _d(days_ago: int) -> str:
    return _dt(days_ago).split(" ")[0]


DEPTS = [
    "省公安厅", "省民政厅", "省人力资源和社会保障厅", "省教育厅", "省卫生健康委员会",
    "省市场监督管理局", "省自然资源厅", "省住房和城乡建设厅", "省交通运输厅",
    "国家税务总局江苏省税务局", "省医疗保障局", "省发展和改革委员会", "省司法厅",
    "省生态环境厅", "省农业农村厅", "省水利厅", "省文化和旅游厅", "省应急管理厅",
    "省统计局", "省政务服务管理办公室",
]
CITIES = ["南京市", "苏州市", "无锡市", "常州市", "南通市", "徐州市", "扬州市", "盐城市", "泰州市", "镇江市", "淮安市", "连云港市", "宿迁市"]

CATALOG_DEFS = [
    # (分类名, 分类类型, [目录名...])
    ("综合人口信息", "基础目录", ["户籍人口基本信息", "常住人口基本信息", "流动人口登记信息", "出生医学证明信息", "婚姻登记信息", "死亡殡葬信息"]),
    ("综合法人信息", "基础目录", ["法人基础信息", "企业登记注册信息", "社会组织登记信息", "事业单位登记信息", "个体工商户登记信息"]),
    ("社会信用信息", "基础目录", ["法人信用红名单", "法人信用黑名单", "自然人信用记录", "行政许可信用信息", "行政处罚信用信息"]),
    ("电子证照信息", "基础目录", ["居民身份证电子证照", "营业执照电子证照", "机动车驾驶证电子证照", "不动产权证书电子证照", "结婚证电子证照"]),
    ("空间地理信息", "基础目录", ["行政区划空间数据", "地名地址信息", "国土空间规划数据", "自然资源遥感影像"]),
    ("全民健康", "主题目录", ["居民健康档案信息", "医疗机构执业信息", "医师执业注册信息", "医保参保信息", "医保结算信息", "疫苗接种信息"]),
    ("社会保障", "主题目录", ["养老保险参保信息", "工伤保险参保信息", "失业保险参保信息", "就业登记信息", "技能培训信息", "社保卡制发信息"]),
    ("教育文化", "主题目录", ["中小学学籍信息", "高等教育学籍信息", "教师资格认定信息", "公共图书馆资源信息", "文物保护单位信息"]),
    ("公共安全", "主题目录", ["实有人口登记信息", "机动车登记信息", "驾驶人信息", "旅馆住宿登记信息", "治安案件信息"]),
    ("市场监管", "主题目录", ["食品经营许可信息", "药品经营许可信息", "特种设备登记信息", "产品质量抽检信息", "企业年报信息"]),
    ("交通出行", "主题目录", ["道路运输经营许可信息", "客运班线信息", "公路路网信息", "公交线路信息", "港口经营信息"]),
    ("生态环境", "主题目录", ["环境空气质量监测信息", "重点污染源监测信息", "排污许可证信息", "饮用水水源地信息", "建设项目环评信息"]),
    ("政务服务", "主题目录", ["政务服务事项清单", "办件受理信息", "电子印章备案信息", "中介服务事项信息", "好差评评价信息"]),
    ("农业农村", "主题目录", ["农村土地承包信息", "农业机械登记信息", "农产品质量安全信息", "新型农业经营主体信息"]),
]

DEPT_CATALOGS = {
    "省公安厅": ["户籍人口登记信息", "机动车登记信息", "驾驶人信息", "实有人口登记信息"],
    "省民政厅": ["婚姻登记信息", "社会组织登记信息", "最低生活保障信息", "养老服务信息"],
    "省人力资源和社会保障厅": ["养老保险参保信息", "就业登记信息", "失业保险参保信息", "社保卡制发信息"],
    "省教育厅": ["中小学学籍信息", "高等教育学籍信息", "教师资格认定信息"],
    "省卫生健康委员会": ["居民健康档案信息", "医疗机构执业信息", "医师执业注册信息", "疫苗接种信息"],
    "省市场监督管理局": ["企业登记注册信息", "食品经营许可信息", "产品质量抽检信息", "企业年报信息"],
    "省自然资源厅": ["行政区划空间数据", "地名地址信息", "不动产权证书电子证照", "国土空间规划数据"],
    "省住房和城乡建设厅": ["建筑工程施工许可信息", "住房公积金缴存信息", "商品房网签备案信息"],
    "省交通运输厅": ["道路运输经营许可信息", "公路路网信息", "客运班线信息"],
    "国家税务总局江苏省税务局": ["纳税信用等级信息", "纳税人基础信息", "发票领用信息"],
    "省医疗保障局": ["医保参保信息", "医保结算信息", "药品目录信息"],
    "省司法厅": ["律师执业信息", "公证机构信息", "法律援助案件信息"],
    "省生态环境厅": ["环境空气质量监测信息", "排污许可证信息", "重点污染源监测信息"],
    "省应急管理厅": ["危险化学品经营许可信息", "安全生产许可信息", "应急预案备案信息"],
}

TAG_DEFS = [
    ("人口", "人口基础属性", ["性别", "年龄段", "户籍类型", "婚姻状况", "民族"]),
    ("人口", "社会民生属性", ["参保状态", "就业状态", "学历层次", "住房性质", "低保对象"]),
    ("人口", "行为特征属性", ["高频办事", "异地就业", "新市民", "灵活就业人员", "退役军人"]),
    ("人口", "重点关注属性", ["空巢老人", "困境儿童", "残疾人", "重点优抚对象"]),
    ("法人", "法人基础属性", ["企业规模", "行业门类", "登记状态", "成立年限", "注册资本区间"]),
    ("法人", "经营信用属性", ["纳税信用A级", "守信经营", "失信被执行", "经营异常", "高新技术企业"]),
    ("法人", "发展特征属性", ["规上企业", "专精特新", "上市后备", "外贸企业", "绿色工厂"]),
    ("事项", "政务服务属性", ["一网通办", "跨省通办", "秒批秒办", "免证办", "就近办"]),
]


def seed_if_empty() -> bool:
    """仅当库为空时写入演示数据，返回是否执行了初始化。"""
    if db.scalar("SELECT COUNT(*) FROM sys_user", default=0) > 0:
        return False

    # ---------- 组织 ----------
    db.insert("sys_org", {"name": "江苏省大数据管理中心", "code": "CENTER", "parent_id": 0, "org_type": "大数据中心", "contact": "值班室", "phone": "025-88880000", "sort": 0})
    org_ids: dict[str, int] = {}
    for i, name in enumerate(DEPTS, start=1):
        org_ids[name] = db.insert("sys_org", {"name": name, "code": f"DEPT{i:02d}", "parent_id": 1, "org_type": "省级部门", "contact": "数据管理员", "phone": f"025-83{i:04d}", "sort": i})
    for i, name in enumerate(CITIES, start=1):
        org_ids[name] = db.insert("sys_org", {"name": name, "code": f"CITY{i:02d}", "parent_id": 1, "org_type": "设区市", "contact": "大数据局", "phone": f"0{i}-8888{i:04d}", "sort": 100 + i})

    # ---------- 角色 / 用户 ----------
    roles = [
        ("admin", "中心管理员", "大数据管理中心业务管理员，拥有全部业务与配置权限", "*"),
        ("center_auditor", "中心审核员", "负责资源申请、目录、供需等业务的审核", "review"),
        ("dept_admin", "部门管理员", "数源部门管理员，审核本部门资源申请、管理本部门数据", "dept"),
        ("dept_operator", "部门操作员", "部门业务经办人员，编制目录、发起申请、报送数据", "dept"),
        ("sys_admin", "系统管理员", "负责用户、角色、应用、消息、日志等系统运维", "system"),
    ]
    for code, name, desc, perm in roles:
        db.insert("sys_role", {"code": code, "name": name, "description": desc, "permissions": perm})

    users = [
        ("admin", "admin123", "朱凌飞", 1, "中心管理员", "13800000001", "admin@jsdata.gov.cn", "admin", 0),
        ("auditor", "audit123", "王审核", 1, "中心审核员", "13800000002", "auditor@jsdata.gov.cn", "center_auditor", 1),
        ("sysadmin", "sys123", "李运维", 1, "系统管理员", "13800000003", "sysadmin@jsdata.gov.cn", "sys_admin", 2),
        ("deptadmin", "dept123", "陈静", org_ids["省公安厅"], "部门管理员", "13800000004", "chenjing@jsga.gov.cn", "dept_admin", 3),
        ("dept", "dept123", "张经办", org_ids["省公安厅"], "部门操作员", "13800000005", "zhangjb@jsga.gov.cn", "dept_operator", 4),
        ("dept_mz", "dept123", "刘民政", org_ids["省民政厅"], "部门操作员", "13800000006", "liumz@jsmz.gov.cn", "dept_operator", 5),
        ("dept_rs", "dept123", "赵人社", org_ids["省人力资源和社会保障厅"], "部门管理员", "13800000007", "zhaors@jshrss.gov.cn", "dept_admin", 6),
    ]
    for username, pwd, real_name, org_id, post, phone, email, role_code, i in users:
        db.insert("sys_user", {
            "username": username, "password_hash": hash_password(pwd), "real_name": real_name,
            "org_id": org_id, "post": post, "phone": phone, "email": email, "role_code": role_code,
            "status": "active", "last_login": _dt(i, 8, 30 + i), "created_at": _dt(300 - i),
        })

    # ---------- 应用 ----------
    apps = [
        ("大数据中心工作门户", "portal", "/portal", "门户"), ("数据资源目录系统", "catalog", "/catalog", "业务系统"),
        ("政务信息共享网站", "share-web", "/share", "门户"), ("公共数据开放网站", "open-web", "/open", "门户"),
        ("数据共享开放管理系统", "share", "/share-manage", "业务系统"), ("数据归集系统", "collect", "/collect", "业务系统"),
        ("数据供需对接系统", "demand", "/demand", "业务系统"), ("数据运行监控系统", "monitor", "/monitor", "业务系统"),
        ("统计分析评估系统", "evaluation", "/evaluation", "业务系统"), ("标签画像系统", "tag", "/tag", "业务系统"),
        ("统一用户管理系统", "user-center", "/system/user", "支撑系统"), ("统一消息系统", "message", "/message", "支撑系统"),
        ("统一日志系统", "log", "/log", "支撑系统"), ("统一全文检索", "search", "/search", "支撑系统"),
    ]
    for i, (name, code, url, cat) in enumerate(apps):
        db.insert("sys_app", {"name": name, "code": code, "url": url, "category": cat, "status": "enabled", "sso": 1, "created_at": _dt(200 - i)})

    # ---------- 目录分类 ----------
    cat_ids: dict[str, int] = {}
    cat_type_map: dict[str, str] = {}
    sort = 0
    for cname, ctype, _ in CATALOG_DEFS:
        sort += 1
        cid = db.insert("catalog_category", {"name": cname, "code": f"CAT{sort:02d}", "parent_id": 0, "cat_type": ctype, "sort": sort})
        cat_ids[cname] = cid
        cat_type_map[cname] = ctype
    # 部门目录挂在“部门目录”虚拟根下
    dept_root = db.insert("catalog_category", {"name": "部门目录", "code": "CAT_DEPT", "parent_id": 0, "cat_type": "部门目录", "sort": 99})
    dsort = 0
    dept_cat_root: dict[str, int] = {}
    for dept, _items in DEPT_CATALOGS.items():
        dsort += 1
        did = db.insert("catalog_category", {"name": dept, "code": f"CAT_D{dsort:02d}", "parent_id": dept_root, "cat_type": "部门目录", "sort": dsort})
        dept_cat_root[dept] = did

    # ---------- 目录 + 资源 ----------
    catalog_rows = []
    for cname, ctype, names in CATALOG_DEFS:
        for i, nm in enumerate(names):
            dept = rnd.choice(DEPTS[:12]) if ctype != "基础目录" else rnd.choice(["省公安厅", "省民政厅", "省人力资源和社会保障厅", "省市场监督管理局", "省自然资源厅"])
            if nm.startswith("户籍") or nm.startswith("实有") or nm.startswith("机动车") or nm.startswith("驾驶人"):
                dept = "省公安厅"
            elif nm.startswith("婚姻") or nm.startswith("社会组织") or nm.startswith("最低") or nm.startswith("养老"):
                dept = "省民政厅"
            elif nm.startswith("养老保险") or nm.startswith("就业") or nm.startswith("失业") or nm.startswith("社保卡"):
                dept = "省人力资源和社会保障厅"
            elif nm.startswith("中小学") or nm.startswith("高等") or nm.startswith("教师"):
                dept = "省教育厅"
            elif nm.startswith("居民健康") or nm.startswith("医疗") or nm.startswith("医师") or nm.startswith("疫苗"):
                dept = "省卫生健康委员会"
            elif nm.startswith("医保"):
                dept = "省医疗保障局"
            elif nm.startswith("企业") or nm.startswith("食品") or nm.startswith("产品") or nm.startswith("特种") or nm.startswith("药品"):
                dept = "省市场监督管理局"
            elif nm.startswith("行政区划") or nm.startswith("地名") or nm.startswith("国土") or nm.startswith("自然") or nm.startswith("不动产"):
                dept = "省自然资源厅"
            elif nm.startswith("道路") or nm.startswith("客运") or nm.startswith("公路") or nm.startswith("公交") or nm.startswith("港口"):
                dept = "省交通运输厅"
            elif nm.startswith("环境") or nm.startswith("重点污染") or nm.startswith("排污") or nm.startswith("饮用水") or nm.startswith("环评"):
                dept = "省生态环境厅"
            catalog_rows.append((nm, cat_ids[cname], dept, ctype))

    for dept, names in DEPT_CATALOGS.items():
        for nm in names:
            catalog_rows.append((nm, dept_cat_root[dept], dept, "部门目录"))

    # 去重（同名目录只保留一个）
    seen = set()
    uniq = []
    for r in catalog_rows:
        if r[0] in seen:
            continue
        seen.add(r[0])
        uniq.append(r)
    catalog_rows = uniq

    statuses = ["online"] * 12 + ["published"] * 3 + ["pending"] * 2 + ["draft", "offline", "rejected"]
    res_types = ["库表", "文件", "接口"]
    res_rows = []
    for i, (nm, cid, dept, ctype) in enumerate(catalog_rows):
        days = rnd.randint(20, 260)
        st = "online" if i > 12 else "online"
        if i % 17 == 15:
            st = "pending"
        elif i % 23 == 20:
            st = "draft"
        elif i % 29 == 25:
            st = "offline"
        elif i % 31 == 27:
            st = "rejected"
        elif i % 13 == 11:
            st = "published"
        else:
            st = "online"
        share_type = rnd.choice(["无条件共享", "无条件共享", "有条件共享", "有条件共享", "不予共享"])
        open_type = rnd.choice(["无条件开放", "有条件开放", "不予开放", "有条件开放"])
        code = f"JSSJ-{cid:02d}-{i + 1:04d}"
        data_count = rnd.randint(2000, 3_600_000)
        item_count = rnd.randint(12, 86)
        pub = _dt(days - 5) if st in ("online", "published", "offline") else None
        row = {
            "code": code, "name": nm, "category_id": cid, "org_id": org_ids[dept], "dept_name": dept,
            "share_type": share_type, "open_type": open_type,
            "update_cycle": rnd.choice(["实时", "每日", "每周", "每月", "每季度"]),
            "description": f"归集{dept}在履职过程中产生的{nm}，用于跨部门共享与业务协同。",
            "status": st, "version": "V1.0", "data_count": data_count, "item_count": item_count,
            "owner": rnd.choice(["张经办", "刘民政", "赵人社", "王数据", "李信息"]),
            "published_at": pub, "created_at": _dt(days, 10),
        }
        cid_new = db.insert("catalog_item", row)
        # 每个目录挂接 1~3 个资源
        for k in range(rnd.randint(1, 3)):
            rt = res_types[(i + k) % 3]
            rname = nm if rt == "库表" else (f"{nm}数据文件" if rt == "文件" else f"{nm}查询接口")
            res_rows.append((cid_new, rname, rt, dept, st, rnd.randint(1000, 2_000_000), _dt(days - 3)))
            db.insert("resource_item", {
                "catalog_id": cid_new, "name": rname, "res_type": rt,
                "format": {"库表": "数据库表", "文件": "CSV/XLSX", "接口": "RESTful API"}[rt],
                "update_cycle": row["update_cycle"], "data_count": rnd.randint(1000, 2_000_000),
                "provider_dept": dept, "status": "online" if st == "online" else st,
                "description": f"{nm}对应的{rt}资源，提供标准化共享服务。",
                "api_url": f"/api/open/{code.lower()}" if rt == "接口" else "",
                "created_at": _dt(days - 2),
            })

    resources = db.rows("SELECT * FROM resource_item WHERE status='online'")
    db.rows("SELECT * FROM catalog_item WHERE status='online'")

    # ---------- 资源申请 ----------
    apply_status = ["pending_center", "pending_provider", "approved", "approved", "approved", "rejected", "withdrawn", "pending_center", "pending_provider"]
    purposes = ["用于政务服务事项办理中的数据核验", "支撑“一网通办”业务场景数据比对", "用于社会保障待遇资格认证", "开展市场主体信用风险监测", "支撑跨部门联合监管业务", "用于教育入学资格核验", "用于医保基金监管分析"]
    for i in range(34):
        r = resources[i % len(resources)]
        days = rnd.randint(1, 90)
        st = apply_status[i % len(apply_status)]
        apply_dept = rnd.choice(DEPTS)
        if apply_dept == r["provider_dept"]:
            apply_dept = rnd.choice([d for d in DEPTS if d != r["provider_dept"]])
        order_no = f"SQ2026{1200 - days:04d}{i:03d}"
        current = {"pending_center": "大数据中心审核", "pending_provider": "资源提供部门审核", "approved": "已完成", "rejected": "已退回", "withdrawn": "已撤销"}[st]
        oid = db.insert("apply_order", {
            "order_no": order_no, "resource_id": r["id"], "resource_name": r["name"], "res_type": r["res_type"],
            "apply_org": apply_dept, "apply_user": rnd.choice(["张经办", "刘民政", "赵人社", "王申请"]),
            "provider_dept": r["provider_dept"], "purpose": rnd.choice(purposes),
            "scope": "共享", "freq": rnd.choice(["实时", "每日", "每周", "每月"]), "status": st,
            "current_node": current, "remark": "", "expire_at": _d(-180 + days),
            "created_at": _dt(days), "updated_at": _dt(max(0, days - rnd.randint(0, 2))),
        })
        db.insert("apply_log", {"order_id": oid, "node": "申请发起", "action": "提交", "operator": "张经办", "comment": "发起资源共享申请", "created_at": _dt(days)})
        if st != "pending_center":
            db.insert("apply_log", {"order_id": oid, "node": "大数据中心审核", "action": "通过" if st != "rejected" else "退回", "operator": "朱凌飞", "comment": "申请材料齐全，同意。" if st != "rejected" else "申请用途不明确，退回补充。", "created_at": _dt(max(0, days - 1))})
        if st in ("approved", "rejected") and st != "pending_center":
            db.insert("apply_log", {"order_id": oid, "node": "资源提供部门审核", "action": "通过" if st == "approved" else "退回", "operator": "陈静", "comment": "同意提供数据。" if st == "approved" else "数据涉及个人信息，需补充安全承诺函。", "created_at": _dt(max(0, days - 2))})

    # 共享任务（由已通过的申请生成）
    approved = db.rows("SELECT * FROM apply_order WHERE status='approved'")
    for i, o in enumerate(approved):
        db.insert("share_task", {
            "task_no": f"RW2026{o['id']:04d}", "order_id": o["id"], "resource_name": o["resource_name"],
            "mode": o["res_type"], "freq": o["freq"],
            "status": rnd.choice(["running", "running", "running", "paused", "completed"]),
            "progress": rnd.choice([100, 100, 100, 85, 92]), "last_run_at": _dt(rnd.randint(0, 3), 2),
            "total_rows": rnd.randint(50_000, 9_000_000), "today_rows": rnd.randint(0, 120_000),
            "owner": "李运维", "created_at": o["created_at"],
        })

    # ---------- 数据异议 ----------
    obj_types = ["信息错误", "返回失败", "调用问题", "其他"]
    obj_status = ["pending", "accepted", "processing", "replied", "closed", "pending"]
    for i in range(16):
        r = resources[(i * 5) % len(resources)]
        st = obj_status[i % len(obj_status)]
        days = rnd.randint(2, 60)
        db.insert("objection", {
            "no": f"YY2026{i + 1:04d}", "resource_name": r["name"], "apply_org": rnd.choice(DEPTS),
            "obj_type": rnd.choice(obj_types), "description": rnd.choice(["部分记录身份证号为空", "接口返回超时", "数据与实际业务不一致", "字段含义与说明不符", "调用返回权限不足"]),
            "status": st, "provider_dept": r["provider_dept"], "handler": "王审核" if st != "pending" else "",
            "reply": "已核实并修正数据。" if st in ("replied", "closed") else "",
            "created_at": _dt(days), "updated_at": _dt(max(0, days - 1)),
        })

    # ---------- 开放服务 ----------
    open_svcs = [
        ("企业登记注册信息查询", "市场监管", "GET", "/api/open/enterprise/register", "省市场监督管理局"),
        ("社会组织登记信息查询", "民政服务", "GET", "/api/open/org/social", "省民政厅"),
        ("医疗机构执业信息查询", "医疗卫生", "GET", "/api/open/medical/institution", "省卫生健康委员会"),
        ("中小学学籍信息核验", "教育服务", "POST", "/api/open/edu/student/verify", "省教育厅"),
        ("机动车登记信息核验", "交通出行", "POST", "/api/open/traffic/vehicle/verify", "省公安厅"),
        ("环境空气质量监测数据", "生态环境", "GET", "/api/open/env/air-quality", "省生态环境厅"),
        ("公路路网基础信息", "交通出行", "GET", "/api/open/traffic/road-network", "省交通运输厅"),
        ("行政区划代码查询", "地理空间", "GET", "/api/open/geo/division", "省自然资源厅"),
        ("旅行社名录信息", "文化旅游", "GET", "/api/open/culture/agency", "省文化和旅游厅"),
        ("社保参保状态核验", "社会保障", "POST", "/api/open/social/insurance/verify", "省人力资源和社会保障厅"),
        ("医保定点机构查询", "医疗卫生", "GET", "/api/open/medical/insurance-org", "省医疗保障局"),
        ("纳税信用等级查询", "信用服务", "GET", "/api/open/tax/credit", "国家税务总局江苏省税务局"),
    ]
    for i, (name, cat, method, path, dept) in enumerate(open_svcs):
        db.insert("open_service", {
            "name": name, "category": cat, "method": method, "path": path,
            "description": f"面向社会公众提供{name}，支持申请授权后调用。", "status": "online",
            "calls": rnd.randint(12_000, 860_000), "applies": rnd.randint(20, 320),
            "provider_dept": dept, "updated_at": _dt(rnd.randint(3, 60)),
        })

    # ---------- 归集任务 ----------
    c_status = ["completed", "processing", "processing", "pending", "overdue", "completed", "paused", "processing"]
    for i in range(24):
        dept = DEPTS[i % len(DEPTS)]
        st = c_status[i % len(c_status)]
        days = rnd.randint(3, 120)
        progress = 100 if st == "completed" else (rnd.randint(30, 85) if st == "processing" else (0 if st == "pending" else rnd.randint(10, 70)))
        ct_id = db.insert("collect_task", {
            "no": f"GJ2026{i + 1:04d}", "name": f"{dept}数据归集任务（2026年第{(i % 4) + 1}批）",
            "dept_name": dept, "res_type": ["库表", "文件", "接口"][i % 3],
            "source": rnd.choice(["部门前置库", "FTP文件目录", "政务外网接口", "Excel报表"]),
            "target_table": f"ods_{dept[:4]}_{i + 1:02d}", "cycle": rnd.choice(["实时", "每日", "每周", "每月"]),
            "status": st, "progress": progress, "rows": rnd.randint(5000, 2_800_000),
            "quality_rate": round(rnd.uniform(92.5, 99.9), 1),
            "deadline": _d(-15 + days), "owner": rnd.choice(["张经办", "刘民政", "赵人社"]), "created_at": _dt(days),
        })
        for j in range(rnd.randint(1, 2)):
            db.insert("collect_job", {
                "task_id": ct_id, "name": f"{dept}→中心前置库 同步作业{j + 1}", "job_type": ["库表同步", "文件采集", "接口采集"][(i + j) % 3],
                "status": "running" if st == "processing" else ("stopped" if st in ("paused", "overdue", "pending") else "finished"),
                "last_run": _dt(rnd.randint(0, 2), 1), "next_run": _dt(-1, 2), "rows": rnd.randint(1000, 500_000), "duration_ms": rnd.randint(800, 65000),
            })

    # 校验规则 & 质量问题
    rules = [
        ("身份证号非空校验", "非空", "ods_population_base", "id_card IS NOT NULL", "高"),
        ("身份证号格式校验", "格式", "ods_population_base", "REGEXP_LIKE(id_card,'^[1-9]\\\\d{17}[0-9Xx]$')", "高"),
        ("统一社会信用代码唯一性", "唯一", "ods_enterprise_base", "COUNT(DISTINCT uscc)=COUNT(uscc)", "高"),
        ("行政区划代码值域校验", "值域", "ods_geo_division", "LEFT(area_code,2) IN ('32')", "中"),
        ("手机号格式校验", "格式", "ods_population_base", "REGEXP_LIKE(phone,'^1[3-9]\\\\d{9}$')", "中"),
        ("参保状态一致性校验", "一致性", "ods_social_insurance", "status IN ('正常','暂停','终止')", "中"),
        ("办件时间逻辑校验", "一致性", "ods_gov_affair", "finish_time >= accept_time", "低"),
    ]
    for r in rules:
        db.insert("quality_rule", {"name": r[0], "rule_type": r[1], "target_table": r[2], "expression": r[3], "level": r[4], "enabled": 1})
    for i in range(14):
        dept = DEPTS[i % len(DEPTS)]
        rule = rules[i % len(rules)]
        total = rnd.randint(10_000, 500_000)
        db.insert("quality_issue", {
            "task_id": i + 1, "dept_name": dept, "table_name": rule[2], "field": rnd.choice(["id_card", "phone", "uscc", "area_code", "status"]),
            "rule_name": rule[0], "total": total, "issue_count": rnd.randint(12, 3800),
            "status": ["open", "notified", "fixed", "notified", "open"][i % 5], "created_at": _dt(rnd.randint(1, 30)),
        })

    # ---------- 供需需求 ----------
    dem_status = ["submitted", "distributed", "responsible", "supplied", "closed", "submitted", "distributed"]
    d_names = [
        ("义务教育入学资格核验数据需求", "事项需求", "省教育厅", "省公安厅"),
        ("低保对象家庭经济状况核对需求", "事项需求", "省民政厅", "省人力资源和社会保障厅"),
        ("医保参保人员户籍信息核验需求", "事项需求", "省医疗保障局", "省公安厅"),
        ("企业开办“一件事”数据共享需求", "事项需求", "省市场监督管理局", "国家税务总局江苏省税务局"),
        ("退役军人优待证办理数据需求", "事项需求", "省退役军人事务厅", "省公安厅"),
        ("残疾人两项补贴资格核验需求", "事项需求", "省民政厅", "省残疾人联合会"),
        ("高层次人才认定数据需求", "非事项需求", "省人力资源和社会保障厅", "省教育厅"),
        ("生态环境执法企业信息核验需求", "非事项需求", "省生态环境厅", "省市场监督管理局"),
        ("道路运输从业人员背景核查需求", "事项需求", "省交通运输厅", "省公安厅"),
        ("保障性住房申请家庭收入核对需求", "事项需求", "省住房和城乡建设厅", "省民政厅"),
        ("法律援助申请人经济状况核查需求", "事项需求", "省司法厅", "省民政厅"),
        ("农业补贴发放对象身份核验需求", "非事项需求", "省农业农村厅", "省公安厅"),
        ("困难学生资助资格认定数据需求", "事项需求", "省教育厅", "省民政厅"),
        ("安全生产许可企业信用核查需求", "非事项需求", "省应急管理厅", "省发展和改革委员会"),
        ("新就业形态劳动者参保数据需求", "非事项需求", "省人力资源和社会保障厅", "省市场监督管理局"),
        ("公共场所卫生许可数据核验需求", "事项需求", "省卫生健康委员会", "省市场监督管理局"),
        ("建设工程消防验收数据共享需求", "事项需求", "省住房和城乡建设厅", "省应急管理厅"),
        ("水资源税纳税人信息核验需求", "非事项需求", "省水利厅", "国家税务总局江苏省税务局"),
    ]
    for i, (nm, cat, org, sup) in enumerate(d_names):
        st = dem_status[i % len(dem_status)]
        days = rnd.randint(5, 150)
        db.insert("demand", {
            "no": f"XQ2026{i + 1:04d}", "name": nm, "category": cat, "org_name": org,
            "applicant": rnd.choice(["王需求", "李业务", "周经办"]), "description": f"{org}在办理相关业务过程中，需要共享{sup}的数据用于业务核验。",
            "items": rnd.choice(["姓名,身份证号,户籍地址", "统一社会信用代码,企业名称,登记状态", "姓名,参保状态,参保地", "姓名,婚姻登记状态"]),
            "status": st, "supply_dept": sup if st != "submitted" else "",
            "urgency": rnd.choice(["普通", "普通", "紧急"]), "deadline": _d(-20 + days), "created_at": _dt(days),
        })

    # ---------- 评估指标 / 模型 / 任务 / 结果 / 申诉 ----------
    indicators = [
        ("ZB01", "目录编制完成率", "归集", 20, 20, 0, "已发布目录数/应编目录数", "月度"),
        ("ZB02", "数据归集及时率", "归集", 20, 20, 0, "按时归集任务数/总任务数", "月度"),
        ("ZB03", "数据质量合格率", "治理", 20, 20, 0, "校验通过记录数/校验总记录数", "月度"),
        ("ZB04", "资源挂接率", "治理", 10, 10, 0, "已挂接资源目录数/已发布目录数", "月度"),
        ("ZB05", "共享申请响应及时率", "共享", 15, 15, 0, "3个工作日内办结申请数/申请总数", "月度"),
        ("ZB06", "数据共享调用量", "共享", 10, 10, 0, "当期共享接口/库表调用次数", "月度"),
        ("ZB07", "开放数据更新及时率", "开放", 10, 10, 0, "按时更新开放资源数/开放资源总数", "月度"),
        ("ZB08", "数据异议办结率", "共享", 10, 10, 0, "按期办结异议数/异议总数", "月度"),
        ("ZB09", "供需需求办结率", "应用", 15, 15, 0, "已供给需求数/需求总数", "季度"),
        ("ZB10", "目录信息项完整率", "归集", 10, 10, 0, "信息项填写完整目录数/目录总数", "月度"),
        ("ZB11", "数据更新频次达标率", "开放", 10, 10, 0, "更新频次达标资源数/资源总数", "月度"),
        ("ZB12", "应用接入活跃度", "应用", 10, 10, 0, "当期活跃应用数/接入应用总数", "季度"),
    ]
    for c, n, cat, w, mx, mn, m, f in indicators:
        db.insert("indicator", {"code": c, "name": n, "category": cat, "weight": w, "max_score": mx, "min_score": mn, "method": m, "freq": f, "status": "enabled", "description": f"{n}，计算方式：{m}"})

    for name, desc, ids in [
        ("2026年度数据共享开放绩效评估模型", "覆盖归集、治理、共享、开放、应用五个维度，面向省级部门与设区市", "1,2,3,4,5,6,7,8,9,10,11,12"),
        ("数据归集专项评估模型", "聚焦目录编制、归集及时性、数据质量", "1,2,3,4,10"),
        ("数据共享效能评估模型", "聚焦共享响应、调用量、异议办结", "5,6,8,12"),
    ]:
        db.insert("eval_model", {"name": name, "description": desc, "indicator_ids": ids, "status": "enabled", "created_at": _dt(120)})

    eval_depts = DEPTS[:10] + CITIES[:3]
    for t_i, (tname, period, cycle) in enumerate([("2026年第三季度数据共享开放绩效评估", "2026Q3", "季度"), ("2026年11月数据归集专项评估", "2026-11", "月度")]):
        tid = db.insert("eval_task", {"name": tname, "model_id": 1 if t_i == 0 else 2, "period": period, "cycle": cycle, "objects": "省级部门、设区市", "status": "finished" if t_i == 0 else "running", "start_at": _dt(40 - t_i * 15), "end_at": _dt(30 - t_i * 15), "created_at": _dt(45 - t_i * 15)})
        scores = []
        for d in eval_depts:
            base = rnd.uniform(78, 98) if t_i == 0 else rnd.uniform(72, 96)
            scores.append((d, round(base, 1)))
        scores.sort(key=lambda x: -x[1])
        for rank, (d, sc) in enumerate(scores, start=1):
            detail = json.dumps({f"指标{i + 1}": round(min(10, max(6, sc / 10 + rnd.uniform(-1, 1))), 1) for i in range(6)}, ensure_ascii=False)
            db.insert("eval_result", {"task_id": tid, "dept_name": d, "total_score": sc, "rank": rank, "detail": detail, "status": "published" if t_i == 0 else "generated", "created_at": _dt(29 - t_i * 15)})

    appeals = [
        (1, "省公安厅", "数据归集及时率扣分有误，我厅10月归集任务均已按期完成。", "submitted"),
        (2, "省教育厅", "目录编制完成率统计口径与实际情况不一致，申请复核。", "accepted"),
        (3, "省医疗保障局", "共享申请响应及时率未剔除节假日，申请重新核算。", "replied"),
        (4, "省交通运输厅", "数据质量合格率问题数据已全部整改，申请更新评分。", "closed"),
        (5, "省民政厅", "对11月归集专项评估中数据质量得分有异议。", "submitted"),
    ]
    for rid, d, reason, st in appeals:
        db.insert("appeal", {"result_id": rid, "dept_name": d, "reason": reason, "status": st, "reply": "已复核，维持原结果。" if st in ("replied", "closed") else "", "handler": "王审核" if st != "submitted" else "", "created_at": _dt(rnd.randint(1, 10)), "updated_at": _dt(rnd.randint(0, 1))})

    # ---------- 标签画像 ----------
    tc_ids: dict[str, int] = {}
    for subject, cat, names in TAG_DEFS:
        cid = db.insert("tag_category", {"name": cat, "code": f"TAG_{subject}_{len(tc_ids) + 1}", "parent_id": 0, "subject": subject, "sort": len(tc_ids) + 1})
        tc_ids[cat] = cid
        for j, nm in enumerate(names):
            db.insert("tag", {
                "name": nm, "category_id": cid, "subject": subject, "tag_type": "静态" if j < 3 else "动态",
                "share_type": rnd.choice(["公共", "公共", "私有"]), "rule": f"根据{subject}主题库字段计算{n}",
                "refresh_cycle": rnd.choice(["每日", "每周", "每月"]), "description": f"用于描述{subject}主体的{nm}特征标签",
                "owner_dept": rnd.choice(["省公安厅", "省民政厅", "省人力资源和社会保障厅", "省大数据管理中心"]),
                "star": rnd.randint(3, 5), "ref_count": rnd.randint(2, 86), "view_count": rnd.randint(30, 1200),
                "status": "enabled", "created_at": _dt(rnd.randint(10, 200)),
            })
    for i, (nm, subj, desc, color, cnt) in enumerate([
        ("常住老年人口画像", "人口", "60岁以上、本地户籍、参保正常、空巢老人等标签组合", "#2563eb", 18642),
        ("新市民群体画像", "人口", "非本地户籍、稳定就业、连续参保、租房居住等标签组合", "#0891b2", 52130),
        ("灵活就业人员画像", "人口", "灵活就业、个人参保、高频办事等标签组合", "#7c3aed", 12875),
        ("重点企业画像", "法人", "规上企业、纳税信用A级、专精特新、高新技术企业等标签组合", "#059669", 4308),
        ("守信经营企业画像", "法人", "守信经营、无经营异常、无失信被执行记录", "#d97706", 98421),
        ("一网通办高频事项画像", "事项", "一网通办、跨省通办、秒批秒办、免证办", "#dc2626", 168),
    ]):
        db.insert("portrait", {"name": nm, "subject": subj, "tag_ids": ",".join(str(rnd.randint(1, 30)) for _ in range(4)), "description": desc, "color": color, "user_count": cnt, "status": "enabled", "updated_at": _dt(rnd.randint(1, 20))})

    # ---------- 告警 ----------
    for name, metric, th, lvl in [("归集任务超期告警", "归集任务超期数", ">0", "紧急"), ("数据质量合格率告警", "质量合格率", "<95%", "重要"), ("归集任务积压告警", "待处理任务数", ">10", "重要"), ("接口响应超时告警", "接口平均响应时长", ">3000ms", "一般"), ("前置库存活告警", "前置库心跳", "离线>5分钟", "紧急"), ("共享任务失败告警", "任务失败数", ">0", "重要")]:
        db.insert("alert_rule", {"name": name, "metric": metric, "threshold": th, "level": lvl, "channel": "站内消息、短信", "enabled": 1, "created_at": _dt(90)})
    alert_defs = [
        ("归集任务超期告警", "紧急", "省住房和城乡建设厅", "住房公积金缴存信息归集任务已超期3天，请尽快处理。", "open"),
        ("数据质量合格率告警", "重要", "省交通运输厅", "道路运输经营许可信息质量合格率 93.2%，低于阈值 95%。", "open"),
        ("前置库存活告警", "紧急", "省应急管理厅", "部门前置库心跳异常，最近一次心跳为 2026-12-19 06:12。", "acked"),
        ("共享任务失败告警", "重要", "省教育厅", "共享任务 RW20260031 连续两次执行失败。", "open"),
        ("归集任务积压告警", "重要", "省农业农村厅", "待处理归集任务 12 个，超过阈值。", "resolved"),
        ("接口响应超时告警", "一般", "省自然资源厅", "行政区划代码查询接口平均响应时长 3280ms。", "open"),
        ("数据质量合格率告警", "重要", "省民政厅", "婚姻登记信息质量合格率 94.1%，低于阈值 95%。", "resolved"),
    ]
    for i, (rn, lvl, obj, content, st) in enumerate(alert_defs):
        db.insert("alert_event", {"rule_name": rn, "level": lvl, "object": obj, "content": content, "status": st, "created_at": _dt(i, 8 + i), "resolved_at": _dt(i - 1, 15) if st == "resolved" else None})

    # ---------- 统一消息 ----------
    for code, name, src, desc in [("todo", "待办提醒", "各业务系统", "审批、审核、督办等待办事项提醒"), ("notice", "通知公告", "工作门户", "通知、公告、工作动态发布提醒"), ("alert", "告警通知", "数据运行监控系统", "归集、质量、接口等异常告警"), ("appeal", "申诉反馈", "统计分析评估系统", "评估申诉受理与反馈提醒"), ("system", "系统消息", "系统管理", "账号、权限、系统维护消息")]:
        db.insert("msg_type", {"code": code, "name": name, "source_system": src, "description": desc, "enabled": 1})
    for code, name, typ, cfg in [("portal", "站内消息", "站内", "默认渠道，门户右上角消息中心展示"), ("sms", "短信提醒", "短信", "对接省政务办短信网关"), ("email", "政务邮件", "邮件", "对接政务邮件系统"), ("wechat", "微信提醒", "微信", "对接江苏政务微信企业号")]:
        db.insert("msg_channel", {"code": code, "name": name, "channel_type": typ, "config": cfg, "enabled": 1})
    for i, (tid, ch, tpl) in enumerate([(1, "portal,sms", "您有一条新的待办事项：${title}，请及时处理。"), (2, "portal,email", "【通知公告】${title}"), (3, "portal,sms,wechat", "【告警】${content}"), (4, "portal", "您提交的评估申诉已有处理结果：${title}"), (5, "portal", "${content}")]):
        db.insert("msg_rule", {"msg_type_id": tid, "channel_ids": ch, "template": tpl, "enabled": 1})
    msgs = [
        ("资源申请待审核", "省教育厅申请共享“中小学学籍信息”，请及时审核。", "待办提醒", "共享开放管理系统", "admin", "省大数据管理中心", "重要", "unread", "#/share/approval"),
        ("归集任务超期提醒", "省住房和城乡建设厅住房公积金缴存信息归集任务已超期，请督办。", "告警通知", "数据归集系统", "admin", "省大数据管理中心", "紧急", "unread", "#/collect/tasks"),
        ("评估申诉待受理", "省公安厅对2026年第三季度绩效评估结果提出申诉，请受理。", "待办提醒", "统计分析评估系统", "auditor", "省大数据管理中心", "普通", "unread", "#/evaluation/appeals"),
        ("数据质量告警", "道路运输经营许可信息质量合格率低于阈值。", "告警通知", "数据运行监控系统", "admin", "省大数据管理中心", "重要", "read", "#/monitor/alerts"),
        ("系统升级维护通知", "平台计划于本周六 22:00-24:00 进行版本升级，请提前做好准备。", "通知公告", "工作门户", "all", "全体用户", "普通", "read", "#/portal/notices"),
        ("新需求待分发", "省教育厅提交“义务教育入学资格核验数据需求”，请分发至责任部门。", "待办提醒", "数据供需对接系统", "admin", "省大数据管理中心", "普通", "unread", "#/demand/list"),
        ("目录审核提醒", "省民政厅提交了 2 个新增目录，等待审核发布。", "待办提醒", "数据资源目录系统", "admin", "省大数据管理中心", "普通", "read", "#/catalog/list"),
        ("账号开通成功", "您的平台账号已开通，首次登录请及时修改密码。", "系统消息", "统一用户管理系统", "all", "全体用户", "普通", "read", "#/profile"),
    ]
    for i, (title, content, mtype, sender, receiver, org, lvl, st, link) in enumerate(msgs):
        db.insert("message", {"title": title, "content": content, "msg_type": mtype, "sender": sender, "receiver": receiver, "receiver_org": org, "level": lvl, "status": st, "biz_link": link, "created_at": _dt(i, 9 + (i % 6))})

    # ---------- 日志 ----------
    for i in range(40):
        u = rnd.choice(users)
        ok_flag = "失败" if i % 11 == 10 else "成功"
        db.insert("log_login", {"username": u[0], "real_name": u[2], "ip": f"10.32.{rnd.randint(1, 20)}.{rnd.randint(2, 240)}", "result": ok_flag, "reason": "密码错误" if ok_flag == "失败" else "", "created_at": _dt(rnd.randint(0, 6), rnd.randint(8, 19), rnd.randint(0, 59))})
    modules = ["数据资源目录系统", "数据共享开放管理系统", "数据归集系统", "统一用户管理系统", "统计分析评估系统", "数据运行监控系统", "标签画像系统"]
    actions = [("新增", "目录"), ("修改", "资源申请"), ("审核", "资源申请"), ("发布", "目录"), ("导出", "统计报表"), ("登录", "系统"), ("删除", "草稿")]
    for i in range(60):
        u = rnd.choice(users)
        m = rnd.choice(modules)
        a, t = rnd.choice(actions)
        db.insert("log_operation", {"username": u[0], "real_name": u[2], "module": m, "action": a, "target": t, "detail": f"{a}{t}操作", "ip": f"10.32.{rnd.randint(1, 20)}.{rnd.randint(2, 240)}", "created_at": _dt(rnd.randint(0, 9), rnd.randint(8, 19), rnd.randint(0, 59))})
    for i in range(50):
        u = rnd.choice(users)
        m = rnd.choice(modules)
        db.insert("log_access", {"username": u[0], "real_name": u[2], "module": m, "path": f"/{m[:4]}/list", "ip": f"10.32.{rnd.randint(1, 20)}.{rnd.randint(2, 240)}", "result": "越权拦截" if i % 17 == 16 else "正常", "created_at": _dt(rnd.randint(0, 9), rnd.randint(8, 19), rnd.randint(0, 59))})
    for i in range(50):
        svc = rnd.choice(open_svcs)
        code = 200 if i % 13 != 12 else 500
        db.insert("log_service", {"caller": rnd.choice(["省政务服务平台", "省教育厅", "省民政厅", "苏服办APP", "第三方开发者"]), "service_name": svc[0], "method": svc[2], "path": svc[3], "status_code": code, "duration_ms": rnd.randint(35, 1200) if code == 200 else rnd.randint(3000, 6000), "result": "成功" if code == 200 else "超时", "created_at": _dt(rnd.randint(0, 6), rnd.randint(8, 21), rnd.randint(0, 59))})

    # ---------- 公告 / 待办 / 项目 / 知识中心 ----------
    notices = [
        ("关于做好2026年度政务数据共享开放评估工作的通知", "通知公告", "各省级部门、各设区市：为进一步提升全省政务数据共享开放水平，现就2026年度评估工作有关事项通知如下……", "省大数据管理中心", 1),
        ("《江苏省公共数据资源登记管理实施细则》政策解读", "政策法规", "为规范公共数据资源登记管理，促进公共数据资源合规高效开发利用，现将有关政策解读如下……", "省政务服务管理办公室", 1),
        ("全省政务数据归集工作11月进展情况通报", "工作动态", "11月全省共新增归集数据 1.86 亿条，归集任务按期完成率 94.6%，现将有关情况通报如下……", "省大数据管理中心", 0),
        ("数据资源目录编制规范（2026年修订版）发布", "通知公告", "新版目录编制规范进一步明确了目录分类、核心元数据、共享开放属性等要求，请各单位遵照执行。", "省大数据管理中心", 0),
        ("省大数据管理中心开展数据供需对接专题培训", "工作动态", "12月10日，中心组织省级部门开展数据供需对接系统操作培训，共 60 余家单位参加。", "省大数据管理中心", 0),
        ("关于加强政务数据安全管理的若干意见", "政策法规", "为加强政务数据全生命周期安全管理，防范数据泄露风险，提出如下意见……", "省大数据管理中心", 0),
        ("2026年11月政务服务“好差评”情况通报", "工作动态", "11月全省政务服务好评率 99.6%，现将各设区市有关情况通报如下……", "省政务服务管理办公室", 0),
        ("关于2026年元旦期间平台运维保障安排的通知", "通知公告", "元旦期间平台正常运行，值班电话 025-88880000，请各单位做好数据报送安排。", "省大数据管理中心", 0),
    ]
    for i, (title, cat, content, src, pinned) in enumerate(notices):
        db.insert("notice", {"title": title, "category": cat, "content": content, "source": src, "pinned": pinned, "status": "published", "publisher": "朱凌飞" if i % 2 == 0 else "王审核", "views": rnd.randint(120, 1800), "published_at": _dt(i + 1, 9, 30), "created_at": _dt(i + 1, 9, 0)})

    todos = [
        ("省教育厅申请共享“中小学学籍信息”待审核", "资源申请", "share", 1, "省教育厅", "admin", "高", 1),
        ("省民政厅提交的“养老服务信息”目录待审核", "目录审核", "catalog", 2, "省民政厅", "admin", "普通", 2),
        ("“义务教育入学资格核验数据需求”待分发", "需求分发", "demand", 1, "省教育厅", "admin", "高", 1),
        ("省公安厅绩效评估申诉待受理", "评估申诉", "evaluation", 1, "省公安厅", "auditor", "普通", 3),
        ("省住房和城乡建设厅归集任务超期待督办", "归集督办", "collect", 5, "省住房和城乡建设厅", "admin", "高", 0),
        ("省交通运输厅数据质量异议待处理", "数据异议", "objection", 1, "省交通运输厅", "admin", "普通", 2),
        ("省医疗保障局资源申请待部门审核", "资源申请", "share", 2, "省医疗保障局", "deptadmin", "普通", 1),
    ]
    for i, (title, ttype, mod, bid, org, assignee, pri, due) in enumerate(todos):
        db.insert("todo", {"title": title, "todo_type": ttype, "biz_module": mod, "biz_id": bid, "org_name": org, "assignee": assignee, "status": "pending", "priority": pri, "due_at": _d(-due), "created_at": _dt(i, 8, 30)})

    for i, (name, phase, unit, mgr, prog, st, ms, desc) in enumerate([
        ("江苏省大数据中心一期工程总集成项目", "终验阶段", "省大数据管理中心", "朱凌飞", 96, "进行中", "项目终验", "统筹平台体系信息资源库和总集成服务建设，完成终验各项准备工作。"),
        ("综合人口信息资源库建设项目", "运维阶段", "省公安厅", "陈静", 100, "已完成", "项目验收", "建设综合人口信息资源库，完成数据归集与治理。"),
        ("政务信息共享网站升级改造项目", "实施阶段", "省大数据管理中心", "王审核", 72, "进行中", "上线试运行", "优化共享网站首页、资源申请流程与统计分析能力。"),
        ("公共数据开放网站二期建设项目", "实施阶段", "省大数据管理中心", "李运维", 58, "进行中", "开放目录扩容", "扩展开放目录与API服务，提升开放数据更新及时率。"),
        ("数据供需对接系统优化项目", "验收阶段", "省大数据管理中心", "张经办", 88, "进行中", "初验评审", "完善需求管理、事项优化与供需分析功能。"),
    ]):
        db.insert("project", {"name": name, "phase": phase, "owner_unit": unit, "manager": mgr, "progress": prog, "status": st, "milestone": ms, "start_at": _d(300 - i * 20), "end_at": _d(-60 + i * 15), "description": desc})

    for i, (title, cat, ft, size, dl) in enumerate([
        ("江苏省大数据中心工作门户操作手册", "操作手册", "PDF", "4.2 MB", 862),
        ("数据资源目录系统用户操作指南", "操作手册", "PDF", "3.6 MB", 731),
        ("数据归集系统报送操作手册", "操作手册", "DOCX", "2.1 MB", 524),
        ("政务信息资源目录编制规范", "标准规范", "PDF", "1.8 MB", 1204),
        ("政务大数据数据元规范（第1部分：总则）", "标准规范", "PDF", "2.9 MB", 688),
        ("江苏省大数据中心UI设计规范 V2.3", "标准规范", "PDF", "6.4 MB", 412),
        ("平台常见问题解答（FAQ）", "常见问题", "PDF", "1.2 MB", 1980),
        ("统一用户管理系统接入指南", "培训材料", "PPTX", "8.7 MB", 356),
    ]):
        db.insert("kb_doc", {"title": title, "category": cat, "file_type": ft, "size": size, "downloads": dl, "created_at": _dt(30 + i * 10)})

    # ---------- 趋势指标（月度） ----------
    months = [f"2026-{m:02d}" for m in range(1, 13)]
    base_collect = 12.0
    for i, m in enumerate(months):
        db.insert("stat_metric", {"metric": "归集量(亿条)", "period": m, "value": round(base_collect + i * 1.15 + rnd.uniform(-1.2, 1.2), 1)})
        db.insert("stat_metric", {"metric": "共享调用量(万次)", "period": m, "value": round(180 + i * 32 + rnd.uniform(-18, 18), 0)})
        db.insert("stat_metric", {"metric": "开放调用量(万次)", "period": m, "value": round(62 + i * 11 + rnd.uniform(-8, 8), 0)})
        db.insert("stat_metric", {"metric": "资源申请量(件)", "period": m, "value": round(42 + i * 6 + rnd.uniform(-9, 9), 0)})

    return True


if __name__ == "__main__":
    db.init_db()
    print("seeded:", seed_if_empty())
