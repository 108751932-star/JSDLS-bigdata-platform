/* ===== 登录页 ===== */
window.Pages = window.Pages || {};
window.Pages['Login'] = {
  data() {
    return {
      username: '', password: '', loading: false, showPwd: false,
      demos: [
        { u: 'admin', p: 'admin123', label: '中心管理员' },
        { u: 'auditor', p: 'audit123', label: '中心审核员' },
        { u: 'deptadmin', p: 'dept123', label: '部门管理员' },
        { u: 'dept', p: 'dept123', label: '部门操作员' },
        { u: 'sysadmin', p: 'sys123', label: '系统管理员' },
      ],
    };
  },
  methods: {
    fill(d) { this.username = d.u; this.password = d.p; },
    async submit() {
      if (!this.username || !this.password) { JS.toast('请输入账号和密码', 'error'); return; }
      this.loading = true;
      try {
        const data = await JS.api.post('/api/auth/login', { username: this.username.trim(), password: this.password });
        JS.store.token = data.token;
        JS.store.user = data.user;
        localStorage.setItem('jsdls_token', data.token);
        localStorage.setItem('jsdls_user', JSON.stringify(data.user));
        JS.toast('登录成功，欢迎 ' + data.user.real_name);
        JS.navigate('/home');
        JS.store.tick++;
      } catch (e) { /* 已提示 */ } finally { this.loading = false; }
    },
  },
  template: `
    <div class="login-page">
      <div class="login-left">
        <div class="login-brand">
          <div class="brand-logo">苏</div>
          <span>江苏省大数据中心 · 一体化管理平台</span>
        </div>
        <div>
          <h1>汇聚全省数据资源<br>赋能数字政府建设</h1>
          <p>围绕“一门户两网站”与十四大业务子系统，提供数据归集、治理、目录、共享、开放、供需、监控、评估、标签画像的统一管理与服务能力，实现数据“汇、存、管、评、用”全流程闭环。</p>
        </div>
        <div class="login-stats">
          <div><b>14</b><span>业务子系统</span></div>
          <div><b>1 + 13 + N</b><span>省市一体化架构</span></div>
          <div><b>7 × 24</b><span>持续服务保障</span></div>
        </div>
      </div>
      <div class="login-right">
        <div class="login-card">
          <h2>欢迎登录</h2>
          <p>请使用统一用户账号登录平台</p>
          <div class="login-field">
            <label>登录账号</label>
            <input class="input" v-model="username" placeholder="请输入账号" @keyup.enter="submit" autocomplete="username" />
          </div>
          <div class="login-field">
            <label>登录密码</label>
            <input class="input" :type="showPwd ? 'text' : 'password'" v-model="password" placeholder="请输入密码" @keyup.enter="submit" autocomplete="current-password" />
          </div>
          <button class="btn btn-primary btn-lg" style="width:100%;margin-top:8px" :disabled="loading" @click="submit">{{loading ? '登录中...' : '登 录'}}</button>
          <div class="demo-accounts">
            <div class="t">演示账号（点击自动填充）</div>
            <div class="demo-list">
              <span class="demo-chip" v-for="d in demos" :key="d.u" @click="fill(d)">{{d.label}} · {{d.u}}</span>
            </div>
          </div>
        </div>
      </div>
    </div>`,
};
