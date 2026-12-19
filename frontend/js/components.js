/* ===== 通用组件与 CRUD 页面工厂 ===== */
(function () {
  const { fmtNum, fmtInt, fmtDate, fmtTime, st, iconSvg, api, toast, store } = JS;

  const Chart = {
    props: { option: { type: Object, required: true }, height: { type: [Number, String], default: 280 } },
    template: `<div ref="el" class="chart" :style="{height: (typeof height==='number'? height+'px' : height)}"></div>`,
    data() { return { chart: null }; },
    mounted() {
      this.chart = echarts.init(this.$refs.el);
      this.chart.setOption(this.option, true);
      this._ro = new ResizeObserver(() => { this.chart && this.chart.resize(); });
      this._ro.observe(this.$refs.el);
    },
    watch: { option: { deep: true, handler(v) { this.chart && this.chart.setOption(v, true); } } },
    beforeUnmount() { this._ro && this._ro.disconnect(); this.chart && this.chart.dispose(); },
  };

  const Modal = {
    props: { title: String, size: { type: String, default: '' } },
    emits: ['close'],
    template: `
      <div class="modal-mask" @mousedown.self="$emit('close')">
        <div class="modal" :class="size">
          <div class="modal-head"><h3>{{title}}</h3><button class="modal-close" @click="$emit('close')">✕</button></div>
          <div class="modal-body"><slot></slot></div>
          <div class="modal-foot"><slot name="foot"><button class="btn" @click="$emit('close')">关闭</button></slot></div>
        </div>
      </div>`,
  };

  const Pager = {
    props: { page: Number, total: Number, size: { type: Number, default: 10 } },
    emits: ['change'],
    computed: {
      pages() {
        const n = Math.max(1, Math.ceil(this.total / this.size));
        let s = Math.max(1, this.page - 2), e = Math.min(n, s + 4);
        s = Math.max(1, e - 4);
        const arr = []; for (let i = s; i <= e; i++) arr.push(i);
        return { arr, n };
      },
    },
    template: `
      <div class="pager" v-if="total > 0">
        <span>共 {{total}} 条记录，第 {{page}} / {{pages.n}} 页</span>
        <div class="pages">
          <button :disabled="page<=1" @click="$emit('change', page-1)">上一页</button>
          <button v-for="p in pages.arr" :key="p" :class="{active:p===page}" @click="$emit('change', p)">{{p}}</button>
          <button :disabled="page>=pages.n" @click="$emit('change', page+1)">下一页</button>
        </div>
      </div>`,
  };

  const StatusTag = {
    props: { group: String, value: String },
    computed: { info() { return st(this.group, this.value); } },
    template: `<span class="tag" :class="'tag-'+info[1]">{{info[0]}}</span>`,
  };

  const StatCard = {
    props: { label: String, value: [String, Number], sub: String, foot: String, icon: String, color: { type: String, default: '#1b5fdc' }, bg: { type: String, default: '#e8f0fe' } },
    template: `
      <div class="stat-card">
        <div class="label">{{label}}</div>
        <div class="value">{{value}}<small v-if="sub">{{sub}}</small></div>
        <div class="foot" v-if="foot"><span v-html="foot"></span></div>
        <div class="ico-bg" :style="{background: bg, color: color}" v-html="iconHtml"></div>
      </div>`,
    computed: { iconHtml() { return iconSvg(this.icon || 'grid', 19); } },
  };

  // ================= CRUD 页面工厂 =================
  function makeCrud(cfg) {
    const ctx = () => ({ reload: null, openEdit: null, openCreate: null, api, toast, confirm: (m) => window.confirm(m), user: store.user, cfg, store });
    const comp = {
      data() {
        return {
          cfg, rows: [], total: 0, page: 1, size: cfg.pageSize || 10, keyword: '', filterVals: {}, loading: false,
          modal: false, editing: null, form: {}, saving: false, opt: {},
        };
      },
      created() {
        (cfg.filters || []).forEach(f => { this.filterVals[f.key] = ''; });
        this.reload(1);
        (cfg.formFields || []).forEach(f => {
          if (f.optionsLoader) f.optionsLoader().then(list => { this.opt[f.key] = list || []; }).catch(() => { this.opt[f.key] = []; });
        });
      },
      methods: {
        fmtNum, fmtInt, fmtDate, fmtTime, st, iconSvg,
        optionsOf(f) {
          if (f.optionsLoader) return this.opt[f.key] || [];
          return (typeof f.options === 'function' ? f.options() : f.options) || [];
        },
        async reload(p) {
          if (p) this.page = p;
          this.loading = true;
          try {
            const params = { page: this.page, page_size: this.size, ...(this.filterVals || {}) };
            if (this.keyword) params.keyword = this.keyword;
            if (cfg.params) Object.assign(params, typeof cfg.params === 'function' ? cfg.params() : cfg.params);
            const data = await api.get(cfg.api, params);
            if (Array.isArray(data)) { this.rows = data; this.total = data.length; }
            else { this.rows = (data && data.list) || []; this.total = (data && data.total) || 0; }
          } finally { this.loading = false; }
        },
        reset() { this.keyword = ''; Object.keys(this.filterVals).forEach(k => this.filterVals[k] = ''); this.reload(1); },
        openCreate() {
          const f = {};
          (cfg.formFields || []).forEach(x => { f[x.key] = x.default !== undefined ? (typeof x.default === 'function' ? x.default() : x.default) : (x.type === 'number' ? 0 : ''); });
          this.form = f; this.editing = null; this.modal = true;
        },
        openEdit(row) {
          const f = {};
          (cfg.formFields || []).forEach(x => { f[x.key] = row[x.key] !== undefined && row[x.key] !== null ? row[x.key] : ''; });
          this.form = f; this.editing = row; this.modal = true;
        },
        async save() {
          for (const f of cfg.formFields || []) {
            if (f.required && (this.form[f.key] === '' || this.form[f.key] === null || this.form[f.key] === undefined)) { toast('请填写：' + f.label, 'error'); return; }
          }
          this.saving = true;
          try {
            let data = { ...this.form };
            (cfg.formFields || []).forEach(f => { if (f.type === 'number') data[f.key] = Number(data[f.key] || 0); });
            if (cfg.transform) data = cfg.transform(data, this.editing) || data;
            if (this.editing) await api.put(cfg.api + '/' + this.editing.id, data);
            else await api.post(cfg.api, data);
            toast(this.editing ? '保存成功' : (cfg.createSuccess || '创建成功'));
            this.modal = false;
            await this.reload();
          } catch (e) { /* toast 已提示 */ } finally { this.saving = false; }
        },
        async remove(row) {
          if (!window.confirm('确定删除该记录吗？此操作不可恢复。')) return;
          try { await api.del(cfg.api + '/' + row.id); toast('已删除'); await this.reload(); } catch (e) {}
        },
        runAction(a, row) {
          const c = ctx(); c.reload = () => this.reload(); c.openEdit = (r) => this.openEdit(r); c.openCreate = () => this.openCreate(); c.page = this;
          a.handler(row, c);
        },
        cellText(c, row) {
          let v = row[c.key];
          if (c.map) v = c.map[v] !== undefined ? c.map[v] : v;
          if (v === null || v === undefined || v === '') return '—';
          if (c.type === 'num') return fmtInt(v) + (c.unit || '');
          if (c.type === 'numf') return fmtNum(v) + (c.unit || '');
          if (c.type === 'date') return fmtDate(v);
          if (c.type === 'time') return fmtTime(v);
          if (c.type === 'pct') return Number(v).toFixed(1) + '%';
          return v;
        },
      },
      template: `
        <div>
          <div class="page-head">
            <div><h2>{{cfg.title}}</h2><p v-if="cfg.desc">{{cfg.desc}}</p></div>
            <div class="actions">
              <button v-for="b in cfg.toolbar || []" :key="b.label" class="btn" :class="b.cls || ''" @click="b.handler({reload: () => reload(), api, toast, confirm: window.confirm, user: $root.user, store})">{{b.label}}</button>
              <button v-if="cfg.canCreate !== false" class="btn btn-primary" @click="openCreate">＋ {{cfg.createText || '新增'}}</button>
            </div>
          </div>
          <div class="card">
            <div class="filter-bar" v-if="cfg.search !== false || (cfg.filters && cfg.filters.length)">
              <input v-if="cfg.search !== false" class="input search-input" v-model="keyword" :placeholder="cfg.searchPlaceholder || '请输入关键字搜索'" @keyup.enter="reload(1)" />
              <select class="select" v-for="f in cfg.filters || []" :key="f.key" v-model="filterVals[f.key]" @change="reload(1)">
                <option value="">{{f.label}}（全部）</option>
                <option v-for="o in f.options" :key="o.value" :value="o.value">{{o.label}}</option>
              </select>
              <button class="btn btn-primary" @click="reload(1)">查询</button>
              <button class="btn" @click="reset">重置</button>
              <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
            </div>
            <div class="table-wrap">
              <table class="data">
                <thead><tr>
                  <th v-for="c in cfg.columns" :key="c.key" :style="{width:c.width || 'auto'}">{{c.label}}</th>
                  <th v-if="cfg.actions || cfg.canEdit || cfg.canDelete" style="width:1%">操作</th>
                </tr></thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.id">
                    <td v-for="c in cfg.columns" :key="c.key" :class="c.cls || ''">
                      <span v-if="c.tag" class="tag" :class="'tag-'+st(c.tag, row[c.key])[1]">{{st(c.tag, row[c.key])[0]}}</span>
                      <span v-else-if="c.type === 'progress'">
                        <div class="flex"><div class="progress grow" :class="{green: row[c.key] >= 100}"><i :style="{width: Math.min(100, row[c.key]) + '%'}"></i></div><span class="small muted">{{row[c.key]}}%</span></div>
                      </span>
                      <span v-else-if="c.type === 'tagtext'" class="tag" :class="'tag-'+(c.color || 'blue')">{{c.map ? (c.map[row[c.key]] !== undefined ? c.map[row[c.key]] : row[c.key]) : row[c.key]}}</span>
                      <span v-else-if="c.type === 'strong'" class="bold">{{cellText(c, row)}}</span>
                      <span v-else-if="c.html" v-html="c.html(row)"></span>
                      <span v-else>{{cellText(c, row)}}</span>
                    </td>
                    <td class="ops" v-if="cfg.actions || cfg.canEdit || cfg.canDelete">
                      <template v-for="a in cfg.actions || []" :key="a.label">
                        <button v-if="!a.show || a.show(row)" class="link-btn" :class="a.cls || ''" @click="runAction(a, row)">{{a.label}}</button>
                      </template>
                      <button v-if="cfg.canEdit !== false" class="link-btn" @click="openEdit(row)">编辑</button>
                      <button v-if="cfg.canDelete !== false" class="link-btn danger" @click="remove(row)">删除</button>
                    </td>
                  </tr>
                  <tr v-if="!rows.length"><td :colspan="cfg.columns.length + 1"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : (cfg.emptyText || '暂无数据')}}</div></td></tr>
                </tbody>
              </table>
            </div>
            <Pager :page="page" :total="total" :size="size" @change="reload" />
          </div>

          <Modal v-if="modal" :title="(editing ? '编辑' : (cfg.createText || '新增')) + (cfg.entity || '')" @close="modal = false">
            <div class="form-grid">
              <div class="form-item" v-for="f in cfg.formFields" :key="f.key" :class="{full: f.full || f.type === 'textarea'}">
                <label>{{f.label}}<span v-if="f.required" class="req">*</span></label>
                <select v-if="f.type === 'select'" class="select" v-model="form[f.key]">
                  <option value="">请选择</option>
                  <option v-for="o in optionsOf(f)" :key="o.value" :value="o.value">{{o.label}}</option>
                </select>
                <textarea v-else-if="f.type === 'textarea'" class="textarea" v-model="form[f.key]" :placeholder="f.placeholder || ''"></textarea>
                <input v-else class="input" :type="f.type === 'number' ? 'number' : (f.type === 'date' ? 'date' : 'text')" v-model="form[f.key]" :placeholder="f.placeholder || ''" />
                <span class="form-hint" v-if="f.hint">{{f.hint}}</span>
              </div>
            </div>
            <template #foot>
              <button class="btn" @click="modal = false">取消</button>
              <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
            </template>
          </Modal>
        </div>`,
    };
    return comp;
  }

  window.Components = { Chart, Modal, Pager, StatusTag, StatCard };
  window.makeCrud = makeCrud;
})();
