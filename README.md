# JSDLS 江苏省大数据中心一体化管理平台

> 依据《江苏省大数据中心一期工程》建设方案、需求规格说明书、概要设计说明书、详细设计说明书实现的**可运行原型系统**。
> 覆盖“一门户两网站”（大数据中心工作门户、政务信息共享网站、公共数据开放网站）与 14 个业务子系统，贯通数据“汇、存、管、评、用”全流程。

- 仓库：`JSDLS-bigdata-platform`（JSDLS = 江苏大数据中心一体化平台）
- 版本：v1.0.0
- 技术栈：后端 Python FastAPI + SQLite（标准库，WAL），前端 Vue 3（全局构建）+ ECharts 5（本地 vendor，无需外网），单端口 `8000` 同时提供 API 与页面。

---

## 一、快速启动

### 方式 1：本机直接运行（Windows）

```bat
:: 首次运行安装依赖（安装到独立目录，不污染全局环境；也可直接 pip install -r requirements.txt）
pip install --target "E:\WorkBuddy\tools\jsdls-deps" fastapi uvicorn pyjwt python-multipart

:: 启动（默认 8000 端口，可传端口号，如 python run.py 8080）
python run.py
```

浏览器访问：<http://127.0.0.1:8000>

> `run.py` 会自动把 `backend/` 与 `E:\WorkBuddy\tools\jsdls-deps`（可用环境变量 `JSDLS_DEPS` 覆盖）加入 `sys.path`；
> 如果依赖已装在当前 Python 环境，直接 `pip install -r requirements.txt && python run.py` 即可。

### 方式 2：Docker

```bash
docker build -f deploy/Dockerfile -t jsdls-bigdata-platform:1.0.0 .
docker run -d --name jsdls -p 8000:8000 -v jsdls_data:/app/backend/data jsdls-bigdata-platform:1.0.0
```

首次启动会自动建库（`backend/data/jsdls.db`）并写入演示数据，无需手工初始化。

### 环境变量

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `JSDLS_HOST` | 监听地址 | `127.0.0.1`（Docker 内为 `0.0.0.0`） |
| `JSDLS_PORT` | 监听端口 | `8000` |
| `JSDLS_DATA_DIR` | 数据目录（存放 `jsdls.db`） | `backend/data` |
| `JSDLS_SECRET` | JWT 签名密钥（生产必须修改） | 内置开发密钥 |
| `JSDLS_TOKEN_MINUTES` | 令牌有效期（分钟） | `720` |
| `JSDLS_DEPS` | 额外依赖目录 | `E:\WorkBuddy\tools\jsdls-deps` |

---

## 二、演示账号

| 账号 | 密码 | 角色 | 所属单位 | 主要能力 |
| --- | --- | --- | --- | --- |
| `admin` | `admin123` | 平台管理员 | 省大数据管理中心 | 全部功能、目录审核、中心审批、评估/标签/系统管理 |
| `auditor` | `audit123` | 中心审核员 | 省大数据管理中心 | 目录审核、资源申请中心审核、需求分发 |
| `sysadmin` | `sys123` | 系统管理员 | 省大数据管理中心 | 用户/机构/角色/应用/消息/日志等系统管理 |
| `deptadmin` | `dept123` | 部门管理员 | 省民政厅 | 本部门目录维护、资源提供部门审批 |
| `dept` | `dept123` | 部门业务员 | 省公安厅 | 申请资源、归集任务、需求提交、评估申诉 |
| `dept_mz` | `dept123` | 部门业务员 | 省民政厅 | 同上（民政厅） |
| `dept_rs` | `dept123` | 部门业务员 | 省人力资源和社会保障厅 | 同上（人社厅） |

角色：`admin / center_auditor / dept_admin / dept_operator / sys_admin`；密码使用 PBKDF2-SHA256 摘要存储，登录颁发 HS256 JWT（Bearer）。

---

## 三、功能范围

### 1. 门户与网站（一门户两网站）

