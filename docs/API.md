# 接口清单（API）

- 基础地址：`http://<host>:8000`
- 认证：除 `POST /api/auth/login`、`GET /api/health` 外，请求头需带 `Authorization: Bearer <token>`
- 统一响应：`{"code": 0, "msg": "ok", "data": ...}`；业务失败 `code=1`，HTTP 状态 400/401/403/404
- 分页参数：`page`、`page_size`；分页返回 `{list, total, page, page_size}`，列表接口多附带 `counts`（各状态计数）
- 写操作统一记入 `log_operation` 操作日志

## 0. 系统

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |

## 1. 认证 `/api/auth`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录（username / password），返回 token + user，写登录日志 |
| GET | `/api/auth/me` | 当前用户信息（含机构、角色名称） |
| POST | `/api/auth/change-password` | 修改密码（old_password / new_password） |
| PUT | `/api/auth/profile` | 修改个人资料 |

## 2. 门户 `/api/portal`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/portal/overview` | 门户首页聚合：cards / series / type_dist / cat_dist / dept_rank / status_dist / todos / notices / alerts / quality |
| GET | `/api/portal/todos` | 我的待办 |
| POST | `/api/portal/todos/{todo_id}/done` | 办结待办 |
| GET | `/api/portal/notices` | 通知公告列表（分类、关键字） |
| GET | `/api/portal/notices/{notice_id}` | 公告详情（浏览量 +1） |
| POST | `/api/portal/notices` | 发布公告（admin / sys_admin / center_auditor） |
| PUT | `/api/portal/notices/{notice_id}` | 编辑公告 |
| DELETE | `/api/portal/notices/{notice_id}` | 删除公告（admin / sys_admin） |
| GET | `/api/portal/projects` | 项目列表（分页） |
| POST | `/api/portal/projects` | 新建项目 |
| PUT | `/api/portal/projects/{pid}` | 编辑项目 |
| DELETE | `/api/portal/projects/{pid}` | 删除项目 |
| GET | `/api/portal/kb` | 知识库文档列表 |
| GET | `/api/portal/my-messages` | 我的消息（含 unread 未读数） |
| POST | `/api/portal/my-messages/{msg_id}/read` | 标记已读 |
| POST | `/api/portal/my-messages/read-all` | 全部已读 |
| GET | `/api/portal/share-stats` | 共享开放统计：summary / apply_by_dept / provider_rank / status_dist / hot / task_dist / obj_dist / monthly |

## 3. 数据资源目录 `/api/catalog`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/catalog/categories` | 目录分类列表（含目录数/上线数） |
| POST | `/api/catalog/categories` | 新增分类 |
| PUT | `/api/catalog/categories/{cid}` | 编辑分类 |
| DELETE | `/api/catalog/categories/{cid}` | 删除分类 |
| GET | `/api/catalog/items` | 目录列表（keyword / status / cat_type / category_id / dept / share_type），返回 list / total / counts |
| GET | `/api/catalog/items/{item_id}` | 目录详情（含挂接资源） |
| POST | `/api/catalog/items` | 新建目录（草稿，编码自动生成 `JSSJ-xx-xxxx`） |
| PUT | `/api/catalog/items/{item_id}` | 编辑目录 |
| DELETE | `/api/catalog/items/{item_id}` | 删除目录 |
| POST | `/api/catalog/items/{item_id}/submit` | 提交审核（草稿/已退回 → 待审核） |
| POST | `/api/catalog/items/{item_id}/approve` | 审核通过（待审核 → 已发布，admin / center_auditor） |
| POST | `/api/catalog/items/{item_id}/reject` | 退回（待审核 → 已退回） |
| POST | `/api/catalog/items/{item_id}/online` | 上线（已发布 → 已上线，自动挂接默认资源） |
| POST | `/api/catalog/items/{item_id}/offline` | 下线（已上线 → 已下线） |
| GET | `/api/catalog/stats` | 目录统计 |
| GET | `/api/catalog/resources` | 已上线资源列表（供共享申请/门户使用） |

## 4. 数据共享开放 `/api/share`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/share/orders` | 申请单列表（状态、关键字、scope），含 counts |
| GET | `/api/share/orders/{order_id}` | 申请单详情（含审批轨迹 logs） |
| POST | `/api/share/orders` | 提交资源申请（`SQ2026xxxxx`，不能申请本部门资源） |
| POST | `/api/share/orders/{order_id}/approve` | 审批通过：`pending_center → pending_provider → approved`（通过后自动创建共享任务） |
| POST | `/api/share/orders/{order_id}/reject` | 退回（body: comment） |
| POST | `/api/share/orders/{order_id}/withdraw` | 撤销（仅审批中） |
| GET | `/api/share/tasks` | 共享任务列表 |
| POST | `/api/share/tasks/{task_id}/toggle` | 暂停 / 恢复任务 |
| GET | `/api/share/objections` | 数据异议列表 |
| POST | `/api/share/objections` | 提交异议 |
| POST | `/api/share/objections/{obj_id}/action?action=accept\|reply\|close&reply=...` | 受理 / 反馈 / 办结 |
| GET | `/api/share/open/services` | 开放服务列表（含分类） |
| GET | `/api/share/open/overview` | 开放网站概览：summary / top / cats / monthly |
| POST | `/api/share/open/services/{sid}/apply` | 申请开放服务（`KFSQ2026xxxxx`） |

