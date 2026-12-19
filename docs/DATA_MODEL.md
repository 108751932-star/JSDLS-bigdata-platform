# 数据模型（SQLite）

- 数据库文件：`backend/data/jsdls.db`（WAL 模式，首次启动自动创建）
- 建表 DDL 与访问函数全部位于 `backend/app/db.py`（唯一数据访问层，便于替换为 PostgreSQL / 达梦）
- 访问函数：`rows / one / scalar / run / update / insert / paginate`

## 表清单（41 张）

### 统一用户与系统

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `sys_org` | 机构（大数据中心 / 省级部门 / 设区市） | name, org_type, code, sort |
| `sys_user` | 用户 | username, password_hash, real_name, org_id, role_code, post, phone, email, status |
| `sys_role` | 角色 | code, name, perms, description |
| `sys_app` | 业务应用（14 个） | name, code, category, owner_dept, url, status |
| `sys_audit` | 系统审计 | user, action, target, detail, created_at |

### 数据资源目录

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `catalog_category` | 目录分类 | name, cat_type（基础目录/主题目录/部门目录）, dept_name, description |
| `catalog_item` | 目录条目 | code, name, category_id, cat_type, dept_name, share_type, open_type, update_cycle, item_count, owner, status, published_at, online_at |
| `resource_item` | 挂接资源 | catalog_id, name, res_type（库表/文件/接口）, provider_dept, format, rows, updated_at, status |

目录状态：`draft → pending → published → online / offline`，可 `rejected`。

### 数据共享开放

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `apply_order` | 资源申请单 | order_no, resource_id, resource_name, apply_org, apply_user, provider_dept, purpose, scope, freq, status, current_node, expire_at, remark |
| `apply_log` | 审批轨迹 | order_id, node, action, operator, comment, created_at |
| `share_task` | 共享任务（审批通过自动创建） | task_no（唯一）, order_id, resource_name, apply_org, provider_dept, share_type, freq, status, start_at, expire_at |
| `objection` | 数据异议 | no, resource_name, apply_org, obj_type, description, status, provider_dept, handler, reply |
| `open_service` | 开放服务 | name, category, provider_dept, method, path, format, calls, applies, status, description |

申请单状态：`pending_center → pending_provider → approved`，可 `rejected` / `withdrawn`。

### 数据归集

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `collect_task` | 归集任务 | name, dept_name, res_type, source, target_table, cycle, deadline, owner, rows, status, progress |
| `collect_job` | 归集作业 | task_id, job_no, name, status, rows, last_run_at, cost_ms |
| `quality_rule` | 质量校验规则 | name, res_type, rule_type, expression, threshold, enabled |
| `quality_issue` | 质量问题 | task_id, dept_name, resource_name, rule_name, issue_type, total_rows, issue_rows, status |

任务状态：`pending / running / paused / done`（另有督办次数等字段）。

### 数据供需对接

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `demand` | 数据需求 | name, category, org_name, applicant, description, items, urgency, deadline, supply_dept, status |

需求状态：`pending → distributed → claimed → supplied → closed`。

### 统计分析评估

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `indicator` | 评估指标 | name, category, weight, formula, unit, description, status |
| `eval_model` | 评估模型 | name, description, indicator_ids, status |
| `eval_task` | 评估任务 | name, model_id, period, cycle, objects, start_at, end_at, status |
| `eval_result` | 评估结果 | task_id, object_name, object_type, score, grade, rank, detail(JSON 指标得分) |
| `appeal` | 评估申诉 | result_id, object_name, reason, status, reply, handler |

### 标签画像

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `tag_category` | 标签分类 | name, subject（人口/法人/事项）, description |
| `tag` | 标签 | name, category_id, subject, tag_type（静态/动态）, share_type, rule, refresh_cycle, owner_dept, usage_count |
| `portrait` | 画像 | name, subject, tag_ids, description, color, user_count |

### 运行监控与消息日志

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `alert_rule` | 告警规则 | name, metric, operator, threshold, level, enabled |
| `alert_event` | 告警事件 | rule_id, title, content, level, source, status, created_at, handled_at |
| `msg_type` | 消息类型 | code, name, source_system, description, enabled |
| `msg_channel` | 消息渠道 | code, name, channel_type, config, enabled |
| `msg_rule` | 消息规则 | msg_type_id, channel_ids, template, enabled |
| `message` | 消息 | title, content, msg_type, sender, receiver, org_name, level, status, biz_link |
| `log_login` | 登录日志 | username, real_name, org_name, ip, result, created_at |
| `log_operation` | 操作日志 | username, real_name, module, action, target, detail, ip, created_at |
| `log_access` | 访问日志 | username, method, path, status, cost_ms, ip, created_at |
| `log_service` | 服务调用日志 | service_name, method, path, status, cost_ms, caller, created_at |

### 门户与公共

| 表 | 说明 | 关键字段 |
| --- | --- | --- |
| `notice` | 通知公告 | title, category, content, author, org_name, top, views, status, published_at |
| `todo` | 待办 | title, todo_type, biz_module, biz_id, org_name, assignee, status, priority, due_at |
| `project` | 项目管理 | name, dept_name, stage, manager, budget, progress, status, start_at, end_at |
| `kb_doc` | 知识库 | title, category, summary, content, author, downloads |
| `stat_metric` | 统计指标月度数据 | metric, period, value |