| 模块 | 页面路由 | 说明 |
| --- | --- | --- |
| 工作门户首页 | `#/home` | 核心指标卡、月度趋势、目录类型/部门分布、质量概览、我的待办、通知公告、告警、目录状态分布 |
| 共享资源目录 | `#/portal/resources` | 已上线资源检索（关键字/资源类型/目录类型），在线提交共享申请 |
| 公共数据开放网站 | `#/open/portal` | 开放服务概览、月度调用趋势、分类分布、开放服务列表与开放申请 |
| 共享开放统计 | `#/share/stats` | 申请/审批/任务/异议统计，申请单位、热门资源、提供部门 TOP10 |
| 通知公告 | `#/portal/notices` | 分类筛选、详情（浏览量累加）、发布/编辑/删除（按角色控制） |
| 项目管理 | `#/portal/projects` | 信息化项目台账 CRUD |
| 知识库 | `#/portal/kb` | 操作手册、标准规范、常见问题、培训材料 |
| 统一全文检索 | `#/search` | 热词 + 跨目录/资源/开放服务/公告/知识库/标签/需求的分组检索 |
| 个人中心 | `#/profile` | 资料维护、修改密码 |

### 2. 数据资源目录管理系统（`#/catalog/list`、`#/catalog/categories`）

- 目录分类管理（基础目录/主题目录/部门目录）与目录条目 CRUD；
- 编码自动生成 `JSSJ-{分类ID:02d}-{序号:04d}`；
- 状态流转：草稿 → 待审核 → 已发布 → 已上线 / 已下线，支持退回；上线时自动挂接默认库表资源；
- 目录详情：流程步骤条、元数据描述、挂接资源列表。

### 3. 数据共享开放管理系统（`#/share/approval`、`#/share/tasks`、`#/share/objections`）

- 资源申请单：`SQ2026xxxxx`，两段审批（大数据中心审核 → 资源提供部门审核），支持退回、撤销，全程 `apply_log` 审批轨迹；
- 审批通过自动创建共享任务 `RW2026xxxx`（编号去重），写入待办与统一消息；
- 共享任务暂停/恢复；
- 数据异议：提交、受理、反馈、办结；
- 开放服务：服务目录、申请单 `KFSQ2026xxxxx`。

### 4. 数据归集管理系统（`#/collect/tasks`、`jobs`、`rules`、`quality`、`stats`）

- 归集任务：新建/编辑/删除（仅待启动、已暂停）、启动/暂停/完成/督办；
- 归集作业：暂停/恢复；
- 质量校验规则 CRUD；质量问题：通知整改/标记修复/忽略，展示问题率；
- 归集统计：任务状态、归集类型、部门数据量 TOP10、部门质量合格率。

### 5. 数据供需对接系统（`#/demand/list`、`#/demand/stats`）

- 需求提交、编辑、分发（指定责任部门）、认领、供给、办结；
- 统计：状态分布、分类分布、提出单位/责任部门 TOP10、月度趋势。

### 6. 数据运行监控系统（`#/monitor/overview`、`alerts`、`rules`）

- 监控大屏式概览：目录上线、累计归集、共享任务、接口调用成功率、待处理告警、月度趋势、归集/共享状态、部门质量、开放服务 TOP8、最新告警与质量问题；
- 30 秒自动刷新；
- 告警事件确认/处置；告警规则 CRUD。

### 7. 统计分析评估系统（`#/evaluation/overview`、`indicators`、`models`、`tasks`、`results`、`appeals`）

- 评估指标 CRUD 与启用/停用；
- 评估模型：勾选指标、权重合计校验；
- 评估任务：执行后生成各对象评估结果与指标得分明细；
- 结果查询、发起申诉；申诉受理/反馈/不予受理/办结；
- 评估概览：雷达图、对象得分排名、维度权重、明细。

### 8. 标签画像系统（`#/tag/overview`、`list`、`categories`、`portraits`）

- 标签分类、标签（人口/法人/事项主体，静态/动态，公共/私有）CRUD 与筛选；
- 画像：标签组合、渐变封面卡片展示；
- 概览：主体/类型分布、热门标签 TOP。

### 9. 统一支撑（统一用户 / 统一消息 / 统一日志）

