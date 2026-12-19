/* ===== 统计分析评估系统：评估总览、指标体系、评估模型、评估任务、评估结果、申诉管理 ===== */
(function () {
  const { Modal, Pager, Chart, StatCard } = Components;
  const { fmtDate, fmtTime, fmtNum, fmtInt, st } = JS;

  // ---------------- 评估总览 ----------------
  window.Pages['EvalOverview'] = {
    components: { Chart, StatCard, Modal },
    data() {
      return { d: null, taskId: 0, detail: null };
    },
    computed: {
      radarOption() {
        if (!this.d || !this.d.radar || !this.d.radar.length) return {};
        const inds = this.d.radar.map(x => ({ name: x.name, max: 10 }));
        return JS.radarOption(inds, this.d.radar.map(x => x.value));
      },
      rankOption() {
        if (!this.d) return {};
        const rs = (this.d.results || []).slice().sort((a, b) => b.total_score - a.total_score);
        return JS.barOption(rs.map(x => x.dept_name.replace('省', '')), rs.map(x => x.total_score), { horizontal: true, color: '#1b5fdc', color2: '#60a5fa', labelWidth: 120, yFmt: '{value}分' });
      },
      catOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_cat || []).map(x => x.name), (this.d.by_cat || []).map(x => x.weight), { color: '#7c3aed', color2: '#c4b5fd', yFmt: '{value}分' });
      },
    },
    mounted() {
      this.taskId = Number(JS.store.route.query.task_id || 0);
      this.load();
    },
    methods: {
      fmtDate, fmtTime, st,
      async load() {
        try { this.d = await JS.api.get('/api/evaluation/overview', { task_id: this.taskId || '' }); } catch (e) {}
      },
      changeTask() { this.load(); },
      scoreColor(v) { return v >= 90 ? '#16a34a' : (v >= 80 ? '#1b5fdc' : '#d97706'); },
      detailOf(r) { this.detail = r; },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统计评估 / <b>评估总览</b></div>
            <h2>统计分析评估总览</h2>
            <p>面向省级部门与设区市的数据共享开放绩效评估结果分析，支持按评估任务切换查看</p>
          </div>
          <div class="actions" v-if="d">
            <select class="select" style="width:280px" v-model="taskId" @change="changeTask">
              <option :value="0">最新评估任务（{{d.tasks && d.tasks[0] ? d.tasks[0].name : '暂无'}}）</option>
              <option v-for="t in d.tasks" :key="t.id" :value="t.id">{{t.name}}（{{t.period}}）</option>
            </select>
          </div>
        </div>

        <div class="grid grid-5" v-if="d">
          <StatCard label="指标体系" :value="d.summary.indicator_total" sub="项指标" icon="list" color="#1b5fdc" bg="#e8f0fe" :foot="'启用 <b class=\\'up\\'>' + d.summary.indicator_enabled + '</b> 项'" />
          <StatCard label="评估模型" :value="d.summary.model_total" sub="个" icon="cube" color="#0e9fb5" bg="#e0f5f8" foot="覆盖归集、治理、共享、开放、应用" />
          <StatCard label="评估任务" :value="d.summary.task_total" sub="个" icon="calendar" color="#7c3aed" bg="#f1eafe" :foot="'累计结果 <b>' + d.summary.result_total + '</b> 条'" />
          <StatCard label="平均得分" :value="d.summary.avg_score" sub="分" icon="award" color="#16a34a" bg="#e7f7ee" :foot="'本期第一名 <b class=\\'up\\'>' + (d.summary.top_dept || '—') + '</b>'" />
          <StatCard label="待处理申诉" :value="d.summary.appeal_pending" sub="件" icon="message" color="#d97706" bg="#fef3e2" foot="待受理 / 已受理未反馈" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1fr 1.3fr 1.3fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">评估维度平均得分 <span class="sub">雷达图</span></h3>
            <Chart :option="radarOption" :height="290" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">评估对象得分排名 <span class="sub">总分</span></h3>
            <Chart :option="rankOption" :height="290" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">指标维度权重分布 <span class="sub">权重合计 {{(d.by_cat || []).reduce((a, b) => a + (b.weight || 0), 0)}} 分</span></h3>
            <Chart :option="catOption" :height="290" />
          </div>
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1.6fr 1fr" v-if="d">
          <div class="card">
            <div class="card-pad" style="padding-bottom:8px"><h3 class="card-title" style="margin:0">评估结果明细 <span class="sub">{{d.summary.current_task ? d.summary.current_task.name + ' · ' + d.summary.current_task.period : ''}}</span></h3></div>
            <div class="table-wrap">
              <table class="data">
                <thead><tr><th style="width:70px">排名</th><th>评估对象</th><th style="width:110px">总分</th><th style="width:110px">状态</th><th style="width:90px">操作</th></tr></thead>
                <tbody>
                  <tr v-for="r in d.results" :key="r.id">
                    <td><span class="tag" :class="r.rank <= 3 ? 'tag-orange' : 'tag-gray'">{{r.rank}}</span></td>
                    <td class="bold">{{r.dept_name}}</td>
                    <td><span class="bold" :style="{color: scoreColor(r.total_score)}">{{r.total_score}}</span></td>
                    <td><span class="tag" :class="'tag-' + st('evalResult', r.status)[1]">{{st('evalResult', r.status)[0]}}</span></td>
                    <td class="ops"><button class="link-btn" @click="detailOf(r)">指标得分</button></td>
                  </tr>
                  <tr v-if="!d.results.length"><td colspan="5"><div class="empty"><div class="big">◌</div>该任务尚未生成评估结果，请到“评估任务”中执行评估</div></td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="card card-pad">
            <h3 class="card-title">指标清单 <span class="sub">已启用 {{d.indicators.length}} 项</span></h3>
            <div style="max-height:330px;overflow-y:auto">
              <div class="flex-between" v-for="i in d.indicators" :key="i.id" style="padding:7px 0;border-bottom:1px solid #f0f2f7">
                <div><span class="tag tag-blue" style="margin-right:6px">{{i.category}}</span>{{i.name}}</div>
                <span class="muted small">{{i.weight}} 分</span>
              </div>
            </div>
          </div>
        </div>

        <Modal v-if="detail" :title="detail.dept_name + ' · 指标得分明细'" @close="detail = null">
          <div class="flex-between mb-12">
            <span class="muted">总分</span>
            <span class="bold" style="font-size:22px;color:#1b5fdc">{{detail.total_score}} 分</span>
          </div>
          <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px">
            <table class="data">
              <thead><tr><th>评估指标</th><th style="width:100px">得分</th></tr></thead>
              <tbody>
                <tr v-for="(v, k) in detail.detail" :key="k"><td>{{k}}</td><td class="bold">{{v}}</td></tr>
                <tr v-if="!detail.detail || !Object.keys(detail.detail).length"><td colspan="2"><div class="empty" style="padding:16px">暂无明细</div></td></tr>
              </tbody>
            </table>
          </div>
        </Modal>
      </div>`,
  };

  // ---------------- 指标体系 ----------------
  window.Pages['EvalIndicators'] = makeCrud({
    title: '指标体系', desc: '维护数据共享开放绩效评估指标体系，配置指标分类、权重、分值范围与评估周期',
    entity: '评估指标', api: '/api/evaluation/indicators', createText: '新增指标', pageSize: 20,
    searchPlaceholder: '搜索指标名称 / 编码',
    filters: [
      { key: 'category', label: '指标分类', options: ['归集', '治理', '共享', '开放', '应用', '管理', '安全'].map(v => ({ value: v, label: v })) },
      { key: 'status', label: '状态', options: [{ value: 'enabled', label: '启用' }, { value: 'disabled', label: '停用' }] },
    ],
    columns: [
      { key: 'code', label: '指标编码', width: '90px' },
      { key: 'name', label: '指标名称', type: 'strong' },
      { key: 'category', label: '指标分类', type: 'tagtext', color: 'blue', width: '80px' },
      { key: 'weight', label: '权重', type: 'num', width: '70px' },
      { key: 'max_score', label: '满分', type: 'num', width: '70px' },
      { key: 'freq', label: '评估周期', width: '80px' },
      { key: 'method', label: '评估方法' },
      { key: 'status', label: '状态', type: 'tagtext', color: 'green', width: '70px', map: { enabled: '启用', disabled: '停用' } },
    ],
    actions: [
      { label: '启用/停用', cls: 'warn', handler: async (row, c) => { try { await JS.api.post('/api/evaluation/indicators/' + row.id + '/toggle'); JS.toast('操作成功'); c.reload(); } catch (e) {} } },
    ],
    formFields: [
      { key: 'name', label: '指标名称', required: true },
      { key: 'code', label: '指标编码', placeholder: '留空自动生成' },
      { key: 'category', label: '指标分类', type: 'select', options: ['归集', '治理', '共享', '开放', '应用', '管理', '安全'].map(v => ({ value: v, label: v })), default: '归集' },
      { key: 'weight', label: '指标权重（分）', type: 'number', default: 10 },
      { key: 'max_score', label: '最高得分', type: 'number', default: 10 },
      { key: 'min_score', label: '最低得分', type: 'number', default: 0 },
      { key: 'freq', label: '评估周期', type: 'select', options: ['月度', '季度', '半年度', '年度'].map(v => ({ value: v, label: v })), default: '月度' },
      { key: 'status', label: '状态', type: 'select', options: [{ value: 'enabled', label: '启用' }, { value: 'disabled', label: '停用' }], default: 'enabled' },
      { key: 'method', label: '评估方法', placeholder: '如：按目录更新及时率计分' },
      { key: 'description', label: '指标说明', type: 'textarea' },
    ],
  });

  // ---------------- 评估模型 ----------------
  window.Pages['EvalModels'] = {
    components: { Modal },
    data() {
      return { rows: [], indicators: [], modal: false, editing: null, saving: false, form: { name: '', description: '', indicator_ids: [], status: 'enabled' } };
    },
    computed: {
      weightSum() { return this.indicators.filter(i => this.form.indicator_ids.includes(i.id)).reduce((a, b) => a + Number(b.weight || 0), 0); },
    },
    mounted() { this.load(); this.loadIndicators(); },
    methods: {
      async load() { try { this.rows = await JS.api.get('/api/evaluation/models'); } catch (e) {} },
      async loadIndicators() { try { this.indicators = await JS.api.get('/api/evaluation/indicators'); } catch (e) {} },
      openCreate() { this.form = { name: '', description: '', indicator_ids: [], status: 'enabled' }; this.editing = null; this.modal = true; },
      openEdit(m) {
        this.form = { name: m.name, description: m.description || '', indicator_ids: (m.indicators || []).map(i => i.id), status: m.status || 'enabled' };
        this.editing = m; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写模型名称', 'error'); return; }
        if (!this.form.indicator_ids.length) { JS.toast('请至少选择一个评估指标', 'error'); return; }
        this.saving = true;
        try {
          const body = { name: this.form.name, description: this.form.description, status: this.form.status, indicator_ids: this.form.indicator_ids.join(',') };
          if (this.editing) await JS.api.put('/api/evaluation/models/' + this.editing.id, body);
          else await JS.api.post('/api/evaluation/models', body);
          JS.toast(this.editing ? '已保存' : '模型已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async remove(m) {
        if (!window.confirm('确定删除评估模型“' + m.name + '”吗？')) return;
        try { await JS.api.del('/api/evaluation/models/' + m.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统计评估 / <b>评估模型</b></div>
            <h2>评估模型</h2>
            <p>从指标体系中组合评估指标构建评估模型，用于评估任务执行时计算各评估对象得分</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新建模型</button></div>
        </div>
        <div class="grid grid-2">
          <div class="card card-pad" v-for="m in rows" :key="m.id">
            <div class="flex-between">
              <h3 class="card-title" style="margin:0">{{m.name}} <span class="tag" :class="m.status === 'enabled' ? 'tag-green' : 'tag-gray'">{{m.status === 'enabled' ? '启用' : '停用'}}</span></h3>
              <div class="flex">
                <button class="link-btn" @click="openEdit(m)">编辑</button>
                <button class="link-btn danger" @click="remove(m)">删除</button>
              </div>
            </div>
            <p class="muted" style="margin:10px 0 12px;font-size:13px;min-height:40px">{{m.description || '暂无模型说明'}}</p>
            <div class="flex wrap" style="margin-bottom:12px">
              <span class="tag tag-blue">指标 {{m.indicator_count}} 项</span>
              <span class="tag tag-purple">权重合计 {{m.weight_sum}} 分</span>
              <span class="tag tag-gray">创建于 {{fmtDate(m.created_at)}}</span>
            </div>
            <div class="pill-list">
              <span class="tag tag-gray" v-for="i in m.indicators" :key="i.id">{{i.name}} · {{i.weight}}分</span>
            </div>
          </div>
          <div v-if="!rows.length" class="card card-pad"><div class="empty"><div class="big">◌</div>暂无评估模型</div></div>
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑评估模型' : '新建评估模型')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>模型名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="请输入评估模型名称" /></div>
            <div class="form-item"><label>状态</label><select class="select" v-model="form.status"><option value="enabled">启用</option><option value="disabled">停用</option></select></div>
            <div class="form-item"><label>已选权重合计</label><input class="input" :value="weightSum + ' 分（' + form.indicator_ids.length + ' 项指标）'" disabled /></div>
            <div class="form-item full"><label>模型说明</label><textarea class="textarea" v-model="form.description" placeholder="请描述模型适用范围与评估维度"></textarea></div>
            <div class="form-item full">
              <label>选择评估指标<span class="req">*</span></label>
              <div style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px 12px">
                <label v-for="i in indicators" :key="i.id" class="flex" style="padding:5px 0;cursor:pointer">
                  <input type="checkbox" :value="i.id" v-model="form.indicator_ids" />
                  <span class="tag tag-blue">{{i.category}}</span>
                  <span class="grow">{{i.name}}</span>
                  <span class="muted small">{{i.weight}} 分</span>
                </label>
              </div>
            </div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 评估任务 ----------------
  window.Pages['EvalTasks'] = {
    components: { Modal },
    data() {
      return {
        rows: [], models: [], modal: false, editing: null, saving: false,
        form: { name: '', model_id: '', period: '2026Q4', cycle: '季度', objects: '省级部门、设区市', start_at: '', end_at: '' },
        cycles: ['月度', '季度', '半年度', '年度'],
      };
    },
    mounted() { this.load(); this.loadModels(); },
    methods: {
      fmtDate, st,
      async load() { try { this.rows = await JS.api.get('/api/evaluation/tasks'); } catch (e) {} },
      async loadModels() { try { this.models = await JS.api.get('/api/evaluation/models'); } catch (e) {} },
      openCreate() {
        this.form = { name: '', model_id: this.models.length ? this.models[0].id : '', period: '2026Q4', cycle: '季度', objects: '省级部门、设区市', start_at: '', end_at: '' };
        this.editing = null; this.modal = true;
      },
      openEdit(t) {
        this.form = { name: t.name, model_id: t.model_id, period: t.period, cycle: t.cycle, objects: t.objects, start_at: (t.start_at || '').slice(0, 10), end_at: (t.end_at || '').slice(0, 10) };
        this.editing = t; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写任务名称', 'error'); return; }
        if (!this.form.model_id) { JS.toast('请选择评估模型', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, model_id: Number(this.form.model_id) };
          if (this.editing) await JS.api.put('/api/evaluation/tasks/' + this.editing.id, body);
          else await JS.api.post('/api/evaluation/tasks', body);
          JS.toast(this.editing ? '已保存' : '评估任务已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async run(t) {
        if (!window.confirm('确定执行评估任务“' + t.name + '”吗？将按模型指标生成各评估对象得分。')) return;
        try { const d = await JS.api.post('/api/evaluation/tasks/' + t.id + '/run'); JS.toast(d && d.msg ? d.msg : '评估完成'); this.load(); } catch (e) {}
      },
      async toggle(t) {
        try { await JS.api.post('/api/evaluation/tasks/' + t.id + '/toggle'); JS.toast(t.status === 'paused' ? '任务已恢复' : (t.status === 'running' ? '任务已暂停' : '任务已启动')); this.load(); } catch (e) {}
      },
      goResults(t) { JS.navigate('/evaluation/results', { task_id: t.id }); },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统计评估 / <b>评估任务</b></div>
            <h2>评估任务</h2>
            <p>基于评估模型创建周期性评估任务，执行后自动计算各评估对象总分、排名与指标明细</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新建评估任务</button></div>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th>任务名称</th><th style="width:220px">评估模型</th><th style="width:90px">评估周期</th><th style="width:150px">评估对象</th>
                <th style="width:110px">起止时间</th><th style="width:90px">结果数</th><th style="width:90px">状态</th><th style="width:260px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="t in rows" :key="t.id">
                  <td class="bold">{{t.name}}</td>
                  <td>{{t.model_name}}</td>
                  <td><span class="tag tag-blue">{{t.period}}</span> <span class="muted small">{{t.cycle}}</span></td>
                  <td class="muted">{{t.objects}}</td>
                  <td class="muted small">{{fmtDate(t.start_at)}} ~ {{fmtDate(t.end_at)}}</td>
                  <td class="muted">{{t.result_count}}</td>
                  <td><span class="tag" :class="'tag-' + st('evalTask', t.status)[1]">{{st('evalTask', t.status)[0]}}</span></td>
                  <td class="ops">
                    <button v-if="t.status !== 'finished'" class="link-btn ok" @click="run(t)">执行评估</button>
                    <button v-if="t.status !== 'finished'" class="link-btn" @click="toggle(t)">{{t.status === 'paused' ? '恢复' : '暂停'}}</button>
                    <button v-if="t.status !== 'finished'" class="link-btn" @click="openEdit(t)">编辑</button>
                    <button v-if="t.result_count > 0" class="link-btn" @click="goResults(t)">查看结果</button>
                    <span v-if="t.status === 'finished'" class="muted small">已完成 {{fmtDate(t.end_at)}}</span>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="8"><div class="empty"><div class="big">◌</div>暂无评估任务</div></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑评估任务' : '新建评估任务')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>任务名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="如：2026年第四季度数据共享开放评估" /></div>
            <div class="form-item">
              <label>评估模型<span class="req">*</span></label>
              <select class="select" v-model="form.model_id">
                <option value="">请选择评估模型</option>
                <option v-for="m in models" :key="m.id" :value="m.id">{{m.name}}</option>
              </select>
            </div>
            <div class="form-item"><label>评估周期</label><select class="select" v-model="form.cycle"><option v-for="c in cycles" :key="c" :value="c">{{c}}</option></select></div>
            <div class="form-item"><label>任务标识（期间）</label><input class="input" v-model="form.period" placeholder="如：2026Q4" /></div>
            <div class="form-item"><label>评估对象</label><input class="input" v-model="form.objects" /></div>
            <div class="form-item"><label>开始日期</label><input class="input" type="date" v-model="form.start_at" /></div>
            <div class="form-item"><label>结束日期</label><input class="input" type="date" v-model="form.end_at" /></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 评估结果 ----------------
  window.Pages['EvalResults'] = {
    components: { Modal },
    data() {
      return {
        rows: [], tasks: [], taskId: 0, keyword: '', loading: false,
        detail: null, appeal: null, reason: '', saving: false,
      };
    },
    mounted() {
      this.taskId = Number(JS.store.route.query.task_id || 0);
      this.loadTasks(); this.load();
    },
    methods: {
      fmtDate, st,
      async loadTasks() { try { this.tasks = await JS.api.get('/api/evaluation/tasks'); } catch (e) {} },
      async load() {
        this.loading = true;
        try { this.rows = await JS.api.get('/api/evaluation/results', { task_id: this.taskId || '', keyword: this.keyword }); } catch (e) {} finally { this.loading = false; }
      },
      openAppeal(r) { this.appeal = r; this.reason = ''; },
      async submitAppeal() {
        if (!this.reason.trim()) { JS.toast('请填写申诉理由', 'error'); return; }
        this.saving = true;
        try {
          await JS.api.post('/api/evaluation/appeals', { result_id: this.appeal.id, dept_name: this.appeal.dept_name, reason: this.reason });
          JS.toast('申诉已提交'); this.appeal = null;
        } catch (e) {} finally { this.saving = false; }
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统计评估 / <b>评估结果</b></div>
            <h2>评估结果</h2>
            <p>查看各评估任务生成的评估对象得分、排名与指标明细，评估对象可对结果提出申诉</p>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <select class="select" style="width:300px" v-model="taskId" @change="load">
              <option :value="0">全部评估任务</option>
              <option v-for="t in tasks" :key="t.id" :value="t.id">{{t.name}}（{{t.period}}）</option>
            </select>
            <input class="input search-input" v-model="keyword" placeholder="搜索评估对象名称" @keyup.enter="load" />
            <button class="btn btn-primary" @click="load">查询</button>
            <button class="btn" @click="taskId = 0; keyword = ''; load()">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{rows.length}} 条结果</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:70px">排名</th><th style="width:200px">评估对象</th><th>所属任务</th><th style="width:80px">期间</th>
                <th style="width:100px">总分</th><th style="width:90px">状态</th><th style="width:170px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.id">
                  <td><span class="tag" :class="r.rank <= 3 ? 'tag-orange' : 'tag-gray'">{{r.rank}}</span></td>
                  <td class="bold">{{r.dept_name}}</td>
                  <td>{{r.task_name}}</td>
                  <td class="muted">{{r.period}}</td>
                  <td><span class="bold" :style="{color: r.total_score >= 90 ? '#16a34a' : (r.total_score >= 80 ? '#1b5fdc' : '#d97706')}">{{r.total_score}}</span></td>
                  <td><span class="tag" :class="'tag-' + st('evalResult', r.status)[1]">{{st('evalResult', r.status)[0]}}</span></td>
                  <td class="ops">
                    <button class="link-btn" @click="detail = r">得分明细</button>
                    <button v-if="r.status !== 'published'" class="link-btn warn" @click="openAppeal(r)">发起申诉</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="7"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无评估结果'}}</div></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <Modal v-if="detail" :title="detail.dept_name + ' · ' + detail.task_name" @close="detail = null">
          <div class="flex-between mb-12">
            <div><span class="muted">总分：</span><span class="bold" style="font-size:22px;color:#1b5fdc">{{detail.total_score}} 分</span> <span class="tag tag-orange" style="margin-left:6px">第 {{detail.rank}} 名</span></div>
            <span class="muted small">生成于 {{fmtDate(detail.created_at)}}</span>
          </div>
          <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px">
            <table class="data">
              <thead><tr><th>评估指标</th><th style="width:100px">得分</th></tr></thead>
              <tbody>
                <tr v-for="(v, k) in detail.detail" :key="k"><td>{{k}}</td><td class="bold">{{v}}</td></tr>
                <tr v-if="!detail.detail || !Object.keys(detail.detail).length"><td colspan="2"><div class="empty" style="padding:16px">暂无指标明细</div></td></tr>
              </tbody>
            </table>
          </div>
        </Modal>

        <Modal v-if="appeal" :title="'评估结果申诉 · ' + appeal.dept_name" @close="appeal = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">评估任务</span><span>{{appeal.task_name}}</span></div>
            <div class="kv-row"><span class="k">当前得分</span><span>{{appeal.total_score}} 分（第 {{appeal.rank}} 名）</span></div>
          </div>
          <div class="form-item"><label>申诉理由<span class="req">*</span></label><textarea class="textarea" v-model="reason" placeholder="请说明对哪些指标得分存在异议及理由"></textarea></div>
          <template #foot>
            <button class="btn" @click="appeal = null">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="submitAppeal">{{saving ? '提交中...' : '提交申诉'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 申诉管理 ----------------
  window.Pages['EvalAppeals'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', status: '', loading: false,
        detail: null, replyObj: null, replyText: '', replyAction: 'reply',
        tabs: [['', '全部'], ['submitted', '待受理'], ['accepted', '已受理'], ['replied', '已反馈'], ['rejected', '不予受理'], ['closed', '已办结']],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtTime, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/evaluation/appeals', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      async act(a, action, label) {
        if (!window.confirm('确定对该申诉执行【' + label + '】操作吗？')) return;
        try { await JS.api.post('/api/evaluation/appeals/' + a.id + '/action?action=' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
      openReply(a, action) { this.replyObj = a; this.replyAction = action; this.replyText = action === 'reject' ? '不符合受理条件，不予受理。' : ''; },
      async submitReply() {
        if (this.replyAction === 'reply' && !this.replyText.trim()) { JS.toast('请填写反馈内容', 'error'); return; }
        try {
          await JS.api.post('/api/evaluation/appeals/' + this.replyObj.id + '/action?action=' + this.replyAction + '&reply=' + encodeURIComponent(this.replyText));
          JS.toast('操作成功'); this.replyObj = null; this.load();
        } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统计评估 / <b>申诉管理</b></div>
            <h2>申诉管理</h2>
            <p>受理评估对象对评估结果提出的申诉，组织复核并反馈处理意见</p>
          </div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="status = t[0]; load(1)">{{t[1]}}</div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索申诉单位 / 申诉理由" @keyup.enter="load(1)" />
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; status=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:150px">申诉单位</th><th>申诉理由</th><th style="width:90px">状态</th><th style="width:90px">处理人</th>
                <th style="width:140px">提交时间</th><th style="width:240px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="a in rows" :key="a.id">
                  <td class="bold">{{a.dept_name}}</td>
                  <td><a href="javascript:;" @click="detail = a">{{a.reason}}</a></td>
                  <td><span class="tag" :class="'tag-' + st('appeal', a.status)[1]">{{st('appeal', a.status)[0]}}</span></td>
                  <td class="muted">{{a.handler || '—'}}</td>
                  <td class="muted">{{fmtTime(a.created_at)}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="detail = a">详情</button>
                    <button v-if="a.status === 'submitted'" class="link-btn ok" @click="act(a, 'accept', '受理')">受理</button>
                    <button v-if="['submitted','accepted'].includes(a.status)" class="link-btn" @click="openReply(a, 'reply')">反馈</button>
                    <button v-if="['submitted','accepted'].includes(a.status)" class="link-btn danger" @click="openReply(a, 'reject')">不予受理</button>
                    <button v-if="['replied','accepted'].includes(a.status)" class="link-btn warn" @click="act(a, 'close', '办结')">办结</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="6"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无申诉记录'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" title="申诉详情" @close="detail = null">
          <div class="desc-grid" style="grid-template-columns:1fr 1fr">
            <div class="desc-item"><div class="k">申诉单位</div><div class="v bold">{{detail.dept_name}}</div></div>
            <div class="desc-item"><div class="k">当前状态</div><div class="v"><span class="tag" :class="'tag-' + st('appeal', detail.status)[1]">{{st('appeal', detail.status)[0]}}</span></div></div>
            <div class="desc-item"><div class="k">处理人</div><div class="v">{{detail.handler || '—'}}</div></div>
            <div class="desc-item"><div class="k">提交时间</div><div class="v">{{fmtTime(detail.created_at)}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">申诉理由</div><div class="v">{{detail.reason}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">反馈内容</div><div class="v">{{detail.reply || '暂无反馈'}}</div></div>
          </div>
        </Modal>

        <Modal v-if="replyObj" :title="(replyAction === 'reject' ? '不予受理' : '申诉反馈') + ' · ' + replyObj.dept_name" @close="replyObj = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">申诉单位</span><span>{{replyObj.dept_name}}</span></div>
            <div class="kv-row"><span class="k">申诉理由</span><span>{{replyObj.reason}}</span></div>
          </div>
          <div class="form-item"><label>{{replyAction === 'reject' ? '不予受理理由' : '反馈内容'}}<span class="req" v-if="replyAction === 'reply'">*</span></label><textarea class="textarea" v-model="replyText"></textarea></div>
          <template #foot>
            <button class="btn" @click="replyObj = null">取消</button>
            <button class="btn btn-primary" @click="submitReply">提交</button>
          </template>
        </Modal>
      </div>`,
  };
})();
