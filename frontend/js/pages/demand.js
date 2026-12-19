/* ===== 数据供需对接系统：需求管理、需求分发、供给确认、供需分析 ===== */
(function () {
  const { Modal, Pager, Chart, StatCard } = Components;
  const { fmtDate, fmtTime, fmtNum, fmtInt, st } = JS;

  window.Pages['DemandList'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, counts: {}, page: 1, size: 10, keyword: '', status: '', category: '', loading: false,
        orgs: [], detail: null, modal: false, editing: null, saving: false,
        dist: null, distDept: '',
        form: this.blank(),
        tabs: [['', '全部'], ['submitted', '待分发'], ['distributed', '已分发'], ['responsible', '已认领'], ['supplied', '已供给'], ['closed', '已办结']],
        cats: ['事项需求', '专题需求', '接口需求', '批量需求'],
        urgencies: ['普通', '较急', '紧急'],
      };
    },
    computed: {
      totalCount() { return Object.values(this.counts).reduce((a, b) => a + b, 0); },
    },
    mounted() { this.loadMeta(); this.load(); },
    methods: {
      fmtDate, fmtTime, st,
      blank() { return { name: '', category: '事项需求', org_name: '', applicant: '', description: '', items: '', urgency: '普通', deadline: '' }; },
      async loadMeta() { try { this.orgs = ((await JS.api.get('/api/system/orgs')) || []).filter(o => o.org_type !== '大数据中心'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/demand/list', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status, category: this.category });
          this.rows = d.list; this.total = d.total; this.counts = d.counts || {};
        } finally { this.loading = false; }
      },
      setTab(s) { this.status = s; this.load(1); },
      reset() { this.keyword = ''; this.status = ''; this.category = ''; this.load(1); },
      openCreate() { this.form = this.blank(); this.form.org_name = this.$root.user?.org_name || ''; this.form.applicant = this.$root.user?.real_name || ''; this.editing = null; this.modal = true; },
      openEdit(d) {
        this.form = { name: d.name, category: d.category, org_name: d.org_name, applicant: d.applicant || '', description: d.description || '', items: d.items || '', urgency: d.urgency || '普通', deadline: d.deadline || '' };
        this.editing = d; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写需求名称', 'error'); return; }
        this.saving = true;
        try {
          if (this.editing) await JS.api.put('/api/demand/list/' + this.editing.id, this.form);
          else await JS.api.post('/api/demand/list', this.form);
          JS.toast(this.editing ? '已保存' : '需求已提交');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      openDist(d) { this.dist = d; this.distDept = d.supply_dept || ''; },
      async submitDist() {
        if (!this.distDept) { JS.toast('请选择责任部门', 'error'); return; }
        try {
          await JS.api.post('/api/demand/list/' + this.dist.id + '/action?action=distribute&supply_dept=' + encodeURIComponent(this.distDept));
          JS.toast('需求已分发'); this.dist = null; this.load();
        } catch (e) {}
      },
      async act(d, action, label) {
        try { await JS.api.post('/api/demand/list/' + d.id + '/action?action=' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">供需对接 / <b>需求管理</b></div>
            <h2>数据需求管理</h2>
            <p>用数单位提交数据需求，大数据中心分发至责任部门，责任部门认领并供给数据，形成“提出—分发—认领—供给—办结”闭环</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 提交需求</button></div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="setTab(t[0])">
              {{t[1]}}<span class="cnt">{{t[0] === '' ? totalCount : (counts[t[0]] || 0)}}</span>
            </div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索需求编号 / 名称 / 单位" @keyup.enter="load(1)" />
            <select class="select" v-model="category" @change="load(1)">
              <option value="">需求分类（全部）</option>
              <option v-for="c in cats" :key="c" :value="c">{{c}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条需求</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:110px">需求编号</th><th>需求名称</th><th style="width:90px">分类</th><th style="width:140px">提出单位</th>
                <th style="width:140px">责任部门</th><th style="width:70px">紧急程度</th><th style="width:100px">期望完成</th><th style="width:90px">状态</th><th style="width:210px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="d in rows" :key="d.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{d.no}}</td>
                  <td><a href="javascript:;" class="bold" @click="detail = d">{{d.name}}</a></td>
                  <td><span class="tag tag-gray">{{d.category}}</span></td>
                  <td>{{d.org_name}}</td>
                  <td>{{d.supply_dept || '—'}}</td>
                  <td><span class="tag" :class="'tag-' + (st('priority', d.urgency)[1])">{{d.urgency}}</span></td>
                  <td class="muted">{{d.deadline || '—'}}</td>
                  <td><span class="tag" :class="'tag-' + st('demand', d.status)[1]">{{st('demand', d.status)[0]}}</span></td>
                  <td class="ops">
                    <button class="link-btn" @click="detail = d">详情</button>
                    <button v-if="d.status === 'submitted'" class="link-btn ok" @click="openDist(d)">分发</button>
                    <button v-if="d.status === 'distributed'" class="link-btn ok" @click="act(d, 'claim', '认领')">认领</button>
                    <button v-if="['distributed','responsible'].includes(d.status)" class="link-btn ok" @click="act(d, 'supply', '供给')">确认供给</button>
                    <button v-if="['supplied','responsible','distributed'].includes(d.status)" class="link-btn warn" @click="act(d, 'close', '办结')">办结</button>
                    <button v-if="['submitted','distributed'].includes(d.status)" class="link-btn" @click="openEdit(d)">编辑</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="9"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无数据需求'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="'需求详情 · ' + detail.no" size="wide" @close="detail = null">
          <div class="desc-grid">
            <div class="desc-item"><div class="k">需求名称</div><div class="v bold">{{detail.name}}</div></div>
            <div class="desc-item"><div class="k">需求分类</div><div class="v">{{detail.category}}</div></div>
            <div class="desc-item"><div class="k">紧急程度</div><div class="v">{{detail.urgency}}</div></div>
            <div class="desc-item"><div class="k">提出单位</div><div class="v">{{detail.org_name}}</div></div>
            <div class="desc-item"><div class="k">申请人</div><div class="v">{{detail.applicant || '—'}}</div></div>
            <div class="desc-item"><div class="k">责任部门</div><div class="v">{{detail.supply_dept || '待分发'}}</div></div>
            <div class="desc-item"><div class="k">期望完成时间</div><div class="v">{{detail.deadline || '—'}}</div></div>
            <div class="desc-item"><div class="k">当前状态</div><div class="v"><span class="tag" :class="'tag-' + st('demand', detail.status)[1]">{{st('demand', detail.status)[0]}}</span></div></div>
            <div class="desc-item"><div class="k">提交时间</div><div class="v">{{fmtTime(detail.created_at)}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">需求描述</div><div class="v">{{detail.description || '暂无描述'}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">数据项清单</div><div class="v">{{detail.items || '暂无'}}</div></div>
          </div>
        </Modal>

        <Modal v-if="dist" :title="'分发需求 · ' + dist.no" @close="dist = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">需求名称</span><span>{{dist.name}}</span></div>
            <div class="kv-row"><span class="k">提出单位</span><span>{{dist.org_name}}</span></div>
            <div class="kv-row"><span class="k">需求描述</span><span>{{dist.description}}</span></div>
          </div>
          <div class="form-item">
            <label>责任部门<span class="req">*</span></label>
            <select class="select" v-model="distDept">
              <option value="">请选择责任部门</option>
              <option v-for="o in orgs" :key="o.id" :value="o.name">{{o.name}}</option>
            </select>
          </div>
          <template #foot>
            <button class="btn" @click="dist = null">取消</button>
            <button class="btn btn-primary" @click="submitDist">确认分发</button>
          </template>
        </Modal>

        <Modal v-if="modal" :title="(editing ? '编辑需求' : '提交数据需求')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>需求名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="请输入数据需求名称" /></div>
            <div class="form-item"><label>需求分类</label><select class="select" v-model="form.category"><option v-for="c in cats" :key="c" :value="c">{{c}}</option></select></div>
            <div class="form-item"><label>紧急程度</label><select class="select" v-model="form.urgency"><option v-for="u in urgencies" :key="u" :value="u">{{u}}</option></select></div>
            <div class="form-item">
              <label>提出单位</label>
              <select class="select" v-model="form.org_name">
                <option value="">请选择单位</option>
                <option v-for="o in orgs" :key="o.id" :value="o.name">{{o.name}}</option>
              </select>
            </div>
            <div class="form-item"><label>申请人</label><input class="input" v-model="form.applicant" /></div>
            <div class="form-item"><label>期望完成时间</label><input class="input" type="date" v-model="form.deadline" /></div>
            <div class="form-item full"><label>需求描述</label><textarea class="textarea" v-model="form.description" placeholder="请描述业务背景、使用场景与数据用途"></textarea></div>
            <div class="form-item full"><label>数据项清单</label><textarea class="textarea" v-model="form.items" placeholder="请列出所需数据项，多个用顿号或换行分隔"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  window.Pages['DemandStats'] = {
    components: { Chart, StatCard },
    data() { return { d: null }; },
    computed: {
      monthlyOption() {
        if (!this.d) return {};
        return JS.lineOption([{ name: '资源申请量(件)', data: (this.d.monthly || []).map(x => x.value) }], { categories: (this.d.monthly || []).map(x => x.period) });
      },
      statusOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_status || []).map(x => ({ name: st('demand', x.name)[0], value: x.value })), { colors: ['#f59e0b', '#3b82f6', '#06b6d4', '#16a34a', '#94a3b8'] });
      },
      catOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_cat || []).map(x => ({ name: x.name, value: x.value })), { ring: false });
      },
      orgOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_org || []).map(x => x.name), (this.d.by_org || []).map(x => x.value), { horizontal: true, labelWidth: 130 });
      },
      supplyOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.by_supply || []).map(x => x.name), (this.d.by_supply || []).map(x => x.value), { horizontal: true, color: '#7c3aed', color2: '#c4b5fd', labelWidth: 130 });
      },
    },
    mounted() { this.load(); },
    methods: { async load() { try { this.d = await JS.api.get('/api/demand/stats'); } catch (e) {} } },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">供需对接 / <b>供需分析</b></div>
            <h2>供需分析</h2>
            <p>数据需求供给情况、办结效率与部门供需匹配分析</p>
          </div>
        </div>
        <div class="grid grid-4" v-if="d">
          <StatCard label="需求总数" :value="d.summary.total" sub="项" icon="swap" color="#1b5fdc" bg="#e8f0fe" :foot="'涉及 <b>' + d.summary.dept_count + '</b> 家提出单位 · 紧急 <b class=\\'down\\'>' + d.summary.urgent + '</b> 项'" />
          <StatCard label="需求办结率" :value="d.summary.done_rate + '%'" icon="target" color="#16a34a" bg="#e7f7ee" :foot="'已供给/办结 <b class=\\'up\\'>' + d.summary.supplied + '</b> 项'" />
          <StatCard label="平均响应周期" :value="d.summary.avg_cycle" sub="天" icon="clock" color="#0e9fb5" bg="#e0f5f8" :foot="'较传统方式缩短 <b class=\\'up\\'>' + d.summary.save_days + '</b> 天'" />
          <StatCard label="供需对接效率" :value="d.summary.efficiency + '%'" icon="activity" color="#7c3aed" bg="#f1eafe" :foot="'已分发/认领需求占比'" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 2fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">需求提交月度趋势 <span class="sub">件</span></h3>
            <Chart :option="monthlyOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">需求状态分布 <span class="sub">按状态</span></h3>
            <Chart :option="statusOption" :height="260" />
          </div>
        </div>

        <div class="grid grid-3 mt-16" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">需求分类分布 <span class="sub">按分类</span></h3>
            <Chart :option="catOption" :height="270" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">需求提出单位 TOP10 <span class="sub">项</span></h3>
            <Chart :option="orgOption" :height="270" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">责任部门承接 TOP10 <span class="sub">项</span></h3>
            <Chart :option="supplyOption" :height="270" />
          </div>
        </div>
      </div>`,
  };
})();
