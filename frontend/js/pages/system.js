/* ===== 统一用户管理系统：用户管理、组织机构、角色权限、应用管理 ===== */
(function () {
  const { Modal, Pager } = Components;
  const { fmtDate, fmtTime, st } = JS;

  const ROLE_OPTIONS = [
    { value: 'admin', label: '中心管理员' }, { value: 'center_auditor', label: '中心审核员' },
    { value: 'dept_admin', label: '部门管理员' }, { value: 'dept_operator', label: '部门操作员' }, { value: 'sys_admin', label: '系统管理员' },
  ];

  window.Pages['SysUsers'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', org_id: 0, role_code: '', status: '', loading: false,
        orgs: [], modal: false, editing: null, saving: false,
        form: { username: '', real_name: '', org_id: '', post: '', phone: '', email: '', role_code: 'dept_operator', password: '' },
        roles: ROLE_OPTIONS,
      };
    },
    mounted() { this.loadOrgs(); this.load(); },
    methods: {
      fmtTime, st,
      async loadOrgs() { try { this.orgs = await JS.api.get('/api/system/orgs'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/system/users', { page: this.page, page_size: this.size, keyword: this.keyword, org_id: this.org_id || '', role_code: this.role_code, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      reset() { this.keyword = ''; this.org_id = 0; this.role_code = ''; this.status = ''; this.load(1); },
      openCreate() {
        this.form = { username: '', real_name: '', org_id: '', post: '', phone: '', email: '', role_code: 'dept_operator', password: '' };
        this.editing = null; this.modal = true;
      },
      openEdit(u) {
        this.form = { username: u.username, real_name: u.real_name, org_id: u.org_id, post: u.post || '', phone: u.phone || '', email: u.email || '', role_code: u.role_code, password: '' };
        this.editing = u; this.modal = true;
      },
      async save() {
        if (!this.form.username.trim()) { JS.toast('请填写登录账号', 'error'); return; }
        if (!this.form.real_name.trim()) { JS.toast('请填写姓名', 'error'); return; }
        if (!this.form.org_id) { JS.toast('请选择所属机构', 'error'); return; }
        this.saving = true;
        try {
          const body = { ...this.form, org_id: Number(this.form.org_id) };
          if (this.editing) { await JS.api.put('/api/system/users/' + this.editing.id, body); JS.toast('已保存'); }
          else { const d = await JS.api.post('/api/system/users', body); JS.toast('用户已创建，初始密码：' + ((d && d.msg) ? '' : '123456')); }
          this.modal = false; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async resetPwd(u) {
        if (!window.confirm('确定将用户“' + u.real_name + '”的密码重置为 123456 吗？')) return;
        try { await JS.api.post('/api/system/users/' + u.id + '/reset-password'); JS.toast('密码已重置为 123456'); } catch (e) {}
      },
      async toggle(u) {
        if (!window.confirm('确定' + (u.status === 'active' ? '停用' : '启用') + '用户“' + u.real_name + '”吗？')) return;
        try { await JS.api.post('/api/system/users/' + u.id + '/toggle'); JS.toast('操作成功'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>用户管理</b></div>
            <h2>用户管理</h2>
            <p>平台统一用户账号管理，支持按机构、角色、状态筛选，可重置密码与启停用账号</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新增用户</button></div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索账号 / 姓名 / 手机" @keyup.enter="load(1)" />
            <select class="select" v-model="org_id" @change="load(1)">
              <option :value="0">所属机构（全部）</option>
              <option v-for="o in orgs" :key="o.id" :value="o.id">{{o.name}}</option>
            </select>
            <select class="select" v-model="role_code" @change="load(1)">
              <option value="">角色（全部）</option>
              <option v-for="r in roles" :key="r.value" :value="r.value">{{r.label}}</option>
            </select>
            <select class="select" v-model="status" @change="load(1)">
              <option value="">状态（全部）</option>
              <option value="active">正常</option>
              <option value="disabled">已停用</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 个用户</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:110px">登录账号</th><th style="width:90px">姓名</th><th>所属机构</th><th style="width:120px">岗位</th>
                <th style="width:120px">手机</th><th style="width:110px">角色</th><th style="width:80px">状态</th><th style="width:130px">最近登录</th><th style="width:170px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="u in rows" :key="u.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{u.username}}</td>
                  <td class="bold">{{u.real_name}}</td>
                  <td>{{u.org_name}}</td>
                  <td class="muted">{{u.post || '—'}}</td>
                  <td class="muted">{{u.phone || '—'}}</td>
                  <td><span class="tag tag-blue">{{u.role_name}}</span></td>
                  <td><span class="tag" :class="'tag-' + st('user', u.status)[1]">{{st('user', u.status)[0]}}</span></td>
                  <td class="muted">{{fmtTime(u.last_login)}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="openEdit(u)">编辑</button>
                    <button class="link-btn warn" @click="resetPwd(u)">重置密码</button>
                    <button v-if="u.username !== 'admin'" class="link-btn" :class="u.status === 'active' ? 'danger' : 'ok'" @click="toggle(u)">{{u.status === 'active' ? '停用' : '启用'}}</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="9"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无用户'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑用户' : '新增用户')" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item"><label>登录账号<span class="req">*</span></label><input class="input" v-model="form.username" placeholder="请输入登录账号" /></div>
            <div class="form-item"><label>姓名<span class="req">*</span></label><input class="input" v-model="form.real_name" placeholder="请输入真实姓名" /></div>
            <div class="form-item">
              <label>所属机构<span class="req">*</span></label>
              <select class="select" v-model="form.org_id">
                <option value="">请选择所属机构</option>
                <option v-for="o in orgs" :key="o.id" :value="o.id">{{o.name}}</option>
              </select>
            </div>
            <div class="form-item">
              <label>系统角色</label>
              <select class="select" v-model="form.role_code"><option v-for="r in roles" :key="r.value" :value="r.value">{{r.label}}</option></select>
            </div>
            <div class="form-item"><label>岗位 / 职务</label><input class="input" v-model="form.post" /></div>
            <div class="form-item"><label>手机号码</label><input class="input" v-model="form.phone" /></div>
            <div class="form-item"><label>电子邮箱</label><input class="input" v-model="form.email" /></div>
            <div class="form-item" v-if="!editing"><label>初始密码</label><input class="input" v-model="form.password" placeholder="留空默认 123456" /></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  window.Pages['SysOrgs'] = makeCrud({
    title: '组织机构', desc: '维护平台接入的省级部门、设区市及大数据中心组织架构',
    entity: '组织机构', api: '/api/system/orgs', createText: '新增机构', pageSize: 50,
    searchPlaceholder: '搜索机构名称 / 编码',
    filters: [
      { key: 'org_type', label: '机构类型', options: ['大数据中心', '省级部门', '设区市'].map(v => ({ value: v, label: v })) },
    ],
    columns: [
      { key: 'name', label: '机构名称', type: 'strong' },
      { key: 'code', label: '机构编码', width: '100px' },
      { key: 'org_type', label: '机构类型', type: 'tagtext', color: 'blue', width: '100px' },
      { key: 'parent_name', label: '上级机构' },
      { key: 'contact', label: '联系人', width: '100px' },
      { key: 'phone', label: '联系电话', width: '130px' },
      { key: 'user_count', label: '用户数', type: 'num', width: '80px' },
      { key: 'catalog_count', label: '目录数', type: 'num', width: '80px' },
    ],
    formFields: [
      { key: 'name', label: '机构名称', required: true },
      { key: 'code', label: '机构编码', placeholder: '留空自动生成' },
      { key: 'org_type', label: '机构类型', type: 'select', options: ['省级部门', '设区市', '大数据中心'].map(v => ({ value: v, label: v })), default: '省级部门' },
      { key: 'parent_id', label: '上级机构ID', type: 'number', default: 1, hint: '1 表示江苏省大数据管理中心' },
      { key: 'contact', label: '联系人' },
      { key: 'phone', label: '联系电话' },
      { key: 'sort', label: '排序号', type: 'number', default: 0 },
    ],
  });

  window.Pages['SysRoles'] = {
    data() { return { rows: [], loading: false }; },
    mounted() { this.load(); },
    methods: {
      async load() { this.loading = true; try { this.rows = await JS.api.get('/api/system/roles'); } catch (e) {} finally { this.loading = false; } },
      permText(p) { return { '*': '全部业务与配置权限', review: '目录/申请/供需等业务审核权限', dept: '本部门数据管理、目录编制、资源申请权限', system: '用户、角色、应用、消息、日志运维权限' }[p] || p; },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>角色权限</b></div>
            <h2>角色权限</h2>
            <p>平台预置五类业务角色，按“中心—部门—运维”分级授权，实现统一身份认证与细粒度权限控制</p>
          </div>
        </div>
        <div class="card">
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th style="width:130px">角色编码</th><th style="width:130px">角色名称</th><th>角色说明</th><th style="width:260px">权限范围</th><th style="width:100px">用户数</th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.code">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{r.code}}</td>
                  <td class="bold">{{r.name}}</td>
                  <td class="muted">{{r.description}}</td>
                  <td><span class="tag tag-blue">{{permText(r.permissions)}}</span></td>
                  <td>{{r.user_count}} 人</td>
                </tr>
                <tr v-if="!rows.length"><td colspan="5"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无角色'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <div class="card-pad" style="border-top:1px solid var(--border)">
            <p class="muted small" style="margin:0">说明：中心管理员（admin）拥有全部权限；中心审核员负责目录、资源申请、供需等审核；部门管理员可审核本部门资源申请；部门操作员负责目录编制、数据报送与资源申请；系统管理员负责统一用户、消息与日志运维。</p>
          </div>
        </div>
      </div>`,
  };

  window.Pages['SysApps'] = makeCrud({
    title: '应用管理', desc: '统一管理接入平台的各业务系统与门户应用，支持单点登录（SSO）配置',
    entity: '应用', api: '/api/system/apps', createText: '注册应用', pageSize: 30,
    searchPlaceholder: '搜索应用名称 / 编码',
    filters: [
      { key: 'category', label: '应用分类', options: ['门户', '业务系统', '支撑系统'].map(v => ({ value: v, label: v })) },
    ],
    columns: [
      { key: 'name', label: '应用名称', type: 'strong' },
      { key: 'code', label: '应用编码', width: '120px' },
      { key: 'url', label: '访问地址' },
      { key: 'category', label: '应用分类', type: 'tagtext', color: 'blue', width: '90px' },
      { key: 'sso', label: '单点登录', width: '90px', map: { 1: '已接入', 0: '未接入' } },
      { key: 'status', label: '状态', type: 'tagtext', color: 'green', width: '80px', map: { enabled: '已启用', disabled: '已停用' } },
      { key: 'created_at', label: '接入时间', type: 'date', width: '110px' },
    ],
    actions: [
      { label: '启用/停用', cls: 'warn', handler: async (row, c) => { try { await JS.api.post('/api/system/apps/' + row.id + '/toggle'); JS.toast('操作成功'); c.reload(); } catch (e) {} } },
    ],
    formFields: [
      { key: 'name', label: '应用名称', required: true },
      { key: 'code', label: '应用编码', required: true, placeholder: '如：catalog' },
      { key: 'url', label: '访问地址', placeholder: '如：/catalog' },
      { key: 'category', label: '应用分类', type: 'select', options: ['门户', '业务系统', '支撑系统'].map(v => ({ value: v, label: v })), default: '业务系统' },
      { key: 'sso', label: '单点登录', type: 'select', options: [{ value: 1, label: '已接入' }, { value: 0, label: '未接入' }], default: 1 },
      { key: 'status', label: '状态', type: 'select', options: [{ value: 'enabled', label: '已启用' }, { value: 'disabled', label: '已停用' }], default: 'enabled' },
    ],
  });
})();
