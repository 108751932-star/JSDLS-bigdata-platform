/* ===== 根应用：登录守卫、布局、侧边栏、顶栏、消息面板、路由分发 ===== */
(function () {
  const { Modal } = Components;
  const { store, api, toast, navigate, iconSvg } = JS;

  const ROUTES = {
    '/home': 'Home', '/search': 'Search', '/profile': 'Profile',
    '/portal/resources': 'PortalResources', '/open/portal': 'OpenPortal', '/share/stats': 'ShareStats',
    '/catalog/list': 'CatalogList', '/catalog/categories': 'CatalogCategories',
    '/share/approval': 'ShareApproval', '/share/my': 'ShareApproval', '/share/tasks': 'ShareTasks', '/share/objections': 'ShareObjections',
    '/collect/tasks': 'CollectTasks', '/collect/jobs': 'CollectJobs', '/collect/rules': 'CollectRules', '/collect/quality': 'CollectQuality', '/collect/stats': 'CollectStats',
    '/demand/list': 'DemandList', '/demand/stats': 'DemandStats',
    '/monitor/overview': 'MonitorOverview', '/monitor/alerts': 'MonitorAlerts', '/monitor/rules': 'MonitorRules',
    '/evaluation/overview': 'EvalOverview', '/evaluation/indicators': 'EvalIndicators', '/evaluation/models': 'EvalModels',
    '/evaluation/tasks': 'EvalTasks', '/evaluation/results': 'EvalResults', '/evaluation/appeals': 'EvalAppeals',
    '/tag/overview': 'TagOverview', '/tag/list': 'TagList', '/tag/categories': 'TagCategories', '/tag/portraits': 'TagPortraits',
    '/system/users': 'SysUsers', '/system/orgs': 'SysOrgs', '/system/roles': 'SysRoles', '/system/apps': 'SysApps',
    '/message/list': 'MessageList', '/message/config': 'MessageConfig',
    '/log/list': 'LogList', '/log/overview': 'LogOverview',
    '/portal/notices': 'Notices', '/portal/projects': 'Projects', '/portal/kb': 'Kb',
  };

  const App = {
    components: { Login: Pages['Login'], Modal },
    data() {
      return {
        store, menu: JS.MENU, routes: ROUTES, iconSvg,
        keyword: '', popMsg: false, popUser: false, msgs: [], pwdModal: false,
        pwd: { old_password: '', new_password: '', confirm: '' }, savingPwd: false,
      };
    },
    computed: {
      user() { return this.store.user; },
      logged() { return !!(this.store.token && this.store.user); },
      pageComp() { return Pages[this.routes[this.store.route.path] || 'Home'] || Pages['Home']; },
      currentLabel() {
        for (const g of this.menu) for (const it of g.items) if (it.path === this.store.route.path) return it.label;
        return '门户首页';
      },
    },
    watch: {
      'store.route.path'() { this.popMsg = false; this.popUser = false; this.refreshUnread(); },
      'store.tick'() { if (this.logged) { this.refreshMe(); this.refreshUnread(); } },
    },
    created() {
      if (this.logged) { this.refreshMe(); this.refreshUnread(); }
    },
    mounted() {
      document.addEventListener('click', (e) => {
        if (!e.target.closest('.popover') && !e.target.closest('.menu-pop') && !e.target.closest('.header-btn') && !e.target.closest('.user-chip')) {
          this.popMsg = false; this.popUser = false;
        }
      });
    },
    methods: {
      go(path, query) { navigate(path, query); },
      toggleCollapse() { this.store.collapsed = !this.store.collapsed; },
      submitSearch() {
        const q = this.keyword.trim();
        if (!q) { toast('请输入检索关键字', 'error'); return; }
        navigate('/search', { q });
      },
      async refreshMe() {
        try {
          const me = await api.get('/api/auth/me');
          this.store.user = { ...this.store.user, ...me };
          localStorage.setItem('jsdls_user', JSON.stringify(this.store.user));
        } catch (e) {}
      },
      async refreshUnread() {
        if (!this.logged) return;
        try { const d = await api.get('/api/portal/my-messages', { limit: 12 }, { silent: true }); this.msgs = d.list || []; this.store.unread = d.unread || 0; } catch (e) {}
      },
      async toggleMsg() {
        this.popUser = false; this.popMsg = !this.popMsg;
        if (this.popMsg) await this.refreshUnread();
      },
      async openMsg(m) {
        try { if (m.status === 'unread') { await api.post('/api/portal/my-messages/' + m.id + '/read'); } } catch (e) {}
        this.popMsg = false;
        await this.refreshUnread();
        if (m.biz_link) {
          const path = String(m.biz_link).replace(/^#/, '');
          const [p, qs] = path.split('?');
          const query = {};
          if (qs) new URLSearchParams(qs).forEach((v, k) => { query[k] = v; });
          navigate(p, query);
        }
      },
      async readAllMsg() {
        try { await api.post('/api/portal/my-messages/read-all'); toast('已全部标记为已读'); await this.refreshUnread(); } catch (e) {}
      },
      toggleUser() { this.popMsg = false; this.popUser = !this.popUser; },
      logout() {
        this.store.token = ''; this.store.user = null; this.store.unread = 0;
        localStorage.removeItem('jsdls_token'); localStorage.removeItem('jsdls_user');
        this.popUser = false; toast('已安全退出', 'info');
      },
      openPwd() { this.popUser = false; this.pwd = { old_password: '', new_password: '', confirm: '' }; this.pwdModal = true; },
      async submitPwd() {
        if (!this.pwd.old_password || !this.pwd.new_password) { toast('请填写原密码和新密码', 'error'); return; }
        if (this.pwd.new_password.length < 6) { toast('新密码长度不能少于 6 位', 'error'); return; }
        if (this.pwd.new_password !== this.pwd.confirm) { toast('两次输入的新密码不一致', 'error'); return; }
        this.savingPwd = true;
        try {
          await api.post('/api/auth/change-password', { old_password: this.pwd.old_password, new_password: this.pwd.new_password });
          toast('密码修改成功，请重新登录');
          this.pwdModal = false;
          setTimeout(() => this.logout(), 800);
        } catch (e) {} finally { this.savingPwd = false; }
      },
      msgTime(s) { return s ? String(s).slice(5, 16) : ''; },
    },
    template: `
      <div v-if="logged">
        <div class="layout">
          <aside class="sidebar" :class="{collapsed: store.collapsed}">
            <div class="brand">
              <div class="brand-logo">苏</div>
              <div class="brand-text"><b>江苏大数据中心</b><small>一体化管理平台 V1.0</small></div>
            </div>
            <nav class="sidebar-nav">
              <div class="nav-group" v-for="g in menu" :key="g.group">
                <div class="nav-group-title">{{g.group}}</div>
                <div v-for="it in g.items" :key="it.path" class="nav-item" :class="{active: store.route.path === it.path || (it.path === '/share/approval' && store.route.path === '/share/my')}" @click="go(it.path)" :title="it.label">
                  <span class="ico" v-html="iconSvg(it.icon, 17)"></span>
                  <span>{{it.label}}</span>
                  <span v-if="it.path === '/message/list' && store.unread > 0" class="nav-badge">{{store.unread}}</span>
                </div>
              </div>
            </nav>
          </aside>

          <div class="main" :class="{expanded: store.collapsed}">
            <header class="header">
              <button class="header-toggle" @click="toggleCollapse" title="展开/收起菜单">☰</button>
              <div class="header-search">
                <span style="color:#8a94a6;display:flex" v-html="iconSvg('search', 15)"></span>
                <input v-model="keyword" placeholder="全局检索：目录、资源、服务、公告…" @keyup.enter="submitSearch" />
              </div>
              <div class="header-spacer"></div>
              <button class="header-btn" @click="toggleMsg" title="我的消息">
                <span v-html="iconSvg('bell', 19)"></span>
                <span v-if="store.unread > 0" class="dot">{{store.unread > 99 ? '99+' : store.unread}}</span>
              </button>
              <div class="user-chip" @click="toggleUser">
                <div class="avatar">{{(user.real_name || 'U').slice(0, 1)}}</div>
                <div class="uname"><b>{{user.real_name}}</b><small>{{user.org_name || ''}}</small></div>
                <span style="color:#8a94a6;font-size:11px">▾</span>
              </div>

              <div class="popover" v-if="popMsg">
                <div class="popover-head">
                  <span>我的消息 <span class="tag tag-red" v-if="store.unread > 0">{{store.unread}} 条未读</span></span>
                  <button class="link-btn" @click="readAllMsg">全部已读</button>
                </div>
                <div class="popover-list" v-if="msgs.length">
                  <div class="popover-item" v-for="m in msgs" :key="m.id" :class="{unread: m.status === 'unread'}" @click="openMsg(m)">
                    <div class="t">{{m.title}} <span class="tag" :class="'tag-' + JS.st('level', m.level)[1]" style="margin-left:auto">{{m.level}}</span></div>
                    <div class="c">{{m.content}}</div>
                    <div class="c" style="margin-top:3px">{{m.sender}} · {{msgTime(m.created_at)}}</div>
                  </div>
                </div>
                <div v-else class="popover-empty">暂无消息</div>
                <div class="popover-head" style="border-top:1px solid var(--border);border-bottom:none;justify-content:center">
                  <button class="link-btn" @click="popMsg = false; go('/message/list')">进入消息中心 ›</button>
                </div>
              </div>

              <div class="menu-pop" v-if="popUser">
                <div class="mi" @click="popUser = false; go('/profile')"><span v-html="iconSvg('user', 15)"></span>个人中心</div>
                <div class="mi" @click="openPwd"><span v-html="iconSvg('lock', 15)"></span>修改密码</div>
                <div class="mi" @click="popUser = false; go('/home')"><span v-html="iconSvg('home', 15)"></span>门户首页</div>
                <div class="mi danger" @click="logout"><span v-html="iconSvg('logout', 15)"></span>退出登录</div>
              </div>
            </header>

            <div class="content">
              <component :is="pageComp" :key="store.route.path"></component>
            </div>
          </div>
        </div>

        <Modal v-if="pwdModal" title="修改登录密码" size="narrow" @close="pwdModal = false">
          <div class="form-grid" style="grid-template-columns:1fr">
            <div class="form-item"><label>原密码<span class="req">*</span></label><input class="input" type="password" v-model="pwd.old_password" /></div>
            <div class="form-item"><label>新密码<span class="req">*</span></label><input class="input" type="password" v-model="pwd.new_password" placeholder="不少于 6 位" /></div>
            <div class="form-item"><label>确认新密码<span class="req">*</span></label><input class="input" type="password" v-model="pwd.confirm" /></div>
          </div>
          <template #foot>
            <button class="btn" @click="pwdModal = false">取消</button>
            <button class="btn btn-primary" :disabled="savingPwd" @click="submitPwd">{{savingPwd ? '提交中...' : '确认修改'}}</button>
          </template>
        </Modal>
      </div>

      <Login v-else></Login>

      <div class="toast-wrap">
        <div v-for="t in store.toasts" :key="t.id" class="toast" :class="t.type">
          <span class="ico">{{ t.type === 'error' ? '✕' : (t.type === 'success' ? '✓' : 'i') }}</span>{{t.msg}}
        </div>
      </div>`,
  };

  const app = Vue.createApp(App);
  app.config.globalProperties.JS = JS;
  app.config.globalProperties.Components = Components;
  app.mount('#app');
})();
