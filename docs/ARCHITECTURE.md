# 系统架构说明

## 1. 总体定位

依据江苏省大数据中心一期工程建设方案，平台围绕“**一门户两网站 + 14 个业务子系统**”构建，总体架构为“**五个中心、四个体系**”，支撑数据“**汇、存、管、评、用**”全流程闭环。

```
┌────────────────────────────────────────────────────────────────────────────┐
│  展示层（一门户两网站）                                                     │
│  大数据中心工作门户 │ 政务信息共享网站 │ 公共数据开放网站                  │
│  Vue 3 + ECharts 5（本地 vendor，hash 路由，无构建）                        │
├────────────────────────────────────────────────────────────────────────────┤
│  网关/接口层  FastAPI（/api/**）+ StaticFiles（frontend/）  单端口 8000     │
│  统一认证（JWT Bearer）│ 统一响应 {code,msg,data} │ 统一异常 │ 统一操作日志 │
├────────────────────────────────────────────────────────────────────────────┤
│  业务应用层（11 个路由模块 ≈ 45 个页面组件）                                │
│  数据资源目录 │ 数据共享开放 │ 数据归集 │ 数据供需对接 │ 数据运行监控       │
│  统计分析评估 │ 标签画像     │ 统一用户 │ 统一消息   │ 统一日志 │ 统一检索   │
├────────────────────────────────────────────────────────────────────────────┤
│  数据层  SQLite（WAL，41 张表）  backend/app/db.py 为唯一数据访问层          │
└────────────────────────────────────────────────────────────────────────────┘
```

## 2. 五个中心 / 四个体系 与系统模块对应

| 架构组成 | 对应模块 |
| --- | --- |
| 数据资源中心 | 数据资源目录管理（目录分类、目录条目、挂接资源） |
| 数据共享中心 | 数据共享开放管理（资源申请、两段审批、共享任务、数据异议、开放服务） |
| 数据归集中心 | 数据归集管理（归集任务、作业、质量规则、质量问题） |
| 数据服务中心 | 数据供需对接、公共数据开放网站、数据服务管理 |
| 数据治理/评估中心 | 统计分析评估（指标、模型、任务、结果、申诉）、标签画像 |
| 标准规范体系 | 目录分类与编码规范（`JSSJ-分类-序号`）、质量校验规则 |
| 安全保障体系 | 统一用户与角色权限、JWT 认证、操作/登录/访问/服务日志 |
| 运维监控体系 | 数据运行监控、告警规则与告警事件、日志分析 |
| 运营管理体系 | 工作门户（待办、公告、项目、知识库）、统一消息 |

## 3. 后端分层

```
backend/app/
├── main.py       应用入口：lifespan(init_db + seed_if_empty)、CORS、异常处理、路由注册、静态资源挂载
├── config.py     配置：路径、SECRET_KEY、令牌时长
├── db.py         数据访问层：连接(WAL)、DDL、rows/one/scalar/run/update/insert/paginate
├── security.py   PBKDF2-SHA256 密码摘要、HS256 JWT 签发与校验
├── deps.py       current_user、require_roles、ok/fail、write_log
├── seed.py       演示数据（空库一次性写入，随机种子固定）
└── routers/      auth / portal / catalog / share / collect / demand / monitor / evaluation / tag / system / search
```

- **认证**：登录校验 PBKDF2 摘要 → 签发 JWT（默认 720 分钟）→ 各接口 `Depends(current_user)` 解析并附带 `org_name / role_name`。
- **权限**：`require_roles(*roles)` 与接口内 `role_code` 判断（目录审核、公告发布/删除、部门审批节点等）。
- **日志**：`write_log()` 写入 `log_operation`；登录写 `log_login`；种子数据含访问/服务日志用于日志分析页。
- **异常**：`HTTPException` 与通用异常统一转为 `{code, msg, data: null}`。

## 4. 前端结构

```
frontend/
├── index.html        单页入口，依次加载 vendor → core → components → pages → app
├── css/app.css       设计系统：布局、侧边栏、卡片、表格、表单、弹窗、时间线、响应式
├── vendor/           vue.global.prod.js (3.5.13)、echarts.min.js (5.5.1)
└── js/
    ├── core.js       JS.store / JS.api / JS.toast / JS.navigate / JS.MENU / JS.STATUS / 图表 option 工厂
    ├── components.js Chart / Modal / Pager / StatusTag / StatCard / makeCrud（配置化 CRUD 工厂）
    ├── app.js        根应用：登录守卫、侧边栏菜单、顶栏检索、消息铃铛、用户菜单、路由分发
    └── pages/*.js    Pages['组件名'] 注册，覆盖全部业务页面
```

- **路由**：hash 路由（`#/xxx`），`JS.parseHash()` 解析 `{path, query}`；`app.js` 中 `ROUTES` 映射到页面组件，未匹配回退首页。
- **状态**：`JS.store` 为响应式对象（token / user / unread / collapsed / route / toasts / tick）。
- **交互**：`JS.api()` 自动附加 Bearer Token、统一处理 `code!=0` 与 401 登出；`JS.toast()` 轻提示；弹窗、分页、状态标签等公共组件复用。
- **图表**：`JS.lineOption / barOption / pieOption / radarOption` 统一配色与主题，`Chart` 组件基于 `ResizeObserver` 自适应。

## 5. 核心业务闭环

1. **目录发布链路**：新建目录（草稿，编码自动生成）→ 提交审核 → 中心审核员审核通过（已发布）→ 上线（自动挂接默认库表资源，资源可被申请）→ 下线。
2. **资源共享链路**：部门用户在线申请 → 大数据中心审核（pending_center）→ 资源提供部门审核（pending_provider）→ 通过后自动创建共享任务 `RW2026xxxx`（编号去重），同步写待办与统一消息 → 任务可暂停/恢复；全程记录 `apply_log`。
3. **数据归集链路**：创建归集任务 → 启动/暂停/完成/督办 → 作业执行 → 质量校验产生质量问题 → 通知整改/修复/忽略。
4. **供需对接链路**：提交需求 → 分发至责任部门 → 认领 → 供给 → 办结。
5. **评估闭环**：指标 → 模型（指标权重合计校验）→ 任务执行生成各对象得分与明细 → 结果查询 → 申诉 → 受理/反馈/不予受理/办结。
6. **数据开放链路**：开放服务目录 → 在线申请（`KFSQ2026xxxxx`）→ 进入统一审批流程。

## 6. 扩展与替换建议

- 数据库：`db.py` 集中封装访问函数与 DDL，替换为 PostgreSQL / 达梦时仅需改连接与 SQL 方言；
- 部署：`deploy/Dockerfile` 与 `docker-compose.yml` 可直接构建容器；生产环境通过 `JSDLS_SECRET` 注入密钥；
- 前端：无构建链路便于现场快速改页面；如需工程化可平滑迁移至 Vite + Vue SFC（接口与 store 设计可复用）。
