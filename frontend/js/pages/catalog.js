/* ===== 数据资源目录系统：目录编制、审核发布、上线管理、目录分类 ===== */
(function () {
  const { Modal, Pager } = Components;
  const { fmtDate, fmtTime, fmtNum, fmtInt, st } = JS;

  const SHARE_TYPES = ['无条件共享', '有条件共享', '不予共享'];
  const OPEN_TYPES = ['无条件开放', '有条件开放', '不予开放'];
  const CYCLES = ['实时', '每日', '每周', '每月', '每季度', '每半年', '每年'];

  window.Pages['CatalogList'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, counts: {}, page: 1, size: 10, keyword: '', status: '', cat_type: '', loading: false,
        cats: [], orgs: [],
        detail: null, modal: false, editing: null, saving: false,
        form: this.blank(),
        tabs: [['', '全部'], ['draft', '草稿'], ['pending', '待审核'], ['published', '已发布'], ['online', '已上线'], ['offline', '已下线'], ['rejected', '已退回']],
        shareTypes: SHARE_TYPES, openTypes: OPEN_TYPES, cycles: CYCLES,
      };
    },
    computed: {
      isCenter() { return ['admin', 'center_auditor'].includes(this.$root.user?.role_code); },
      totalCount() { return Object.values(this.counts).reduce((a, b) => a + b, 0); },
    },
    mounted() {
      if (JS.store.route.query.keyword) this.keyword = JS.store.route.query.keyword;
      this.loadMeta(); this.load();
    },
    methods: {
      fmtDate, fmtTime, fmtNum, fmtInt, st,
      blank() {
        return { name: '', category_id: '', dept_name: '', share_type: '有条件共享', open_type: '有条件开放', update_cycle: '每月', description: '', item_count: 0, owner: '' };
      },
      async loadMeta() {
        try {
          const [cats, orgs] = await Promise.all([JS.api.get('/api/catalog/categories'), JS.api.get('/api/system/orgs')]);
          this.cats = cats || [];
          this.orgs = (orgs || []).filter(o => o.org_type !== '大数据中心');
        } catch (e) {}
      },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/catalog/items', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status, cat_type: this.cat_type });
          this.rows = d.list; this.total = d.total; this.counts = d.counts || {};
        } finally { this.loading = false; }
      },
      setTab(s) { this.status = s; this.load(1); },
      reset() { this.keyword = ''; this.status = ''; this.cat_type = ''; this.load(1); },
      async openDetail(row) {
        try { this.detail = await JS.api.get('/api/catalog/items/' + row.id); } catch (e) {}
      },
      openCreate() { this.form = this.blank(); this.form.owner = this.$root.user?.real_name || ''; this.editing = null; this.modal = true; },
      openEdit(row) {
        this.form = { name: row.name, category_id: row.category_id, dept_name: row.dept_name, share_type: row.share_type, open_type: row.open_type, update_cycle: row.update_cycle, description: row.description || '', item_count: row.item_count || 0, owner: row.owner || '' };
        this.editing = row; this.modal = true;
      },
      async save() {
        if (!this.form.name.trim()) { JS.toast('请填写目录名称', 'error'); return; }
        if (!this.form.category_id) { JS.toast('请选择目录分类', 'error'); return; }
        if (!this.form.dept_name) { JS.toast('请选择责任部门', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, category_id: Number(this.form.category_id), item_count: Number(this.form.item_count || 0) };
          if (this.editing) await JS.api.put('/api/catalog/items/' + this.editing.id, body);
          else await JS.api.post('/api/catalog/items', body);
          JS.toast(this.editing ? '已保存' : '目录草稿已创建');
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async act(row, action, label) {
        if (!window.confirm('确定对目录“' + row.name + '”执行【' + label + '】操作吗？')) return;
        try { await JS.api.post('/api/catalog/items/' + row.id + '/' + action); JS.toast(label + '成功'); this.load(); } catch (e) {}
      },
      async remove(row) {
        if (!window.confirm('确定删除草稿目录“' + row.name + '”吗？')) return;
        try { await JS.api.del('/api/catalog/items/' + row.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
      catName(id) { const c = this.cats.find(x => x.id === id); return c ? c.name : '—'; },
      steps(row) {
        const order = ['draft', 'pending', 'published', 'online'];
        const cur = row.status === 'offline' ? 3 : (row.status === 'rejected' ? 1 : order.indexOf(row.status));
        return order.map((k, i) => ({ name: st('catalog', k)[0], cls: i < cur ? 'done' : (i === cur ? 'active' : '') }));
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">目录与共享 / <b>资源目录管理</b></div>
            <h2>资源目录管理</h2>
            <p>政务信息资源目录编制、审核、发布与上线全流程管理，支持按目录类型与状态筛选</p>
          </div>
          <div class="actions">
            <button class="btn btn-primary" @click="openCreate">＋ 新增目录</button>
          </div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="setTab(t[0])">
              {{t[1]}}<span class="cnt">{{t[0] === '' ? totalCount : (counts[t[0]] || 0)}}</span>
            </div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索目录名称 / 编码 / 部门" @keyup.enter="load(1)" />
            <select class="select" v-model="cat_type" @change="load(1)">
              <option value="">目录类型（全部）</option>
              <option value="基础目录">基础目录</option>
              <option value="主题目录">主题目录</option>
              <option value="部门目录">部门目录</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:150px">目录编码</th><th>目录名称</th><th style="width:110px">目录分类</th><th style="width:150px">责任部门</th>
                <th style="width:110px">共享类型</th><th style="width:80px">更新周期</th><th style="width:100px">数据量</th><th style="width:90px">状态</th><th style="width:210px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="row in rows" :key="row.id">
                  <td class="muted" style="font-family:Consolas,monospace;font-size:12px">{{row.code}}</td>
                  <td><a href="javascript:;" class="bold" @click="openDetail(row)">{{row.name}}</a></td>
                  <td><span class="tag tag-gray">{{row.category_name}}</span></td>
                  <td>{{row.dept_name}}</td>
                  <td><span class="tag" :class="row.share_type === '无条件共享' ? 'tag-green' : (row.share_type === '不予共享' ? 'tag-gray' : 'tag-blue')">{{row.share_type}}</span></td>
                  <td class="muted">{{row.update_cycle}}</td>
                  <td class="muted">{{fmtNum(row.data_count)}}</td>
                  <td><span class="tag" :class="'tag-' + st('catalog', row.status)[1]">{{st('catalog', row.status)[0]}}</span></td>
                  <td class="ops">
                    <button class="link-btn" @click="openDetail(row)">详情</button>
                    <button v-if="row.status === 'draft' || row.status === 'rejected'" class="link-btn ok" @click="act(row, 'submit', '提交审核')">提交</button>
                    <template v-if="row.status === 'pending' && isCenter">
                      <button class="link-btn ok" @click="act(row, 'approve', '审核通过')">通过</button>
                      <button class="link-btn danger" @click="act(row, 'reject', '退回')">退回</button>
                    </template>
                    <button v-if="row.status === 'published' || row.status === 'offline'" class="link-btn ok" @click="act(row, 'online', '上线')">上线</button>
                    <button v-if="row.status === 'online'" class="link-btn warn" @click="act(row, 'offline', '下线')">下线</button>
                    <button v-if="row.status !== 'online' && row.status !== 'offline'" class="link-btn" @click="openEdit(row)">编辑</button>
                    <button v-if="row.status === 'draft'" class="link-btn danger" @click="remove(row)">删除</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="9"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无目录数据'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="detail.name" size="wide" @close="detail = null">
          <div class="steps">
            <template v-for="(s, i) in steps(detail)" :key="i">
              <div class="step" :class="s.cls"><span class="n">{{i + 1}}</span>{{s.name}}</div>
              <span class="line" v-if="i < 3"></span>
            </template>
          </div>
          <div class="desc-grid">
            <div class="desc-item"><div class="k">目录编码</div><div class="v">{{detail.code}}</div></div>
            <div class="desc-item"><div class="k">目录分类</div><div class="v">{{detail.category_name}}（{{detail.cat_type}}）</div></div>
            <div class="desc-item"><div class="k">责任部门</div><div class="v">{{detail.dept_name}}</div></div>
            <div class="desc-item"><div class="k">共享类型</div><div class="v">{{detail.share_type}}</div></div>
            <div class="desc-item"><div class="k">开放类型</div><div class="v">{{detail.open_type}}</div></div>
            <div class="desc-item"><div class="k">更新周期</div><div class="v">{{detail.update_cycle}}</div></div>
            <div class="desc-item"><div class="k">信息项数量</div><div class="v">{{detail.item_count}} 项</div></div>
            <div class="desc-item"><div class="k">数据量</div><div class="v">{{fmtNum(detail.data_count)}} 条</div></div>
            <div class="desc-item"><div class="k">目录负责人</div><div class="v">{{detail.owner || '—'}}</div></div>
            <div class="desc-item"><div class="k">版本</div><div class="v">{{detail.version}}</div></div>
            <div class="desc-item"><div class="k">发布时间</div><div class="v">{{fmtTime(detail.published_at)}}</div></div>
            <div class="desc-item"><div class="k">创建时间</div><div class="v">{{fmtTime(detail.created_at)}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">目录描述</div><div class="v">{{detail.description || '暂无描述'}}</div></div>
          </div>
          <h4 style="margin:18px 0 8px;font-size:14px">挂接资源（{{detail.resources ? detail.resources.length : 0}}）</h4>
          <div class="table-wrap" style="border:1px solid var(--border);border-radius:8px">
            <table class="data">
              <thead><tr><th>资源名称</th><th style="width:80px">类型</th><th style="width:90px">格式</th><th style="width:110px">数据量</th><th style="width:90px">状态</th></tr></thead>
              <tbody>
                <tr v-for="r in detail.resources || []" :key="r.id">
                  <td>{{r.name}}</td><td><span class="tag tag-blue">{{r.res_type}}</span></td><td class="muted">{{r.format}}</td><td class="muted">{{fmtNum(r.data_count)}}</td><td><span class="tag tag-green">在线</span></td>
                </tr>
                <tr v-if="!(detail.resources || []).length"><td colspan="5"><div class="empty" style="padding:18px">目录尚未挂接资源，上线时将自动挂接默认库表资源</div></td></tr>
              </tbody>
            </table>
          </div>
        </Modal>

        <Modal v-if="modal" :title="(editing ? '编辑目录' : '新增资源目录')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>目录名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="请输入目录名称" /></div>
            <div class="form-item">
              <label>目录分类<span class="req">*</span></label>
              <select class="select" v-model="form.category_id">
                <option value="">请选择目录分类</option>
                <option v-for="c in cats" :key="c.id" :value="c.id">{{c.cat_type}} · {{c.name}}</option>
              </select>
            </div>
            <div class="form-item">
              <label>责任部门<span class="req">*</span></label>
              <select class="select" v-model="form.dept_name">
                <option value="">请选择责任部门</option>
                <option v-for="o in orgs" :key="o.id" :value="o.name">{{o.name}}</option>
              </select>
            </div>
            <div class="form-item">
              <label>共享类型</label>
              <select class="select" v-model="form.share_type"><option v-for="t in shareTypes" :key="t" :value="t">{{t}}</option></select>
            </div>
            <div class="form-item">
              <label>开放类型</label>
              <select class="select" v-model="form.open_type"><option v-for="t in openTypes" :key="t" :value="t">{{t}}</option></select>
            </div>
            <div class="form-item">
              <label>更新周期</label>
              <select class="select" v-model="form.update_cycle"><option v-for="t in cycles" :key="t" :value="t">{{t}}</option></select>
            </div>
            <div class="form-item">
              <label>信息项数量</label>
              <input class="input" type="number" v-model="form.item_count" min="0" />
            </div>
            <div class="form-item">
              <label>目录负责人</label>
              <input class="input" v-model="form.owner" placeholder="默认当前用户" />
            </div>
            <div class="form-item full"><label>目录描述</label><textarea class="textarea" v-model="form.description" placeholder="请描述目录内容、数据范围与业务含义"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  window.Pages['CatalogCategories'] = makeCrud({
    title: '目录分类', desc: '维护政务信息资源目录分类体系，包括基础目录、主题目录与部门目录',
    entity: '目录分类', api: '/api/catalog/categories', createText: '新增分类', pageSize: 20,
    search: false,
    columns: [
      { key: 'name', label: '分类名称', type: 'strong' },
      { key: 'code', label: '分类编码' },
      { key: 'cat_type', label: '目录类型', type: 'tagtext', color: 'blue' },
      { key: 'parent_id', label: '上级分类', map: { 0: '顶级分类' } },
      { key: 'sort', label: '排序', type: 'num' },
      { key: 'catalog_count', label: '目录数', type: 'num' },
      { key: 'online_count', label: '已上线', type: 'num' },
    ],
    formFields: [
      { key: 'name', label: '分类名称', required: true },
      { key: 'code', label: '分类编码', placeholder: '留空自动生成' },
      { key: 'cat_type', label: '目录类型', type: 'select', options: ['基础目录', '主题目录', '部门目录'].map(v => ({ value: v, label: v })), default: '主题目录' },
      { key: 'parent_id', label: '上级分类ID', type: 'number', default: 0, hint: '0 表示顶级分类' },
      { key: 'sort', label: '排序号', type: 'number', default: 0 },
    ],
  });
})();