## 5. 数据归集 `/api/collect`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/collect/tasks` | 归集任务列表（含 counts） |
| GET | `/api/collect/tasks/{task_id}` | 任务详情（jobs + issues） |
| POST | `/api/collect/tasks` | 新建任务 |
| PUT | `/api/collect/tasks/{task_id}` | 编辑任务 |
| DELETE | `/api/collect/tasks/{task_id}` | 删除任务（仅 pending / paused） |
| POST | `/api/collect/tasks/{task_id}/action?action=start\|pause\|complete\|urge` | 启动 / 暂停 / 完成 / 督办 |
| GET | `/api/collect/jobs` | 归集作业列表 |
| POST | `/api/collect/jobs/{job_id}/toggle` | 作业暂停 / 恢复 |
| GET/POST/PUT/DELETE | `/api/collect/rules[/{rid}]` | 质量校验规则 CRUD |
| GET | `/api/collect/issues` | 质量问题列表（含 issue_rate） |
| POST | `/api/collect/issues/{issue_id}/action?action=notify\|fix\|ignore` | 通知整改 / 标记修复 / 忽略 |
| GET | `/api/collect/stats` | 归集统计：summary / by_status / by_type / by_dept / quality / monthly |

## 6. 数据供需对接 `/api/demand`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/demand/list` | 需求列表（含 counts） |
| POST | `/api/demand/list` | 提交需求 |
| PUT | `/api/demand/list/{did}` | 编辑需求 |
| POST | `/api/demand/list/{did}/action?action=distribute&supply_dept=...\|claim\|supply\|close` | 分发 / 认领 / 供给 / 办结 |
| GET | `/api/demand/stats` | 需求统计：summary / by_status / by_cat / by_org / by_supply / monthly |

## 7. 数据运行监控 `/api/monitor`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/monitor/overview` | 监控概览：cards / series / collect_status / share_status / task_types / dept_quality / dept_rows / service_top / alerts / issues |
| GET | `/api/monitor/alerts` | 告警事件列表（含 counts） |
| POST | `/api/monitor/alerts/{alert_id}/action?action=ack\|resolve` | 确认 / 处置 |
| GET/POST/PUT/DELETE | `/api/monitor/alert-rules[/{rid}]` | 告警规则 CRUD |

## 8. 统计分析评估 `/api/evaluation`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST/PUT/DELETE | `/api/evaluation/indicators[/{iid}]` | 评估指标 CRUD |
| POST | `/api/evaluation/indicators/{iid}/toggle` | 启用 / 停用指标 |
| GET/POST/PUT/DELETE | `/api/evaluation/models[/{mid}]` | 评估模型 CRUD（含指标列表、权重合计） |
| GET/POST/PUT | `/api/evaluation/tasks[/{tid}]` | 评估任务列表 / 新建 / 编辑 |
| POST | `/api/evaluation/tasks/{tid}/run` | 执行评估（生成各对象结果与指标得分明细） |
| POST | `/api/evaluation/tasks/{tid}/toggle` | 启用 / 停用任务 |
| GET | `/api/evaluation/results` | 评估结果（task_id / keyword 筛选，detail 已解析） |
| GET | `/api/evaluation/appeals` | 申诉列表 |
| POST | `/api/evaluation/appeals` | 发起申诉 |
| POST | `/api/evaluation/appeals/{aid}/action?action=accept\|reply\|reject\|close&reply=...` | 受理 / 反馈 / 不予受理 / 办结 |
| GET | `/api/evaluation/overview` | 评估概览：summary / tasks / results / radar / indicators / by_cat / appeals |

## 9. 标签画像 `/api/tag`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST/PUT/DELETE | `/api/tag/categories[/{cid}]` | 标签分类 CRUD |
| GET | `/api/tag/tags` | 标签分页列表（subject / category_id / keyword） |
| POST/PUT/DELETE | `/api/tag/tags[/{tid}]` | 标签 CRUD |
| GET/POST/PUT/DELETE | `/api/tag/portraits[/{pid}]` | 画像 CRUD |
| GET | `/api/tag/overview` | 标签概览：summary / by_subject / by_type / top / cats |

## 10. 统一支撑 `/api/system`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST/PUT/DELETE | `/api/system/orgs[/{oid}]` | 机构 CRUD |
| GET | `/api/system/users` | 用户列表（keyword / org_id / role_code / status） |
| POST/PUT | `/api/system/users[/{uid}]` | 新建 / 编辑用户 |
| POST | `/api/system/users/{uid}/reset-password` | 重置密码 |
| POST | `/api/system/users/{uid}/toggle` | 启用 / 停用（禁止停用 admin） |
| GET | `/api/system/roles` | 角色列表（含用户数） |
| GET/POST/PUT/DELETE | `/api/system/apps[/{aid}]` | 应用 CRUD |
| POST | `/api/system/apps/{aid}/toggle` | 应用启用 / 停用 |
| GET | `/api/system/audit` | 系统审计 |
| GET/POST/PUT/DELETE | `/api/system/msg-types[/{mid}]` | 消息类型 CRUD |
| GET/POST/PUT/DELETE | `/api/system/msg-channels[/{cid}]` | 消息渠道 CRUD |
| GET/POST/PUT/DELETE | `/api/system/msg-rules[/{rid}]` | 消息规则 CRUD |
| GET | `/api/system/messages` | 消息列表（msg_type / status 筛选） |
| POST | `/api/system/messages` | 发送消息 |
| DELETE | `/api/system/messages/{mid}` | 删除消息 |
| GET | `/api/system/logs/{kind}` | 日志查询，kind ∈ login / operation / access / service，参数 keyword / result / module / page / page_size |
| GET | `/api/system/logs-overview` | 日志分析：summary / by_module / by_service / by_day |
| GET | `/api/system/overview` | 系统概览 |

## 11. 统一全文检索 `/api/search`

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/search?q=&scope=&page=&page_size=` | 分组检索，scope ∈ catalog / resource / open / notice / kb / tag / demand（空为全部） |
| GET | `/api/search/hot` | 热门搜索词 |
