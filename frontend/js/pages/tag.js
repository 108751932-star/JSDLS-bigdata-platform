/* ===== 标签画像系统：标签总览、标签管理、标签分类、画像管理 ===== */
(function () {
  const { Modal, Pager, Chart, StatCard } = Components;
  const { fmtDate, fmtNum, fmtInt } = JS;

  const SUBJECTS = ['人口', '法人', '事项'];

  // ---------------- 标签总览 ----------------
  window.Pages['TagOverview'] = {
    components: { Chart, StatCard },
    data() { return { d: null }; },
    computed: {
      subjectOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_subject || []).map(x => ({ name: x.name, value: x.value })), { colors: ['#1b5fdc', '#0e9fb5', '#7c3aed'] });
      },
      typeOption() {
        if (!this.d) return {};
        return JS.pieOption((this.d.by_type || []).map(x => ({ name: x.name, value: x.value })), { colors: ['#1b5fdc', '#f59e0b'], ring: false });
      },
      topOption() {
        if (!this.d) return {};
        return JS.barOption((this.d.top || []).map(x => x.name), (this.d.top || []).map(x => x.ref_count), { horizontal: true, color: '#0e9fb5', color2: '#5eead4', labelWidth: 110 });
      },
    },
    mounted() { this.load(); },
    methods: {
      async load() { try { this.d = await JS.api.get('/api/tag/overview'); } catch (e) {} },
      go(p) { JS.navigate(p); },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">标签画像 / <b>标签总览</b></div>
            <h2>标签画像总览</h2>
            <p>围绕人口、法人、事项三大主体构建标签体系与画像模型，支撑精准服务与智慧决策</p>
          </div>
          <div class="actions">
            <button class="btn" @click="go('/tag/list')">标签管理</button>
            <button class="btn btn-primary" @click="go('/tag/portraits')">画像管理</button>
          </div>
        </div>
        <div class="grid grid-5" v-if="d">
          <StatCard label="标签总数" :value="d.summary.tag_total" sub="个" icon="tag" color="#1b5fdc" bg="#e8f0fe" :foot="'公共标签 <b class=\\'up\\'>' + d.summary.public_tag + '</b> 个'" />
          <StatCard label="标签分类" :value="d.summary.category_total" sub="个" icon="tree" color="#0e9fb5" bg="#e0f5f8" foot="覆盖三大主体属性" />
          <StatCard label="画像模型" :value="d.summary.portrait_total" sub="个" icon="portrait" color="#7c3aed" bg="#f1eafe" foot="面向典型应用场景" />
          <StatCard label="动态标签" :value="d.summary.dynamic_tag" sub="个" icon="refresh" color="#d97706" bg="#fef3e2" foot="按规则定期计算更新" />
          <StatCard label="累计引用次数" :value="fmtNum(d.summary.ref_total)" sub="次" icon="star" color="#16a34a" bg="#e7f7ee" foot="标签被各业务应用调用" />
        </div>

        <div class="grid mt-16" style="grid-template-columns: 1fr 1fr 1.4fr" v-if="d">
          <div class="card card-pad">
            <h3 class="card-title">标签主体分布 <span class="sub">按主体</span></h3>
            <Chart :option="subjectOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">标签类型分布 <span class="sub">静态 / 动态</span></h3>
            <Chart :option="typeOption" :height="260" />
          </div>
          <div class="card card-pad">
            <h3 class="card-title">热门标签 TOP8 <span class="sub">按引用次数</span></h3>
            <Chart :option="topOption" :height="260" />
          </div>
        </div>

        <div class="card card-pad mt-16" v-if="d">
          <h3 class="card-title">标签分类目录 <span class="sub">共 {{d.cats.length}} 个分类</span></h3>
          <div class="grid grid-4">
            <div class="tile" v-for="c in d.cats" :key="c.id" @click="go('/tag/list?category_id=' + c.id)" style="cursor:pointer">
              <h4><span class="tag" :class="c.subject === '人口' ? 'tag-blue' : (c.subject === '法人' ? 'tag-cyan' : 'tag-purple')">{{c.subject}}</span><span class="ellipsis">{{c.name}}</span></h4>
              <div class="meta"><span class="muted">标签数量</span><span class="bold">{{c.tag_count}} 个</span></div>
            </div>
          </div>
        </div>
      </div>`,
  };

  // ---------------- 标签管理 ----------------
  window.Pages['TagList'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 12, keyword: '', subject: '', category_id: 0, loading: false,
        cats: [], modal: false, editing: null, saving: false,
        form: this.blank(), subjects: SUBJECTS,
        cycles: ['实时', '每日', '每周', '每月'],
      };
    },
    mounted() {
      this.category_id = Number(JS.store.route.query.category_id || 0);
      if (JS.store.route.query.keyword) this.keyword = JS.store.route.query.keyword;
      this.loadCats(); this.load();
    },
    methods: {
      fmtNum, fmtInt, fmtDate,
      blank() { return { name: '', category_id: '', subject: '人口', tag_type: '静态', share_type: '公共', rule: '', refresh_cycle: '每日', description: '', owner_dept: '省大数据管理中心' }; },
      async loadCats() { try { this.cats = await JS.api.get('/api/tag/categories'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/tag/tags', { page: this.page, page_size: this.size, keyword: this.keyword, subject: this.subject, category_id: this.category_id || '' });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      reset() { this.keyword = ''; this.subject = ''; this.category_id = 0; this.load(1); },
      openCreate() {
        this.form = this.blank();
        if (this.subject) this.form.subject = this.subject;
        const c = this.cats.find(x => x.id === this.category_id) || this.cats.find(x => x.subject === this.form.subject);
        if (c) { this.form.category_id = c.id; this.form.subject = c.subject; }
        this.editing = null; this.modal = true;
      },
      openEdit(t) {
        this.form = { name: t.name, category_id: t.category_id, subject: t.subject, tag_type: t.tag_type, share_type: t.share_type, rule: t.rule || '', refresh_cycle: t.refresh_cycle, description: t.description || '', owner_dept: t.owner_dept || '' };
        this.editing = t; this.modal = true;
      },
      onSubjectChange() {
        const c = this.cats.find(x => x.subject === this.form.subject);
        if (c) this.form.category_id = c.id;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写标签名称', 'error'); return; }
        if (!this.form.category_id) { JS.toast('请选择标签分类', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, category_id: Number(this.form.category_id) };
          if (this.editing) await JS.api.put('/api/tag/tags/' + this.editing.id, body);
          else await JS.api.post('/api/tag/tags', body);
          JS.toast(this.editing ? '已保存' : '标签已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async remove(t) {
        if (!window.confirm('确定删除标签“' + t.name + '”吗？')) return;
        try { await JS.api.del('/api/tag/tags/' + t.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">标签画像 / <b>标签管理</b></div>
            <h2>标签管理</h2>
            <p>管理面向人口、法人、事项三大主体的标签，支持标签规则配置、共享属性与刷新周期设置</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新增标签</button></div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索标签名称 / 描述" @keyup.enter="load(1)" />
            <select class="select" v-model="subject" @change="load(1)">
              <option value="">主体（全部）</option>
              <option v-for="s in subjects" :key="s" :value="s">{{s}}</option>
            </select>
            <select class="select" v-model="category_id" @change="load(1)">
              <option :value="0">分类（全部）</option>
              <option v-for="c in cats" :key="c.id" :value="c.id">{{c.name}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 个标签</span>
          </div>
          <div class="card-pad">
            <div class="tile-grid" v-if="rows.length">
              <div class="tile" v-for="t in rows" :key="t.id" style="cursor:default">
                <h4>
                  <span class="tag" :class="t.subject === '人口' ? 'tag-blue' : (t.subject === '法人' ? 'tag-cyan' : 'tag-purple')">{{t.subject}}</span>
                  <span class="grow ellipsis">{{t.name}}</span>
                  <span class="muted small">★ {{t.star}}</span>
                </h4>
                <p>{{t.description || '暂无标签说明'}}</p>
                <div class="pill-list" style="margin-bottom:10px">
                  <span class="tag tag-gray">{{t.category_name}}</span>
                  <span class="tag" :class="t.tag_type === '动态' ? 'tag-orange' : 'tag-green'">{{t.tag_type}}</span>
                  <span class="tag" :class="t.share_type === '公共' ? 'tag-blue' : 'tag-gray'">{{t.share_type}}</span>
                  <span class="tag tag-gray">{{t.refresh_cycle}}</span>
                </div>
                <div class="meta">
                  <span class="muted">引用 {{t.ref_count}} · 浏览 {{fmtInt(t.view_count)}}</span>
                  <span>
                    <button class="link-btn" @click="openEdit(t)">编辑</button>
                    <button class="link-btn danger" @click="remove(t)">删除</button>
                  </span>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无标签'}}</div>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑标签' : '新增标签')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item"><label>标签名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="请输入标签名称" /></div>
            <div class="form-item">
              <label>所属主体</label>
              <select class="select" v-model="form.subject" @change="onSubjectChange"><option v-for="s in subjects" :key="s" :value="s">{{s}}</option></select>
            </div>
            <div class="form-item">
              <label>标签分类<span class="req">*</span></label>
              <select class="select" v-model="form.category_id">
                <option value="">请选择标签分类</option>
                <option v-for="c in cats.filter(x => x.subject === form.subject)" :key="c.id" :value="c.id">{{c.name}}</option>
              </select>
            </div>
            <div class="form-item"><label>标签类型</label><select class="select" v-model="form.tag_type"><option value="静态">静态标签</option><option value="动态">动态标签</option></select></div>
            <div class="form-item"><label>共享属性</label><select class="select" v-model="form.share_type"><option value="公共">公共标签</option><option value="私有">私有标签</option></select></div>
            <div class="form-item"><label>刷新周期</label><select class="select" v-model="form.refresh_cycle"><option v-for="c in cycles" :key="c" :value="c">{{c}}</option></select></div>
            <div class="form-item"><label>归口部门</label><input class="input" v-model="form.owner_dept" /></div>
            <div class="form-item full"><label>标签说明</label><textarea class="textarea" v-model="form.description" placeholder="请描述标签业务含义与适用范围"></textarea></div>
            <div class="form-item full"><label>标签规则</label><textarea class="textarea" v-model="form.rule" placeholder="如：根据人口主题库户籍字段计算得出"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 标签分类 ----------------
  window.Pages['TagCategories'] = makeCrud({
    title: '标签分类', desc: '维护标签分类目录，按人口、法人、事项三大主体对标签进行归类管理',
    entity: '标签分类', api: '/api/tag/categories', createText: '新增分类', pageSize: 20, search: false,
    columns: [
      { key: 'name', label: '分类名称', type: 'strong' },
      { key: 'code', label: '分类编码' },
      { key: 'subject', label: '所属主体', type: 'tagtext', color: 'blue', width: '90px' },
      { key: 'parent_id', label: '上级分类', map: { 0: '顶级分类' } },
      { key: 'sort', label: '排序', type: 'num' },
      { key: 'tag_count', label: '标签数', type: 'num' },
    ],
    formFields: [
      { key: 'name', label: '分类名称', required: true },
      { key: 'code', label: '分类编码', placeholder: '留空自动生成' },
      { key: 'subject', label: '所属主体', type: 'select', options: SUBJECTS.map(v => ({ value: v, label: v })), default: '人口' },
      { key: 'parent_id', label: '上级分类ID', type: 'number', default: 0, hint: '0 表示顶级分类' },
      { key: 'sort', label: '排序号', type: 'number', default: 0 },
    ],
  });

  // ---------------- 画像管理 ----------------
  window.Pages['TagPortraits'] = {
    components: { Modal },
    data() {
      return {
        rows: [], keyword: '', subject: '', loading: false, modal: false, editing: null, saving: false,
        form: { name: '', subject: '人口', tag_ids: '', description: '', color: '#2563eb' },
        subjects: SUBJECTS, colors: ['#2563eb', '#0e9fb5', '#7c3aed', '#d97706', '#16a34a', '#dc2626', '#0891b2', '#4f46e5'],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtDate, fmtInt,
      async load() {
        this.loading = true;
        try { this.rows = await JS.api.get('/api/tag/portraits', { keyword: this.keyword, subject: this.subject }); } catch (e) {} finally { this.loading = false; }
      },
      openCreate() { this.form = { name: '', subject: this.subject || '人口', tag_ids: '', description: '', color: '#2563eb' }; this.editing = null; this.modal = true; },
      openEdit(p) {
        this.form = { name: p.name, subject: p.subject, tag_ids: p.tag_ids || '', description: p.description || '', color: p.color || '#2563eb' };
        this.editing = p; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写画像名称', 'error'); return; }
        this.saving = true;
        try {
          if (this.editing) await JS.api.put('/api/tag/portraits/' + this.editing.id, this.form);
          else await JS.api.post('/api/tag/portraits', this.form);
          JS.toast(this.editing ? '已保存' : '画像已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async remove(p) {
        if (!window.confirm('确定删除画像“' + p.name + '”吗？')) return;
        try { await JS.api.del('/api/tag/portraits/' + p.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
      coverStyle(p) { return { background: 'linear-gradient(120deg, ' + (p.color || '#2563eb') + ', #60a5fa)' }; },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">标签画像 / <b>画像管理</b></div>
            <h2>画像管理</h2>
            <p>基于标签组合构建面向典型人群、企业的画像模型，支撑精准服务与决策分析</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新建画像</button></div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索画像名称 / 描述" @keyup.enter="load" />
            <select class="select" v-model="subject" @change="load">
              <option value="">主体（全部）</option>
              <option v-for="s in subjects" :key="s" :value="s">{{s}}</option>
            </select>
            <button class="btn btn-primary" @click="load">查询</button>
            <button class="btn" @click="keyword=''; subject=''; load()">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{rows.length}} 个画像</span>
          </div>
          <div class="card-pad">
            <div class="tile-grid" v-if="rows.length">
              <div class="tile" v-for="p in rows" :key="p.id" style="cursor:default">
                <div class="portrait-cover" :style="coverStyle(p)"><span style="position:relative;z-index:1">{{p.name}}</span></div>
                <p style="min-height:44px">{{p.description || '暂无画像说明'}}</p>
                <div class="pill-list" style="margin-bottom:10px">
                  <span class="tag" :class="p.subject === '人口' ? 'tag-blue' : (p.subject === '法人' ? 'tag-cyan' : 'tag-purple')">{{p.subject}}</span>
                  <span class="tag tag-gray" v-for="t in p.tags" :key="t.id">{{t.name}}</span>
                </div>
                <div class="meta">
                  <span class="muted">覆盖对象 {{fmtInt(p.user_count)}} 个 · {{fmtDate(p.updated_at)}}</span>
                  <span>
                    <button class="link-btn" @click="openEdit(p)">编辑</button>
                    <button class="link-btn danger" @click="remove(p)">删除</button>
                  </span>
                </div>
              </div>
            </div>
            <div v-else class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无画像'}}</div>
          </div>
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑画像' : '新建画像')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item"><label>画像名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="如：常住老年人口画像" /></div>
            <div class="form-item"><label>所属主体</label><select class="select" v-model="form.subject"><option v-for="s in subjects" :key="s" :value="s">{{s}}</option></select></div>
            <div class="form-item">
              <label>封面颜色</label>
              <div class="flex">
                <span v-for="c in colors" :key="c" :style="{width:'22px',height:'22px',borderRadius:'6px',background:c,cursor:'pointer',outline: form.color === c ? '2px solid #1c2434' : 'none', outlineOffset:'2px'}" @click="form.color = c"></span>
              </div>
            </div>
            <div class="form-item full"><label>组合标签 ID</label><input class="input" v-model="form.tag_ids" placeholder="多个标签 ID 用英文逗号分隔，如：1,3,5,8" /><span class="form-hint">可到“标签管理”中查看标签，演示环境支持填写标签 ID 组合</span></div>
            <div class="form-item full"><label>画像说明</label><textarea class="textarea" v-model="form.description" placeholder="请描述画像的典型特征与应用场景"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };
})();
