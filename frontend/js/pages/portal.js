/* ===== 一门户两网站 + 统一事务 + 个人中心 + 全文检索 ===== */
(function () {
  const { Modal, Pager, Chart, StatCard, StatusTag } = Components;
  const { fmtNum, fmtInt, fmtDate, fmtTime, st } = JS;

  // ---------------- 统一资源共享（政务信息共享网站） ----------------
  window.Pages['PortalResources'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 9, keyword: '', res_type: '', cat_type: '', loading: false,
        apply: null, detail: null, saving: false,
        form: { purpose: '', scope: '共享', freq: '每日', expire_months: 12 },
        types: ['库表', '接口', '文件', '数据流'],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtInt, fmtNum,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/catalog/resources', { page: this.page, page_size: this.size, keyword: this.keyword, res_type: this.res_type, cat_type: this.cat_type });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      reset() { this.keyword = ''; this.res_type = ''; this.cat_type = ''; this.load(1); },
      openApply(r) {
        this.apply = r;
        this.form = { purpose: '', scope: '共享', freq: '每日', expire_months: 12 };
      },
      async submitApply() {
        if (!this.form.purpose.trim()) { JS.toast('请填写申请用途', 'error'); return; }
        this.saving = true;
        try {
          const d = await JS.api.post('/api/share/orders', { resource_id: this.apply.id, purpose: this.form.purpose, scope: this.form.scope, freq: this.form.freq, expire_months: Number(this.form.expire_months) });
          JS.toast('申请已提交，申请编号 ' + d.order_no);
          this.apply = null;
        } catch (e) { /* ignore */ } finally { this.saving = false; }
      },
      goMy() { JS.navigate('/share/approval'); },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">一门户两网站 / <b>政务信息共享网站</b></div>
            <h2>统一资源共享</h2>
            <p>全省政务信息资源统一检索与共享申请，已上线资源可直接发起共享申请，由大数据中心与资源提供部门两级审核</p>
          </div>
          <div class="actions">
            <button class="btn" @click="goMy">我的申请记录</button>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="按资源名称 / 提供部门搜索" @keyup.enter="load(1)" />
            <select class="select" v-model="res_type" @change="load(1)">
              <option value="">资源类型（全部）</option>
              <option v-for="t in types" :key="t" :value="t">{{t}}</option>
            </select>
            <select class="select" v-model="cat_type" @change="load(1)">
              <option value="">目录类型（全部）</option>
              <option value="基础目录">基础目录</option>
              <option value="主题目录">主题目录</option>
              <option value="部门目录">部门目录</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 项共享资源</span>
          </div>
          <div class="card-pad">
            <div class="tile-grid" v-if="rows.length">
              <div class="tile" v-for="r in rows" :key="r.id" @click="openApply(r)">
                <h4><span class="tag tag-blue">{{r.res_type}}</span><span class="ellipsis">{{r.name}}</span></h4>
                <p>{{r.description || '暂无资源描述'}}</p>
                <div class="meta">
                  <span>{{r.provider_dept}}</span>
                  <span>{{fmtNum(r.data_count)}} 条</span>
                </div>
                <div class="meta" style="margin-top:8px">
                  <span class="muted">{{r.share_type || '有条件共享'}} · {{r.update_cycle}}</span>
                  <span class="tag tag-green">在线</span>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无符合条件的资源'}}</div>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="apply" :title="'申请共享资源 · ' + apply.name" @close="apply = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">资源类型</span><span>{{apply.res_type}} · {{apply.format}}</span></div>
            <div class="kv-row"><span class="k">提供部门</span><span>{{apply.provider_dept}}</span></div>
            <div class="kv-row"><span class="k">共享类型</span><span>{{apply.share_type || '有条件共享'}}</span></div>
            <div class="kv-row"><span class="k">更新周期</span><span>{{apply.update_cycle}}</span></div>
          </div>
          <div class="form-grid">
            <div class="form-item full">
              <label>申请用途<span class="req">*</span></label>
              <textarea class="textarea" v-model="form.purpose" placeholder="请说明具体业务场景、使用目的及数据使用范围"></textarea>
            </div>
            <div class="form-item">
              <label>申请方式</label>
              <select class="select" v-model="form.scope">
                <option value="共享">共享（政务部门间）</option>
                <option value="开放">开放（面向社会）</option>
              </select>
            </div>
            <div class="form-item">
              <label>同步频率</label>
              <select class="select" v-model="form.freq">
                <option v-for="f in ['实时','每日','每周','每月']" :key="f" :value="f">{{f}}</option>
              </select>
            </div>
            <div class="form-item">
              <label>有效期（月）</label>
              <input class="input" type="number" v-model="form.expire_months" min="1" max="60" />
            </div>
            <div class="form-item">
              <label>申请单位</label>
              <input class="input" :value="$root.user?.org_name" disabled />
            </div>
          </div>
          <template #foot>
            <button class="btn" @click="apply = null">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="submitApply">{{saving ? '提交中...' : '提交申请'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 公共数据开放网站 ----------------
  window.Pages['OpenPortal'] = {
    components: { Modal, Pager, Chart, StatCard },
    data() {
      return {
        ov: null, rows: [], total: 0, page: 1, size: 9, keyword: '', category: '', cats: [], loading: false,
        apply: null, form: { purpose: '', applicant: '' }, saving: false,
      };
    },
    computed: {
      monthlyOption() {
        if (!this.ov) return {};
        const m = this.ov.monthly || [];
        return JS.lineOption([{ name: '开放调用量(万次)', data: m.map(x => x.value) }], { categories: m.map(x => x.period) });
      },
      catOption() {
        if (!this.ov) return {};
        return JS.pieOption((this.ov.cats || []).map(x => ({ name: x.name, value: x.value })));
      },
    },
    mounted() { this.loadOverview(); this.load(); },
    methods: {
      fmtNum, fmtInt,
      async loadOverview() { try { this.ov = await JS.api.get('/api/share/open/overview'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/share/open/services', { page: this.page, page_size: this.size, keyword: this.keyword, category: this.category });
          this.rows = d.list; this.total = d.total; this.cats = d.categories || [];
        } finally { this.loading = false; }
      },
      pickCat(c) { this.category = this.category === c ? '' : c; this.load(1); },
      openApply(s) { this.apply = s; this.form = { purpose: '', applicant: '' }; },
      async submitApply() {
        if (!this.form.purpose.trim()) { JS.toast('请填写使用用途', 'error'); return; }
        this.saving = true;
        try {
          const d = await JS.api.post('/api/share/open/services/' + this.apply.id + '/apply', { purpose: this.form.purpose, applicant: this.form.applicant });
          JS.toast('开放服务申请已提交，编号 ' + d.order_no);
          this.apply = null; this.loadOverview();
        } catch (e) {} finally { this.saving = false; }
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">一门户两网站 / <b>公共数据开放网站</b></div>
            <h2>公共数据开放网站</h2>
            <p>面向社会公众和企业提供公共数据开放目录、开放接口服务查询与申请，推动公共数据有序开放、创新应用</p>
          </div>
        </div>

        <div class="grid grid-5" v-if="ov">
          <StatCard label="开放服务总数" :value="ov.summary.service_total" sub="个" icon="globe" color="#1b5fdc" bg="#e8f0fe" foot="统一API网关发布" />
          <StatCard label="累计调用次数" :value="fmtNum(ov.summary.calls_total)" sub="次" icon="activity" color="#16a34a" bg="#e7f7ee" foot="近12个月持续增长" />
          <StatCard label="累计申请次数" :value="fmtNum(ov.summary.applies_total)" sub="次" icon="swap" color="#7c3aed" bg="#f1eafe" foot="含个人与企业申请" />
          <StatCard label="开放目录数" :value="ov.summary.open_catalog" sub="个" icon="folder" color="#0e9fb5" bg="#e0f5f8" foot="已上线开放类目录" />
          <StatCard label="开放提供部门" :value="ov.summary.open_dept" sub="家" icon="building" color="#d97706" bg="#fef3e2" foot="省级部门与设区市" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 2fr 1fr" v-if="ov">
          <div class="card card-pad">
            <h3 class="card-title">开放服务调用趋势 <span class="sub">万次 / 月</span></h3>
            <Chart :option="monthlyOption" :height="250" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">开放服务分类分布 <span class="sub">按领域</span></h3>
            <Chart :option="catOption" :height="250" />
          </div>
        </div>

        <div class="card mt-16">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索开放服务名称 / 描述" @keyup.enter="load(1)" />
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <div class="flex wrap" style="margin-left:auto">
              <span class="tag" :class="category ? 'tag-gray' : 'tag-blue'" style="cursor:pointer" @click="pickCat('')">全部</span>
              <span v-for="c in cats" :key="c.name" class="tag" :class="category === c.name ? 'tag-blue' : 'tag-gray'" style="cursor:pointer" @click="pickCat(c.name)">{{c.name}} · {{c.value}}</span>
            </div>
          </div>
          <div class="card-pad">
            <div class="tile-grid" v-if="rows.length">
              <div class="tile" v-for="s in rows" :key="s.id" @click="openApply(s)">
                <h4><span class="tag tag-cyan">{{s.category}}</span><span class="ellipsis">{{s.name}}</span></h4>
                <div class="code">{{s.method}} {{s.path}}</div>
                <p>{{s.description || '暂无服务描述'}}</p>
                <div class="meta">
                  <span>{{s.provider_dept}}</span>
                  <span>调用 {{fmtNum(s.calls)}} 次</span>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无开放服务'}}</div>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="apply" :title="'申请开放服务 · ' + apply.name" @close="apply = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">接口地址</span><span>{{apply.method}} {{apply.path}}</span></div>
            <div class="kv-row"><span class="k">所属领域</span><span>{{apply.category}}</span></div>
            <div class="kv-row"><span class="k">提供部门</span><span>{{apply.provider_dept}}</span></div>
          </div>
          <div class="form-grid">
            <div class="form-item">
              <label>申请人 / 单位</label>
              <input class="input" v-model="form.applicant" placeholder="个人姓名或企业名称（默认当前用户）" />
            </div>
            <div class="form-item full">
              <label>使用用途<span class="req">*</span></label>
              <textarea class="textarea" v-model="form.purpose" placeholder="请说明使用场景、应用方向及数据需求"></textarea>
            </div>
          </div>
          <template #foot>
            <button class="btn" @click="apply = null">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="submitApply">{{saving ? '提交中...' : '提交申请'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 共享统计分析 ----------------
  window.Pages['ShareStats'] = {
    components: { Chart, StatCard },
    data() { return { d: null }; },
    computed: {
      monthlyOption() {
        if (!this.d) return {};
        return JS.lineOption([{ name: '资源申请量(件)', data: (this.d.monthly || []).map(x => x.value) }], { categories: (this.d.monthly || []).map(x => x.period) });
      },
      statusOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.status_dist || []).map(x => ({ name: st('order', x.name)[0], value: x.value })), { colors: ['#f59e0b', '#3b82f6', '#16a34a', '#ef4444', '#94a3b8'] });
      },
      deptOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.apply_by_dept || []).map(x => x.name), (this.d.apply_by_dept || []).map(x => x.value), { horizontal: true, labelWidth: 130 });
      },
      hotOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.hot || []).map(x => x.name), (this.d.hot || []).map(x => x.value), { horizontal: true, color: '#0e9fb5', color2: '#5eead4', labelWidth: 150 });
      },
      providerOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.provider_rank || []).map(x => x.name), (this.d.provider_rank || []).map(x => x.value), { horizontal: true, color: '#7c3aed', color2: '#c4b5fd', labelWidth: 130 });
      },
      objOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.obj_dist || []).map(x => ({ name: x.name, value: x.value })), { ring: false });
      },
      taskOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.task_dist || []).map(x => ({ name: st('shareTask', x.name)[0], value: x.value })), { colors: ['#16a34a', '#f59e0b', '#3b82f6'] });
      },
    },
    mounted() { this.load(); },
    methods: {
      fmtNum,
      async load() { try { this.d = await JS.api.get('/api/portal/share-stats'); } catch (e) {} },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">一门户两网站 / <b>共享统计分析</b></div>
            <h2>共享统计分析</h2>
            <p>对全省政务数据共享申请、审批、任务运行、数据异议等情况进行多维度统计分析</p>
          </div>
        </div>
        <div class="grid grid-4" v-if="d">
          <StatCard label="累计资源申请" :value="d.summary.apply_total" sub="件" icon="swap" color="#1b5fdc" bg="#e8f0fe" :foot="'审核通过 <b class=\\'up\\'>' + d.summary.approved + '</b> 件 · 通过率 ' + (d.summary.apply_total ? Math.round(d.summary.approved / d.summary.apply_total * 100) : 0) + '%'" />
          <StatCard label="共享任务" :value="d.summary.task_total" sub="个" icon="flow" color="#16a34a" bg="#e7f7ee" :foot="'运行中 <b class=\\'up\\'>' + d.summary.task_running + '</b> 个'" />
          <StatCard label="共享数据量" :value="fmtNum(d.summary.total_rows)" sub="条" icon="inbox" color="#0e9fb5" bg="#e0f5f8" foot="累计交换数据总量" />
          <StatCard label="数据异议" :value="d.summary.objection_total" sub="件" icon="alert" color="#d97706" bg="#fef3e2" :foot="'已反馈/办结 <b class=\\'up\\'>' + d.summary.objection_closed + '</b> 件'" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 2fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">资源申请量月度趋势 <span class="sub">件</span></h3>
            <Chart :option="monthlyOption" :height="270" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">申请单状态分布 <span class="sub">全部申请</span></h3>
            <Chart :option="statusOption" :height="270" />
          </div>
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1fr 1fr 1fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">申请量 TOP10 单位 <span class="sub">按申请部门</span></h3>
            <Chart :option="deptOption" :height="280" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">热门申请资源 TOP10 <span class="sub">按资源名称</span></h3>
            <Chart :option="hotOption" :height="280" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">资源提供部门 TOP10 <span class="sub">按被申请量</span></h3>
            <Chart :option="providerOption" :height="280" />
          </div>
        </div>

        <div class="grid grid-2 mt-16" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">共享任务状态分布 <span class="sub">运行监控</span></h3>
            <Chart :option="taskOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">数据异议类型分布 <span class="sub">按异议类型</span></h3>
            <Chart :option="objOption" :height="260" />
          </div>
        </div>
      </div>`,
  };

  // ---------------- 通知公告 ----------------
  window.Pages['Notices'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 8, keyword: '', category: '', loading: false,
        detail: null, modal: false, editing: null, saving: false,
        form: { title: '', category: '通知公告', source: '省大数据管理中心', pinned: 0, status: 'published', content: '' },
        cats: ['通知公告', '政策法规', '工作动态', '公示公告'],
      };
    },
    computed: {
      canManage() { return ['admin', 'sys_admin', 'center_auditor'].includes(this.$root.user?.role_code); },
      canDelete() { return ['admin', 'sys_admin'].includes(this.$root.user?.role_code); },
    },
    mounted() { this.load(); if (JS.store.route.query.id) this.openDetail({ id: Number(JS.store.route.query.id) }); },
    methods: {
      fmtDate, fmtInt,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/portal/notices', { page: this.page, page_size: this.size, keyword: this.keyword, category: this.category });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      async openDetail(n) {
        try { this.detail = await JS.api.get('/api/portal/notices/' + n.id); if (this.detail) this.load(); } catch (e) {}
      },
      openCreate() { this.form = { title: '', category: '通知公告', source: '省大数据管理中心', pinned: 0, status: 'published', content: '' }; this.editing = null; this.modal = true; },
      openEdit(n) {
        this.form = { title: n.title, category: n.category, source: n.source, pinned: n.pinned, status: n.status, content: n.content };
        this.editing = n; this.modal = true;
      },
      async save() {
        if (!this.form.title.trim()) { JS.toast('请填写标题', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, pinned: Number(this.form.pinned) };
          if (this.editing) await JS.api.put('/api/portal/notices/' + this.editing.id, body);
          else await JS.api.post('/api/portal/notices', body);
          JS.toast(this.editing ? '已保存' : '发布成功');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async remove(n) {
        if (!window.confirm('确定删除该公告吗？')) return;
        try { await JS.api.del('/api/portal/notices/' + n.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一事务 / <b>通知公告</b></div>
            <h2>通知公告</h2>
            <p>发布全省大数据中心通知公告、政策法规与工作动态，支持置顶展示与阅读统计</p>
          </div>
          <div class="actions" v-if="canManage">
            <button class="btn btn-primary" @click="openCreate">＋ 发布信息</button>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索标题" @keyup.enter="load(1)" />
            <select class="select" v-model="category" @change="load(1)">
              <option value="">全部类型</option>
              <option v-for="c in cats" :key="c" :value="c">{{c}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; category=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th style="width:40px">#</th><th>标题</th><th style="width:100px">分类</th><th style="width:150px">来源</th><th style="width:110px">发布日期</th><th style="width:80px">阅读</th><th style="width:150px">操作</th></tr></thead>
              <tbody>
                <tr v-for="(n, i) in rows" :key="n.id">
                  <td class="muted">{{(page - 1) * size + i + 1}}</td>
                  <td>
                    <span v-if="n.pinned" class="tag tag-red" style="margin-right:6px">置顶</span>
                    <a href="javascript:;" @click="openDetail(n)" class="bold">{{n.title}}</a>
                  </td>
                  <td><span class="tag" :class="n.category === '政策法规' ? 'tag-purple' : (n.category === '工作动态' ? 'tag-cyan' : 'tag-blue')">{{n.category}}</span></td>
                  <td class="muted">{{n.source}}</td>
                  <td class="muted">{{fmtDate(n.published_at)}}</td>
                  <td class="muted">{{n.views}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="openDetail(n)">查看</button>
                    <button v-if="canManage" class="link-btn" @click="openEdit(n)">编辑</button>
                    <button v-if="canDelete" class="link-btn danger" @click="remove(n)">删除</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="7"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无公告'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="detail.title" size="wide" @close="detail = null">
          <div class="flex wrap" style="margin-bottom:12px;gap:12px">
            <span class="tag tag-blue">{{detail.category}}</span>
            <span class="muted small">来源：{{detail.source}}</span>
            <span class="muted small">发布人：{{detail.publisher}}</span>
            <span class="muted small">发布时间：{{fmtTime(detail.published_at)}}</span>
            <span class="muted small">阅读：{{detail.views}}</span>
          </div>
          <div style="line-height:1.9;font-size:14px;white-space:pre-wrap">{{detail.content}}</div>
        </Modal>

        <Modal v-if="modal" :title="(editing ? '编辑信息' : '发布信息')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>标题<span class="req">*</span></label><input class="input" v-model="form.title" placeholder="请输入标题" /></div>
            <div class="form-item">
              <label>信息分类</label>
              <select class="select" v-model="form.category"><option v-for="c in cats" :key="c" :value="c">{{c}}</option></select>
            </div>
            <div class="form-item"><label>来源单位</label><input class="input" v-model="form.source" /></div>
            <div class="form-item">
              <label>是否置顶</label>
              <select class="select" v-model="form.pinned"><option :value="0">否</option><option :value="1">是</option></select>
            </div>
            <div class="form-item">
              <label>发布状态</label>
              <select class="select" v-model="form.status"><option value="published">发布</option><option value="draft">草稿</option></select>
            </div>
            <div class="form-item full"><label>正文内容</label><textarea class="textarea" v-model="form.content" style="min-height:160px" placeholder="请输入正文内容"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : (editing ? '保存' : '发布')}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 项目管理 ----------------
  window.Pages['Projects'] = makeCrud({
    title: '项目管理', desc: '统一管理平台建设与数据治理项目，跟踪项目阶段、里程碑与进度',
    entity: '项目', api: '/api/portal/projects', createText: '新增项目', pageSize: 10,
    searchPlaceholder: '搜索项目名称 / 负责人',
    filters: [
      { key: 'status', label: '状态', options: ['进行中', '已完成', '已暂停', '已验收'].map(v => ({ value: v, label: v })) },
    ],
    columns: [
      { key: 'name', label: '项目名称', type: 'strong', width: '26%' },
      { key: 'phase', label: '项目阶段', type: 'tagtext', color: 'blue' },
      { key: 'owner_unit', label: '建设单位' },
      { key: 'manager', label: '负责人', width: '80px' },
      { key: 'progress', label: '进度', type: 'progress', width: '140px' },
      { key: 'status', label: '状态', type: 'tagtext', color: 'green', width: '80px' },
      { key: 'milestone', label: '当前里程碑' },
      { key: 'end_at', label: '计划完成', type: 'date', width: '100px' },
    ],
    formFields: [
      { key: 'name', label: '项目名称', required: true, full: true },
      { key: 'phase', label: '项目阶段', type: 'select', options: ['规划设计', '实施阶段', '验收阶段', '运维阶段'].map(v => ({ value: v, label: v })), default: '实施阶段' },
      { key: 'status', label: '项目状态', type: 'select', options: ['进行中', '已完成', '已暂停', '已验收'].map(v => ({ value: v, label: v })), default: '进行中' },
      { key: 'owner_unit', label: '建设单位' },
      { key: 'manager', label: '项目负责人' },
      { key: 'progress', label: '完成进度（%）', type: 'number', default: 0 },
      { key: 'milestone', label: '当前里程碑' },
      { key: 'start_at', label: '开始日期', type: 'date' },
      { key: 'end_at', label: '计划完成日期', type: 'date' },
      { key: 'description', label: '项目简介', type: 'textarea' },
    ],
  });

  // ---------------- 知识中心 ----------------
  window.Pages['Kb'] = {
    components: { Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', category: '', loading: false,
        cats: ['操作手册', '标准规范', '常见问题', '培训材料'],
      };
    },
    mounted() { if (JS.store.route.query.keyword) this.keyword = JS.store.route.query.keyword; this.load(); },
    methods: {
      fmtDate,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/portal/kb', { page: this.page, page_size: this.size, keyword: this.keyword, category: this.category });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      download(k) { JS.toast('演示环境：已记录下载请求《' + k.title + '》'); },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一事务 / <b>知识中心</b></div>
            <h2>知识中心</h2>
            <p>汇聚平台操作手册、标准规范、常见问题与培训材料，支撑全省数据管理人员业务学习</p>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索文档标题" @keyup.enter="load(1)" />
            <select class="select" v-model="category" @change="load(1)">
              <option value="">全部分类</option>
              <option v-for="c in cats" :key="c" :value="c">{{c}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; category=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 份文档</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>文档标题</th><th style="width:110px">分类</th><th style="width:80px">格式</th><th style="width:90px">大小</th><th style="width:90px">下载量</th><th style="width:110px">更新时间</th><th style="width:90px">操作</th></tr></thead>
              <tbody>
                <tr v-for="k in rows" :key="k.id">
                  <td class="bold">{{k.title}}</td>
                  <td><span class="tag tag-blue">{{k.category}}</span></td>
                  <td><span class="tag tag-gray">{{k.file_type}}</span></td>
                  <td class="muted">{{k.size}}</td>
                  <td class="muted">{{k.downloads}}</td>
                  <td class="muted">{{fmtDate(k.created_at)}}</td>
                  <td class="ops"><button class="link-btn" @click="download(k)">下载</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="7"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无文档'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  // ---------------- 个人中心 ----------------
  window.Pages['Profile'] = {
    components: { Modal },
    data() {
      return {
        me: null,
        form: { real_name: '', phone: '', email: '', post: '' },
        pwd: { old_password: '', new_password: '', confirm: '' },
        saving: false, savingPwd: false,
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtTime,
      async load() {
        try {
          const d = await JS.api.get('/api/auth/me');
          this.me = d;
          this.form = { real_name: d.real_name || '', phone: d.phone || '', email: d.email || '', post: d.post || '' };
        } catch (e) {}
      },
      async saveProfile() {
        if (!this.form.real_name.trim()) { JS.toast('请填写姓名', 'error'); return; }
        this.saving = true;
        try {
          await JS.api.put('/api/auth/profile', this.form);
          JS.toast('个人资料已更新');
          const me = await JS.api.get('/api/auth/me');
          JS.store.user = { ...JS.store.user, ...me };
          localStorage.setItem('jsdls_user', JSON.stringify(JS.store.user));
          this.me = me;
        } catch (e) {} finally { this.saving = false; }
      },
      async savePwd() {
        if (!this.pwd.old_password || !this.pwd.new_password) { JS.toast('请填写原密码和新密码', 'error'); return; }
        if (this.pwd.new_password.length < 6) { JS.toast('新密码长度不能少于 6 位', 'error'); return; }
        if (this.pwd.new_password !== this.pwd.confirm) { JS.toast('两次输入的新密码不一致', 'error'); return; }
        this.savingPwd = true;
        try {
          await JS.api.post('/api/auth/change-password', { old_password: this.pwd.old_password, new_password: this.pwd.new_password });
          JS.toast('密码修改成功，请重新登录');
          setTimeout(() => { JS.store.token = ''; JS.store.user = null; localStorage.removeItem('jsdls_token'); localStorage.removeItem('jsdls_user'); JS.store.tick++; }, 800);
        } catch (e) {} finally { this.savingPwd = false; }
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">工作台 / <b>个人中心</b></div>
            <h2>个人中心</h2>
            <p>维护个人基本资料与登录密码</p>
          </div>
        </div>
        <div class="grid" style="grid-template-columns: 320px 1fr 1fr" v-if="me">
          <div class="card card-pad" style="text-align:center">
            <div class="avatar" style="width:72px;height:72px;font-size:26px;margin:8px auto 12px">{{(me.real_name || 'U').slice(0,1)}}</div>
            <h3 style="margin:0 0 4px">{{me.real_name}}</h3>
            <div class="muted small">{{me.username}} · {{me.role_name}}</div>
            <div style="margin-top:14px;text-align:left">
              <div class="kv-row"><span class="k">所属单位</span><span>{{me.org_name || '—'}}</span></div>
              <div class="kv-row"><span class="k">岗位</span><span>{{me.post || '—'}}</span></div>
              <div class="kv-row"><span class="k">手机</span><span>{{me.phone || '—'}}</span></div>
              <div class="kv-row"><span class="k">邮箱</span><span>{{me.email || '—'}}</span></div>
              <div class="kv-row"><span class="k">账号状态</span><span><span class="tag tag-green">正常</span></span></div>
              <div class="kv-row"><span class="k">最近登录</span><span>{{fmtTime(me.last_login)}}</span></div>
            </div>
          </div>
          <div class="card card-pad">
            <h3 class="card-title">基本资料</h3>
            <div class="form-grid" style="grid-template-columns:1fr">
              <div class="form-item"><label>姓名</label><input class="input" v-model="form.real_name" /></div>
              <div class="form-item"><label>岗位 / 职务</label><input class="input" v-model="form.post" /></div>
              <div class="form-item"><label>手机号码</label><input class="input" v-model="form.phone" /></div>
              <div class="form-item"><label>电子邮箱</label><input class="input" v-model="form.email" /></div>
            </div>
            <div style="margin-top:14px"><button class="btn btn-primary" :disabled="saving" @click="saveProfile">{{saving ? '保存中...' : '保存资料'}}</button></div>
          </div>
          <div class="card card-pad">
            <h3 class="card-title">修改密码</h3>
            <div class="form-grid" style="grid-template-columns:1fr">
              <div class="form-item"><label>原密码</label><input class="input" type="password" v-model="pwd.old_password" /></div>
              <div class="form-item"><label>新密码</label><input class="input" type="password" v-model="pwd.new_password" placeholder="不少于 6 位" /></div>
              <div class="form-item"><label>确认新密码</label><input class="input" type="password" v-model="pwd.confirm" /></div>
            </div>
            <div style="margin-top:14px"><button class="btn btn-primary" :disabled="savingPwd" @click="savePwd">{{savingPwd ? '提交中...' : '修改密码'}}</button></div>
            <p class="muted small" style="margin-top:10px">修改成功后需重新登录。</p>
          </div>
        </div>
      </div>`,
  };

  // ---------------- 统一全文检索 ----------------
  window.Pages['Search'] = {
    data() {
      return {
        q: '', scope: '', hot: [], groups: [], total: 0, searched: false, loading: false,
        scopes: [{ k: '', n: '全部' }, { k: 'catalog', n: '资源目录' }, { k: 'resource', n: '数据资源' }, { k: 'open', n: '开放服务' }, { k: 'notice', n: '通知公告' }, { k: 'kb', n: '知识中心' }, { k: 'tag', n: '标签' }, { k: 'demand', n: '数据需求' }],
        colors: { catalog: 'blue', resource: 'green', open: 'cyan', notice: 'purple', kb: 'orange', tag: 'blue', demand: 'gray' },
      };
    },
    mounted() {
      this.q = JS.store.route.query.q || '';
      this.loadHot();
      if (this.q) this.doSearch();
    },
    watch: { '$root.route.path': function () {} },
    methods: {
      async loadHot() { try { this.hot = await JS.api.get('/api/search/hot'); } catch (e) {} },
      async doSearch() {
        if (!this.q.trim()) { JS.toast('请输入检索关键字', 'error'); return; }
        this.loading = true; this.searched = true;
        try {
          const d = await JS.api.get('/api/search', { q: this.q.trim(), scope: this.scope, page_size: 20 });
          this.groups = d.groups || []; this.total = d.total;
          JS.navigate('/search', { q: this.q.trim() });
        } catch (e) {} finally { this.loading = false; }
      },
      pick(w) { this.q = w; this.doSearch(); },
      setScope(k) { this.scope = k; if (this.q.trim()) this.doSearch(); },
      go(link) { if (link) location.hash = link.replace(/^#/, ''); },
    },
    template: `
      <div>
        <div class="search-hero">
          <h2>统一全文检索</h2>
          <div class="search-box">
            <input v-model="q" placeholder="请输入关键字，检索资源目录、数据资源、开放服务、公告、知识文档、标签、需求……" @keyup.enter="doSearch" />
            <button class="btn btn-lg" @click="doSearch">{{loading ? '检索中...' : '检 索'}}</button>
          </div>
          <div class="hot-words">
            <span class="muted" style="background:transparent;color:#b9cdf0">热门检索：</span>
            <span v-for="h in hot" :key="h.word" @click="pick(h.word)">{{h.word}}</span>
          </div>
        </div>

        <div class="card mt-16">
          <div class="tabs">
            <div v-for="s in scopes" :key="s.k" class="tab" :class="{active: scope === s.k}" @click="setScope(s.k)">{{s.n}}</div>
          </div>
          <div class="card-pad">
            <div v-if="!searched" class="empty"><div class="big">⌕</div>输入关键字开始检索，支持跨 7 类数据资源的统一搜索</div>
            <div v-else-if="!groups.length" class="empty"><div class="big">◌</div>未找到与“{{q}}”相关的内容</div>
            <div v-else>
              <div class="muted small mb-12">共找到 <b>{{total}}</b> 条与“{{q}}”相关的结果</div>
              <div v-for="g in groups" :key="g.scope" style="margin-bottom:18px">
                <div class="flex-between mb-12">
                  <div class="bold" style="font-size:14.5px">{{g.title}} <span class="tag tag-gray" style="margin-left:4px">{{g.count}}</span></div>
                </div>
                <div class="tile-grid" v-if="g.items.length">
                  <div class="tile" v-for="it in g.items" :key="it.id" @click="go(it.link)">
                    <h4><span class="tag" :class="'tag-' + (colors[g.scope] || 'blue')">{{it.tag || g.title}}</span><span class="ellipsis">{{it.title}}</span></h4>
                    <p style="min-height:auto">{{it.sub}}</p>
                  </div>
                </div>
                <div v-else class="muted small">该分类下暂无匹配结果</div>
              </div>
            </div>
          </div>
        </div>
      </div>`,
  };
})();
