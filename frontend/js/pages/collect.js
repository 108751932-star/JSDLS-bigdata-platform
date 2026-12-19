/* ===== 数据归集系统：归集任务、归集作业、校验规则、质量问题、归集统计 ===== */
(function () {
  const { Modal, Pager, Chart, StatCard } = Components;
  const { fmtDate, fmtTime, fmtNum, fmtInt, st } = JS;

  // ---------------- 归集任务 ----------------
  window.Pages['CollectTasks'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, counts: {}, page: 1, size: 10, keyword: '', status: '', dept: '', loading: false,
        orgs: [], detail: null, modal: false, editing: null, saving: false,
        form: this.blank(),
        tabs: [['', '全部'], ['pending', '待执行'], ['processing', '执行中'], ['completed', '已完成'], ['overdue', '已超期'], ['paused', '已暂停']],
        resTypes: ['库表', '接口', '文件', '数据流'],
        sources: ['部门前置库', '政务云资源池', '数据共享交换平台', '接口直连'],
        cycles: ['实时', '每日', '每周', '每月'],
      };
    },
    computed: {
      totalCount() { return Object.values(this.counts).reduce((a, b) => a + b, 0); },
    },
    mounted() { this.loadMeta(); this.load(); },
    methods: {
      fmtDate, fmtTime, fmtNum, fmtInt, st,
      blank() { return { name: '', dept_name: '', res_type: '库表', source: '部门前置库', target_table: '', cycle: '每日', deadline: '', owner: '', rows: 0 }; },
      async loadMeta() { try { this.orgs = ((await JS.api.get('/api/system/orgs')) || []).filter(o => o.org_type !== '大数据中心'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/collect/tasks', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status, dept: this.dept });
          this.rows = d.list; this.total = d.total; this.counts = d.counts || {};
        } finally { this.loading = false; }
      },
      setTab(s) { this.status = s; this.load(1); },
      reset() { this.keyword = ''; this.status = ''; this.dept = ''; this.load(1); },
      async openDetail(t) { try { this.detail = await JS.api.get('/api/collect/tasks/' + t.id); } catch (e) {} },
      openCreate() { this.form = this.blank(); this.form.owner = this.$root.user?.real_name || ''; this.editing = null; this.modal = true; },
      openEdit(t) {
        this.form = { name: t.name, dept_name: t.dept_name, res_type: t.res_type, source: t.source, target_table: t.target_table || '', cycle: t.cycle, deadline: t.deadline || '', owner: t.owner || '', rows: t.rows || 0 };
        this.editing = t; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写任务名称', 'error'); return; }
        if (!this.form.dept_name) { JS.toast('请选择数源部门', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, rows: Number(this.form.rows || 0) };
          if (this.editing) await JS.api.put('/api/collect/tasks/' + this.editing.id, body);
          else await JS.api.post('/api/collect/tasks', body);
          JS.toast(this.editing ? '已保存' : '归集任务已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async act(t, action, label) {
        if (!window.confirm('确定对归集任务“' + t.name + '”执行【' + label + '】操作吗？')) return;
        try { await JS.api.post('/api/collect/tasks/' + t.id + '/action?action=' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
      async remove(t) {
        if (!window.confirm('确定删除归集任务“' + t.name + '”吗？')) return;
        try { await JS.api.del('/api/collect/tasks/' + t.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">归集与治理 / <b>归集任务</b></div>
            <h2>归集任务</h2>
            <p>面向省级部门和设区市发起数据归集任务，跟踪归集进度、数据量与质量合格率，支持督办提醒</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 发起归集任务</button></div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="setTab(t[0])">
              {{t[1]}}<span class="cnt">{{t[0] === '' ? totalCount : (counts[t[0]] || 0)}}</span>
            </div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索任务编号 / 名称 / 部门" @keyup.enter="load(1)" />
            <select class="select" v-model="dept" @change="load(1)">
              <option value="">数源部门（全部）</option>
              <option v-for="o in orgs" :key="o.id" :value="o.name">{{o.name}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 个任务</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:110px">任务编号</th><th>任务名称</th><th style="width:140px">数源部门</th><th style="width:70px">类型</th>
                <th style="width:120px">目标表</th><th style="width:70px">周期</th><th style="width:120px">进度</th><th style="width:90px">数据量</th>
                <th style="width:80px">合格率</th><th style="width:90px">状态</th><th style="width:210px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="t in rows" :key="t.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{t.no}}</td>
                  <td><a href="javascript:;" class="bold" @click="openDetail(t)">{{t.name}}</a></td>
                  <td>{{t.dept_name}}</td>
                  <td><span class="tag tag-blue">{{t.res_type}}</span></td>
                  <td class="muted" style="font-family:Consolas,monospace;font-size:12px">{{t.target_table}}</td>
                  <td class="muted">{{t.cycle}}</td>
                  <td><div class="flex"><div class="progress grow" :class="{green: t.progress >= 100}"><i :style="{width: t.progress + '%'}"></i></div><span class="small muted">{{t.progress}}%</span></div></td>
                  <td class="muted">{{fmtNum(t.rows)}}</td>
                  <td><span :class="t.quality_rate >= 95 ? 'up' : 'down'">{{t.quality_rate}}%</span></td>
                  <td><span class="tag" :class="'tag-' + st('task', t.status)[1]">{{st('task', t.status)[0]}}</span></td>
                  <td class="ops">
                    <button class="link-btn" @click="openDetail(t)">详情</button>
                    <button v-if="['pending','paused','overdue'].includes(t.status)" class="link-btn ok" @click="act(t, 'start', '启动')">启动</button>
                    <button v-if="t.status === 'processing'" class="link-btn warn" @click="act(t, 'pause', '暂停')">暂停</button>
                    <button v-if="t.status === 'processing'" class="link-btn ok" @click="act(t, 'complete', '完成')">完成</button>
                    <button v-if="['pending','processing','overdue','paused'].includes(t.status)" class="link-btn" @click="act(t, 'urge', '督办')">督办</button>
                    <button v-if="['pending','paused'].includes(t.status)" class="link-btn" @click="openEdit(t)">编辑</button>
                    <button v-if="['pending','paused'].includes(t.status)" class="link-btn danger" @click="remove(t)">删除</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="11"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无归集任务'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="'归集任务详情 · ' + detail.no" size="wide" @close="detail = null">
          <div class="desc-grid">
            <div class="desc-item"><div class="k">任务名称</div><div class="v bold">{{detail.name}}</div></div>
            <div class="desc-item"><div class="k">数源部门</div><div class="v">{{detail.dept_name}}</div></div>
            <div class="desc-item"><div class="k">资源类型</div><div class="v">{{detail.res_type}} · {{detail.source}}</div></div>
            <div class="desc-item"><div class="k">目标表</div><div class="v">{{detail.target_table}}</div></div>
            <div class="desc-item"><div class="k">归集周期</div><div class="v">{{detail.cycle}}</div></div>
            <div class="desc-item"><div class="k">截止日期</div><div class="v">{{detail.deadline || '—'}}</div></div>
            <div class="desc-item"><div class="k">当前进度</div><div class="v">{{detail.progress}}%</div></div>
            <div class="desc-item"><div class="k">数据量</div><div class="v">{{fmtNum(detail.rows)}} 条</div></div>
            <div class="desc-item"><div class="k">质量合格率</div><div class="v">{{detail.quality_rate}}%</div></div>
            <div class="desc-item"><div class="k">责任人</div><div class="v">{{detail.owner || '—'}}</div></div>
            <div class="desc-item"><div class="k">当前状态</div><div class="v"><span class="tag" :class="'tag-' + st('task', detail.status)[1]">{{st('task', detail.status)[0]}}</span></div></div>
            <div class="desc-item"><div class="k">创建时间</div><div class="v">{{fmtTime(detail.created_at)}}</div></div>
          </div>
          <h4 style="margin:18px 0 8px;font-size:14px">归集作业（{{(detail.jobs || []).length}}）</h4>
          <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px;margin-bottom:16px">
            <table class="data">
              <thead><tr><th>作业名称</th><th style="width:90px">类型</th><th style="width:80px">状态</th><th style="width:120px">最近运行</th><th style="width:110px">数据量</th><th style="width:90px">耗时</th></tr></thead>
              <tbody>
                <tr v-for="j in detail.jobs || []" :key="j.id">
                  <td>{{j.name}}</td><td class="muted">{{j.job_type}}</td>
                  <td><span class="tag" :class="j.status === 'running' ? 'tag-green' : 'tag-gray'">{{j.status === 'running' ? '运行中' : '已暂停'}}</span></td>
                  <td class="muted">{{fmtTime(j.last_run)}}</td><td class="muted">{{fmtNum(j.rows)}}</td><td class="muted">{{j.duration_ms}} ms</td>
                </tr>
                <tr v-if="!(detail.jobs || []).length"><td colspan="6"><div class="empty" style="padding:16px">暂无作业记录</div></td></tr>
              </tbody>
            </table>
          </div>
          <h4 style="margin:18px 0 8px;font-size:14px">质量问题（{{(detail.issues || []).length}}）</h4>
          <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px">
            <table class="data">
              <thead><tr><th>校验规则</th><th style="width:130px">表 / 字段</th><th style="width:100px">问题数 / 总数</th><th style="width:90px">状态</th></tr></thead>
              <tbody>
                <tr v-for="i in detail.issues || []" :key="i.id">
                  <td>{{i.rule_name}}</td><td class="muted">{{i.table_name}}.{{i.field}}</td><td class="muted">{{i.issue_count}} / {{i.total}}</td>
                  <td><span class="tag" :class="'tag-' + st('issue', i.status)[1]">{{st('issue', i.status)[0]}}</span></td>
                </tr>
                <tr v-if="!(detail.issues || []).length"><td colspan="4"><div class="empty" style="padding:16px">暂无质量问题</div></td></tr>
              </tbody>
            </table>
          </div>
        </Modal>

        <Modal v-if="modal" :title="(editing ? '编辑归集任务' : '发起归集任务')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>任务名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="请输入归集任务名称" /></div>
            <div class="form-item">
              <label>数源部门<span class="req">*</span></label>
              <select class="select" v-model="form.dept_name">
                <option value="">请选择数源部门</option>
                <option v-for="o in orgs" :key="o.id" :value="o.name">{{o.name}}</option>
              </select>
            </div>
            <div class="form-item"><label>资源类型</label><select class="select" v-model="form.res_type"><option v-for="t in resTypes" :key="t" :value="t">{{t}}</option></select></div>
            <div class="form-item"><label>数据来源</label><select class="select" v-model="form.source"><option v-for="t in sources" :key="t" :value="t">{{t}}</option></select></div>
            <div class="form-item"><label>目标表名</label><input class="input" v-model="form.target_table" placeholder="留空自动生成" /></div>
            <div class="form-item"><label>归集周期</label><select class="select" v-model="form.cycle"><option v-for="t in cycles" :key="t" :value="t">{{t}}</option></select></div>
            <div class="form-item"><label>截止日期</label><input class="input" type="date" v-model="form.deadline" /></div>
            <div class="form-item"><label>责任人</label><input class="input" v-model="form.owner" placeholder="默认当前用户" /></div>
            <div class="form-item"><label>预估数据量（条）</label><input class="input" type="number" v-model="form.rows" min="0" /></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 归集作业 ----------------
  window.Pages['CollectJobs'] = {
    components: { Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, status: '', loading: false,
        statuses: [['', '全部'], ['running', '运行中'], ['stopped', '已暂停']],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtTime, fmtNum, fmtInt,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/collect/jobs', { page: this.page, page_size: this.size, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      async toggle(j) {
        try { await JS.api.post('/api/collect/jobs/' + j.id + '/toggle'); JS.toast(j.status === 'running' ? '作业已暂停' : '作业已启动'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">归集与治理 / <b>归集作业</b></div>
            <h2>归集作业</h2>
            <p>归集任务拆解后的执行作业，按周期自动调度运行，支持单作业启停控制</p>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <select class="select" v-model="status" @change="load(1)">
              <option v-for="s in statuses" :key="s[0]" :value="s[0]">{{s[1]}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="status=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 个作业</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th>作业名称</th><th style="width:200px">所属任务</th><th style="width:130px">数源部门</th><th style="width:90px">作业类型</th>
                <th style="width:90px">状态</th><th style="width:130px">最近运行</th><th style="width:130px">下次运行</th><th style="width:100px">数据量</th><th style="width:90px">耗时</th><th style="width:80px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="j in rows" :key="j.id">
                  <td class="bold">{{j.name}}</td>
                  <td>{{j.task_name}}</td>
                  <td>{{j.dept_name}}</td>
                  <td><span class="tag tag-blue">{{j.job_type}}</span></td>
                  <td><span class="tag" :class="j.status === 'running' ? 'tag-green' : 'tag-gray'">{{j.status === 'running' ? '运行中' : '已暂停'}}</span></td>
                  <td class="muted">{{fmtTime(j.last_run)}}</td>
                  <td class="muted">{{fmtTime(j.next_run)}}</td>
                  <td class="muted">{{fmtNum(j.rows)}}</td>
                  <td class="muted">{{j.duration_ms}} ms</td>
                  <td class="ops"><button class="link-btn" :class="j.status === 'running' ? 'warn' : 'ok'" @click="toggle(j)">{{j.status === 'running' ? '暂停' : '启动'}}</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="10"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无归集作业'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  // ---------------- 校验规则 ----------------
  window.Pages['CollectRules'] = makeCrud({
    title: '校验规则', desc: '配置数据归集质量校验规则，覆盖非空、唯一性、格式、值域与逻辑一致性等维度',
    entity: '校验规则', api: '/api/collect/rules', createText: '新增规则', pageSize: 10,
    searchPlaceholder: '搜索规则名称 / 目标表',
    columns: [
      { key: 'name', label: '规则名称', type: 'strong' },
      { key: 'rule_type', label: '规则类型', type: 'tagtext', color: 'blue', width: '100px' },
      { key: 'target_table', label: '目标表', width: '160px' },
      { key: 'expression', label: '校验表达式' },
      { key: 'level', label: '告警级别', type: 'tagtext', color: 'orange', width: '90px' },
      { key: 'enabled', label: '状态', type: 'tagtext', color: 'green', width: '80px', map: { 1: '启用', 0: '停用' } },
    ],
    formFields: [
      { key: 'name', label: '规则名称', required: true, full: true },
      { key: 'rule_type', label: '规则类型', type: 'select', options: ['非空', '唯一性', '格式', '值域', '逻辑一致性', '及时性'].map(v => ({ value: v, label: v })), default: '非空' },
      { key: 'level', label: '告警级别', type: 'select', options: ['高', '中', '低'].map(v => ({ value: v, label: v })), default: '中' },
      { key: 'target_table', label: '目标表', placeholder: '如 ods_ga_01' },
      { key: 'enabled', label: '是否启用', type: 'select', options: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }], default: 1 },
      { key: 'expression', label: '校验表达式', type: 'textarea', placeholder: '如：id_card IS NOT NULL AND LENGTH(id_card)=18' },
    ],
  });

  // ---------------- 质量问题 ----------------
  window.Pages['CollectQuality'] = {
    components: { Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', status: '', loading: false,
        statuses: [['', '全部'], ['open', '待处理'], ['notified', '已通知'], ['fixed', '已整改'], ['ignored', '已忽略']],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtDate, fmtInt, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/collect/issues', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      async act(i, action, label) {
        try { await JS.api.post('/api/collect/issues/' + i.id + '/action?action=' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">归集与治理 / <b>质量问题</b></div>
            <h2>质量问题</h2>
            <p>归集数据质量校验发现的问题明细，可推送数源部门整改、标记整改完成或忽略</p>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索部门 / 表名 / 规则" @keyup.enter="load(1)" />
            <select class="select" v-model="status" @change="load(1)">
              <option v-for="s in statuses" :key="s[0]" :value="s[0]">{{s[1]}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; status=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:140px">数源部门</th><th style="width:150px">数据表</th><th style="width:110px">字段</th><th>触发规则</th>
                <th style="width:90px">问题数</th><th style="width:90px">总记录</th><th style="width:120px">问题占比</th><th style="width:90px">状态</th><th style="width:100px">发现时间</th><th style="width:180px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="i in rows" :key="i.id">
                  <td>{{i.dept_name}}</td>
                  <td style="font-family:Consolas,monospace;font-size:12px">{{i.table_name}}</td>
                  <td class="muted">{{i.field}}</td>
                  <td>{{i.rule_name}}</td>
                  <td><span class="down bold">{{fmtInt(i.issue_count)}}</span></td>
                  <td class="muted">{{fmtInt(i.total)}}</td>
                  <td>
                    <div class="flex"><div class="progress grow"><i :style="{width: Math.min(100, i.issue_rate * 10) + '%', background: 'linear-gradient(90deg,#fca5a5,#ef4444)'}"></i></div><span class="small muted">{{i.issue_rate}}%</span></div>
                  </td>
                  <td><span class="tag" :class="'tag-' + st('issue', i.status)[1]">{{st('issue', i.status)[0]}}</span></td>
                  <td class="muted">{{fmtDate(i.created_at)}}</td>
                  <td class="ops">
                    <button v-if="i.status === 'open'" class="link-btn warn" @click="act(i, 'notify', '推送数源部门')">推送整改</button>
                    <button v-if="['open','notified'].includes(i.status)" class="link-btn ok" @click="act(i, 'fix', '标记整改完成')">标记整改</button>
                    <button v-if="['open','notified'].includes(i.status)" class="link-btn" @click="act(i, 'ignore', '忽略')">忽略</button>
                    <span v-if="['fixed','ignored'].includes(i.status)" class="muted small">已处理</span>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="10"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无质量问题'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  // ---------------- 归集统计 ----------------
  window.Pages['CollectStats'] = {
    components: { Chart, StatCard },
    data() { return { d: null }; },
    computed: {
      monthlyOption() {
        if (!this.d) return {};
        return JS.lineOption([{ name: '归集量(亿条)', data: (this.d.monthly || []).map(x => x.value), color: '#0e9fb5' }], { categories: (this.d.monthly || []).map(x => x.period) });
      },
      statusOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_status || []).map(x => ({ name: st('task', x.name)[0], value: x.value })), { colors: ['#94a3b8', '#3b82f6', '#16a34a', '#ef4444', '#f59e0b'] });
      },
      typeOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_type || []).map(x => ({ name: x.name, value: x.value })), { ring: false });
      },
      deptOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_dept || []).map(x => x.name.replace('省', '')), (this.d.by_dept || []).map(x => x.value), { horizontal: true, color: '#1b5fdc', color2: '#60a5fa', yFmt: v => JS.fmtNum(v) });
      },
      qualityOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.quality || []).map(x => x.name.replace('省', '')), (this.d.quality || []).map(x => x.value), { horizontal: true, color: '#16a34a', color2: '#86efac', maxWidth: 14, yFmt: '{value}%' });
      },
    },
    mounted() { this.load(); },
    methods: {
      fmtNum, fmtInt,
      async load() { try { this.d = await JS.api.get('/api/collect/stats'); } catch (e) {} },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">归集与治理 / <b>归集统计</b></div>
            <h2>归集统计</h2>
            <p>全省数据归集任务执行情况、数据量与质量合格率综合分析</p>
          </div>
        </div>
        <div class="grid grid-5" v-if="d">
          <StatCard label="归集任务总数" :value="d.summary.task_total" sub="个" icon="inbox" color="#1b5fdc" bg="#e8f0fe" :foot="'已完成 <b class=\\'up\\'>' + d.summary.task_completed + '</b> 个 · 超期 <b class=\\'down\\'>' + d.summary.task_overdue + '</b> 个'" />
          <StatCard label="累计归集数据量" :value="fmtNum(d.summary.rows_total)" sub="条" icon="layers" color="#0e9fb5" bg="#e0f5f8" foot="覆盖省级部门与设区市" />
          <StatCard label="平均质量合格率" :value="d.summary.avg_quality + '%'" icon="shield" color="#16a34a" bg="#e7f7ee" foot="按归集任务加权平均" />
          <StatCard label="待处理质量问题" :value="d.summary.issue_open" sub="项" icon="alert" color="#d97706" bg="#fef3e2" foot="含待处理与已通知整改" />
          <StatCard label="数据归集完成率" :value="(d.summary.task_total ? Math.round(d.summary.task_completed / d.summary.task_total * 100) : 0) + '%'" icon="target" color="#7c3aed" bg="#f1eafe" foot="已完成 / 全部任务" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 2fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">归集量月度趋势 <span class="sub">亿条</span></h3>
            <Chart :option="monthlyOption" :height="270" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">任务状态分布 <span class="sub">按状态</span></h3>
            <Chart :option="statusOption" :height="270" />
          </div>
        </div>

        <div class="grid grid-3 mt-16" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">归集数据类型分布 <span class="sub">按资源类型</span></h3>
            <Chart :option="typeOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">部门归集数据量 TOP10 <span class="sub">条</span></h3>
            <Chart :option="deptOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">部门归集质量合格率 <span class="sub">%</span></h3>
            <Chart :option="qualityOption" :height="260" />
          </div>
        </div>
      </div>`,
  };
})();