| 模块 | 路由 | 说明 |
| --- | --- | --- |
| 用户管理 | `#/system/users` | 新增/编辑、重置密码、启用停用（admin 不可停用） |
| 机构管理 | `#/system/orgs` | 大数据中心、省级部门、设区市 |
| 角色管理 | `#/system/roles` | 5 类角色与权限说明 |
| 应用管理 | `#/system/apps` | 14 个业务应用启停 |
| 消息中心 | `#/message/list` | 消息列表、发送、详情、删除、全部已读；顶栏消息铃铛未读提醒 |
| 消息配置 | `#/message/config` | 消息类型 / 渠道 / 规则 |
| 日志查询 | `#/log/list` | 登录/操作/访问/服务四类日志，按关键字、结果、模块筛选 |
| 日志分析 | `#/log/overview` | 业务模块操作分布、每日登录趋势、服务调用 TOP8 |

---

## 四、目录结构

```
JSDLS-bigdata-platform/
├── README.md
├── requirements.txt
├── run.py                      # 一键启动（uvicorn，默认 8000）
├── start.bat                   # Windows 双击启动
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI 入口：lifespan、CORS、异常处理、路由注册、静态资源挂载
│   │   ├── config.py           # 路径/密钥/令牌配置
│   │   ├── db.py               # SQLite 访问层 + 全部建表 DDL（约 40 张表）
│   │   ├── security.py         # PBKDF2 密码摘要 + JWT
│   │   ├── deps.py             # 当前用户、角色校验、统一响应 ok/fail、操作日志
│   │   ├── seed.py             # 演示数据（空库自动写入，随机种子固定）
│   │   └── routers/            # 11 个业务路由
│   │       ├── auth.py         # 登录 / 当前用户 / 改密 / 资料
│   │       ├── portal.py       # 门户概览 / 待办 / 公告 / 项目 / 知识库 / 我的消息 / 共享统计
│   │       ├── catalog.py      # 目录分类 / 目录条目 / 状态流转 / 资源
│   │       ├── share.py        # 申请单 / 审批 / 共享任务 / 异议 / 开放服务
│   │       ├── collect.py      # 归集任务 / 作业 / 规则 / 质量问题 / 统计
│   │       ├── demand.py       # 供需对接
│   │       ├── monitor.py      # 运行监控 / 告警 / 规则
│   │       ├── evaluation.py   # 指标 / 模型 / 任务 / 结果 / 申诉
│   │       ├── tag.py          # 标签分类 / 标签 / 画像
│   │       ├── system.py       # 机构 / 用户 / 角色 / 应用 / 审计 / 消息 / 日志
│   │       └── search.py       # 统一全文检索 / 热词
│   └── data/                   # 运行时生成 jsdls.db（已 gitignore）
├── frontend/
│   ├── index.html
│   ├── css/app.css             # 设计系统与全部页面样式
│   ├── vendor/                 # vue.global.prod.js、echarts.min.js（本地化）
│   └── js/
│       ├── core.js             # JS 全局：store/api/toast/路由/菜单/状态映射/图表配置
│       ├── components.js       # Chart / Modal / Pager / StatusTag / StatCard / makeCrud
│       ├── app.js              # 根应用：登录守卫、布局、侧边栏、消息提醒、路由分发
│       └── pages/              # 13 个页面文件（约 45 个页面组件）
├── deploy/                     # Dockerfile、docker-compose、nginx 示例
└── docs/                       # 架构说明、接口清单、数据模型、演示指引
```

---

## 五、接口约定

- 基础路径：`/api`，除 `/api/auth/login`、`/api/health` 外均需 `Authorization: Bearer <token>`；
- 统一响应：`{"code": 0, "msg": "ok", "data": ...}`，业务失败 `code=1` 并带 HTTP 4xx；
- 分页返回：`{"list": [...], "total": n, "page": p, "page_size": s}`（部分接口附带 `counts` 各状态计数）；
- 健康检查：`GET /api/health`；
- 完整接口列表见 [docs/API.md](docs/API.md)，数据表见 [docs/DATA_MODEL.md](docs/DATA_MODEL.md)。

---

## 六、说明

- 本系统为基于验收资料实现的**可运行原型**，数据为演示种子数据（`seed.py`，随机种子 `20261219` 固定）；
- 所有写操作（登录、审核、状态流转、增删改等）均写入 `log_operation` 操作日志；
- 前端无构建步骤，修改 `frontend/` 下文件后刷新浏览器即可；
- 生产部署请修改 `JSDLS_SECRET`，并按需替换为 PostgreSQL/达梦等数据库（`db.py` 为唯一数据访问层，便于替换）。
