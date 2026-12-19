/* ===== 统一消息系统：消息中心、消息配置（类型/渠道/发送规则） ===== */
(function () {
  const { Modal, Pager } = Components;
  const { fmtTime, fmtDate, st } = JS;

  // ---------------- 消息中心 ----------------
  window.Pages['MessageList'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', msg_type: '', status: '', loading: false,
        types: [], modal: false, saving: false, detail: null,
        form: { title: '', content: '', msg_type: '系统消息', receiver: 'all', receiver_org: '全体用户', level: '普通', biz_link: '' },
        levels: ['普通', '重要', '紧急'],
      };
    },
    mounted() { this.loadTypes(); this.load(); },
    methods: {
      fmtTime, st,
      async loadTypes() { try { this.types = await JS.api.get('/api/system/msg-types'); } catch (e) {} },
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/system/messages', { page: this.page, page_size: this.size, keyword: this.keyword, msg_type: this.msg_type, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      reset() { this.keyword = ''; this.msg_type = ''; this.status = ''; this.load(1); },
      openCreate() {
        this.form = { title: '', content: '', msg_type: this.types.length ? this.types[0].name : '系统消息', receiver: 'all', receiver_org: '全体用户', level: '普通', biz_link: '' };
        this.modal = true;
      },
      async send() {
        if (!this.form.title.trim()) { JS.toast('请填写消息标题', 'error'); return; }
        if (!this.form.content.trim()) { JS.toast('请填写消息内容', 'error'); return; }
        this.saving = true;
        try { await JS.api.post('/api/system/messages', this.form); JS.toast('消息已发送'); this.modal = false; this.load(); } catch (e) {} finally { this.saving = false; }
      },
      async remove(m) {
        if (!window.confirm('确定删除该消息吗？')) return;
        try { await JS.api.del('/api/system/messages/' + m.id); JS.toast('已删除'); this.load(); } catch (e) {}
      },
      async readAll() { try { await JS.api.post('/api/portal/my-messages/read-all'); JS.toast('我的消息已全部标记为已读'); } catch (e) {} },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>消息中心</b></div>
            <h2>消息中心</h2>
            <p>平台各类待办提醒、告警通知、系统消息的统一汇聚与发送管理</p>
          </div>
          <div class="actions">
            <button class="btn" @click="readAll">我的消息全部已读</button>
            <button class="btn btn-primary" @click="openCreate">＋ 发送消息</button>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索消息标题 / 内容" @keyup.enter="load(1)" />
            <select class="select" v-model="msg_type" @change="load(1)">
              <option value="">消息类型（全部）</option>
              <option v-for="t in types" :key="t.id" :value="t.name">{{t.name}}</option>
            </select>
            <select class="select" v-model="status" @change="load(1)">
              <option value="">阅读状态（全部）</option>
              <option value="unread">未读</option>
              <option value="read">已读</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条消息</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th>消息标题</th><th style="width:100px">消息类型</th><th style="width:110px">发送方</th><th style="width:140px">接收对象</th>
                <th style="width:80px">级别</th><th style="width:80px">状态</th><th style="width:130px">发送时间</th><th style="width:100px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="m in rows" :key="m.id">
                  <td><a href="javascript:;" class="bold" @click="detail = m">{{m.title}}</a><div class="muted small ellipsis" style="max-width:340px">{{m.content}}</div></td>
                  <td><span class="tag tag-blue">{{m.msg_type}}</span></td>
                  <td class="muted">{{m.sender}}</td>
                  <td>{{m.receiver_org || m.receiver}}</td>
                  <td><span class="tag" :class="'tag-' + st('level', m.level)[1]">{{m.level}}</span></td>
                  <td><span class="tag" :class="'tag-' + st('msg', m.status)[1]">{{st('msg', m.status)[0]}}</span></td>
                  <td class="muted">{{fmtTime(m.created_at)}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="detail = m">查看</button>
                    <button class="link-btn danger" @click="remove(m)">删除</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="8"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无消息'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="detail.title" @close="detail = null">
          <div class="flex wrap" style="margin-bottom:12px;gap:10px">
            <span class="tag tag-blue">{{detail.msg_type}}</span>
            <span class="tag" :class="'tag-' + st('level', detail.level)[1]">{{detail.level}}</span>
            <span class="muted small">发送方：{{detail.sender}}</span>
            <span class="muted small">接收：{{detail.receiver_org || detail.receiver}}</span>
            <span class="muted small">{{fmtTime(detail.created_at)}}</span>
          </div>
          <div style="line-height:1.9;font-size:14px;white-space:pre-wrap">{{detail.content}}</div>
        </Modal>

        <Modal v-if="modal" title="发送消息" size="wide" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>消息标题<span class="req">*</span></label><input class="input" v-model="form.title" placeholder="请输入消息标题" /></div>
            <div class="form-item">
              <label>消息类型</label>
              <select class="select" v-model="form.msg_type">
                <option v-for="t in types" :key="t.id" :value="t.name">{{t.name}}</option>
                <option v-if="!types.length" value="系统消息">系统消息</option>
              </select>
            </div>
            <div class="form-item"><label>消息级别</label><select class="select" v-model="form.level"><option v-for="l in levels" :key="l" :value="l">{{l}}</option></select></div>
            <div class="form-item"><label>接收账号</label><input class="input" v-model="form.receiver" placeholder="all 表示全体用户，或填写登录账号" /></div>
            <div class="form-item"><label>接收对象说明</label><input class="input" v-model="form.receiver_org" placeholder="如：全体用户 / 省公安厅" /></div>
            <div class="form-item full"><label>关联链接</label><input class="input" v-model="form.biz_link" placeholder="如：#/share/approval" /></div>
            <div class="form-item full"><label>消息内容<span class="req">*</span></label><textarea class="textarea" v-model="form.content" style="min-height:110px" placeholder="请输入消息正文"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="send">{{saving ? '发送中...' : '发送'}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 消息配置 ----------------
  window.Pages['MessageConfig'] = {
    components: { Modal },
    data() {
      return {
        tab: 'types', rows: [], loading: false, types: [], channels: [],
        modal: false, editing: null, saving: false, form: {},
        tabs: [['types', '消息类型'], ['channels', '消息渠道'], ['rules', '发送规则']],
        endpoints: { types: '/api/system/msg-types', channels: '/api/system/msg-channels', rules: '/api/system/msg-rules' },
        levelOpts: [{ value: 1, label: '启用' }, { value: 0, label: '停用' }],
        channelTypes: ['站内', '短信', '邮件', '微信'],
      };
    },
    mounted() { this.loadRefs(); this.load(); },
    methods: {
      fmtTime,
      async loadRefs() {
        try { this.types = await JS.api.get('/api/system/msg-types'); } catch (e) {}
        try { this.channels = await JS.api.get('/api/system/msg-channels'); } catch (e) {}
      },
      async load() {
        this.loading = true;
        try { this.rows = await JS.api.get(this.endpoints[this.tab]); } catch (e) {} finally { this.loading = false; }
      },
      switchTab(t) { this.tab = t; this.load(); },
      openCreate() {
        if (this.tab === 'types') this.form = { code: '', name: '', source_system: '', description: '', enabled: 1 };
        else if (this.tab === 'channels') this.form = { code: '', name: '', channel_type: '站内', config: '', enabled: 1 };
        else this.form = { msg_type_id: this.types.length ? this.types[0].id : '', channel_ids: 'inbox', template: '', enabled: 1 };
        this.editing = null; this.modal = true;
      },
      openEdit(row) {
        if (this.tab === 'types') this.form = { code: row.code, name: row.name, source_system: row.source_system || '', description: row.description || '', enabled: row.enabled };
        else if (this.tab === 'channels') this.form = { code: row.code, name: row.name, channel_type: row.channel_type || '站内', config: row.config || '', enabled: row.enabled };
        else this.form = { msg_type_id: row.msg_type_id, channel_ids: row.channel_ids || '', template: row.template || '', enabled: row.enabled };
        this.editing = row; this.modal = true;
      },
      async save() {
        if (this.tab === 'types') {
          if (!this.form.code.trim() || !this.form.name.trim()) { JS.toast('请填写类型编码和名称', 'error'); return; }
        } else if (this.tab === 'channels') {
          if (!this.form.code.trim() || !this.form.name.trim()) { JS.toast('请填写渠道编码和名称', 'error'); return; }
        } else {
          if (!this.form.msg_type_id) { JS.toast('请选择消息类型', 'error'); return; }
          if (!this.form.channel_ids.trim()) { JS.toast('请填写渠道编码', 'error'); return; }
          this.form.msg_type_id = Number(this.form.msg_type_id);
        }
        this.form.enabled = Number(this.form.enabled);
        this.saving = true;
        try {
          const base = this.endpoints[this.tab];
          if (this.editing) await JS.api.put(base + '/' + this.editing.id, this.form);
          else await JS.api.post(base, this.form);
          JS.toast(this.editing ? '已保存' : '已创建');
          this.modal = false; this.loadRefs(); this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async remove(row) {
        if (!window.confirm('确定删除该配置吗？')) return;
        try { await JS.api.del(this.endpoints[this.tab] + '/' + row.id); JS.toast('已删除'); this.loadRefs(); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">统一支撑 / <b>消息配置</b></div>
            <h2>消息配置</h2>
            <p>配置统一消息的消息类型、发送渠道及类型与渠道的发送规则</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 新增{{tab === 'types' ? '消息类型' : (tab === 'channels' ? '消息渠道' : '发送规则')}}</button></div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: tab === t[0]}" @click="switchTab(t[0])">{{t[1]}}</div>
          </div>

          <div class="table-wrap" v-if="tab === 'types'">
            <table class="data">
              <thead><tr><th style="width:120px">类型编码</th><th style="width:130px">类型名称</th><th style="width:150px">来源系统</th><th>说明</th><th style="width:100px">规则数</th><th style="width:100px">消息数</th><th style="width:80px">状态</th><th style="width:110px">操作</th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{r.code}}</td><td class="bold">{{r.name}}</td><td>{{r.source_system}}</td><td class="muted">{{r.description}}</td>
                  <td class="muted">{{r.rule_count}}</td><td class="muted">{{r.msg_count}}</td>
                  <td><span class="tag" :class="r.enabled ? 'tag-green' : 'tag-gray'">{{r.enabled ? '启用' : '停用'}}</span></td>
                  <td class="ops"><button class="link-btn" @click="openEdit(r)">编辑</button><button class="link-btn danger" @click="remove(r)">删除</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="8"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无数据'}}</div></td></tr>
              </tbody>
            </table>
          </div>

          <div class="table-wrap" v-if="tab === 'channels'">
            <table class="data">
              <thead><tr><th style="width:120px">渠道编码</th><th style="width:130px">渠道名称</th><th style="width:110px">渠道类型</th><th>渠道配置</th><th style="width:80px">状态</th><th style="width:110px">操作</th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{r.code}}</td><td class="bold">{{r.name}}</td><td><span class="tag tag-blue">{{r.channel_type}}</span></td>
                  <td class="muted" style="font-family:Consolas,monospace;font-size:12px">{{r.config || '—'}}</td>
                  <td><span class="tag" :class="r.enabled ? 'tag-green' : 'tag-gray'">{{r.enabled ? '启用' : '停用'}}</span></td>
                  <td class="ops"><button class="link-btn" @click="openEdit(r)">编辑</button><button class="link-btn danger" @click="remove(r)">删除</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="6"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无数据'}}</div></td></tr>
              </tbody>
            </table>
          </div>

          <div class="table-wrap" v-if="tab === 'rules'">
            <table class="data">
              <thead><tr><th style="width:160px">消息类型</th><th style="width:220px">发送渠道</th><th>消息模板</th><th style="width:80px">状态</th><th style="width:110px">操作</th></tr></thead>
              <tbody>
                <tr v-for="r in rows" :key="r.id">
                  <td class="bold">{{r.type_name}}</td><td><span class="tag tag-blue">{{r.channel_names}}</span></td><td class="muted">{{r.template}}</td>
                  <td><span class="tag" :class="r.enabled ? 'tag-green' : 'tag-gray'">{{r.enabled ? '启用' : '停用'}}</span></td>
                  <td class="ops"><button class="link-btn" @click="openEdit(r)">编辑</button><button class="link-btn danger" @click="remove(r)">删除</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="5"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无数据'}}</div></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <Modal v-if="modal" :title="(editing ? '编辑' : '新增') + (tab === 'types' ? '消息类型' : (tab === 'channels' ? '消息渠道' : '发送规则'))" size="wide" @close="modal = false">
          <div class="form-grid" v-if="tab === 'types'">
            <div class="form-item"><label>类型编码<span class="req">*</span></label><input class="input" v-model="form.code" placeholder="如：todo" /></div>
            <div class="form-item"><label>类型名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="如：待办提醒" /></div>
            <div class="form-item"><label>来源系统</label><input class="input" v-model="form.source_system" /></div>
            <div class="form-item"><label>状态</label><select class="select" v-model="form.enabled"><option v-for="o in levelOpts" :key="o.value" :value="o.value">{{o.label}}</option></select></div>
            <div class="form-item full"><label>类型说明</label><textarea class="textarea" v-model="form.description"></textarea></div>
          </div>
          <div class="form-grid" v-if="tab === 'channels'">
            <div class="form-item"><label>渠道编码<span class="req">*</span></label><input class="input" v-model="form.code" placeholder="如：inbox" /></div>
            <div class="form-item"><label>渠道名称<span class="req">*</span></label><input class="input" v-model="form.name" placeholder="如：站内消息" /></div>
            <div class="form-item"><label>渠道类型</label><select class="select" v-model="form.channel_type"><option v-for="c in channelTypes" :key="c" :value="c">{{c}}</option></select></div>
            <div class="form-item"><label>状态</label><select class="select" v-model="form.enabled"><option v-for="o in levelOpts" :key="o.value" :value="o.value">{{o.label}}</option></select></div>
            <div class="form-item full"><label>渠道配置</label><textarea class="textarea" v-model="form.config" placeholder="如：SMTP服务器、短信网关地址等配置信息"></textarea></div>
          </div>
          <div class="form-grid" v-if="tab === 'rules'">
            <div class="form-item">
              <label>消息类型<span class="req">*</span></label>
              <select class="select" v-model="form.msg_type_id">
                <option value="">请选择消息类型</option>
                <option v-for="t in types" :key="t.id" :value="t.id">{{t.name}}</option>
              </select>
            </div>
            <div class="form-item"><label>状态</label><select class="select" v-model="form.enabled"><option v-for="o in levelOpts" :key="o.value" :value="o.value">{{o.label}}</option></select></div>
            <div class="form-item full">
              <label>发送渠道编码<span class="req">*</span></label>
              <input class="input" v-model="form.channel_ids" placeholder="多个渠道编码用英文逗号分隔" />
              <span class="form-hint">可选渠道：<span v-for="c in channels" :key="c.code" style="margin-right:8px">{{c.code}}（{{c.name}}）</span></span>
            </div>
            <div class="form-item full"><label>消息模板</label><textarea class="textarea" v-model="form.template" placeholder="如：{user}您好，您有新的{type}待处理。"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '保存中...' : '保存'}}</button>
          </template>
        </Modal>
      </div>`,
  };
})();
