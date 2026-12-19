/* ===== 数据共享开放管理系统：申请审批、共享任务、数据异议 ===== */
(function () {
  const { Modal, Pager } = Components;
  const { fmtDate, fmtTime, fmtNum, fmtInt, st } = JS;

  // ---------------- 申请审批 ----------------
  window.Pages['ShareApproval'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, counts: {}, page: 1, size: 10, keyword: '', status: '', scope: '', loading: false,
        detail: null, audit: null, comment: '', saving: false,
        tabs: [['', '全部'], ['pending_center', '待中心审核'], ['pending_provider', '待提供部门审核'], ['approved', '已通过'], ['rejected', '已退回'], ['withdrawn', '已撤销']],
      };
    },
    computed: {
      totalCount() { return Object.values(this.counts).reduce((a, b) => a + b, 0); },
    },
    mounted() { this.load(); },
    methods: {
      fmtDate, fmtTime, fmtNum, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/share/orders', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status, scope: this.scope });
          this.rows = d.list; this.total = d.total; this.counts = d.counts || {};
        } finally { this.loading = false; }
      },
      setTab(s) { this.status = s; this.load(1); },
      reset() { this.keyword = ''; this.status = ''; this.scope = ''; this.load(1); },
      async openDetail(o) {
        try { this.detail = await JS.api.get('/api/share/orders/' + o.id); } catch (e) {}
      },
      openAudit(o, action) {
        this.audit = { order: o, action, label: action === 'approve' ? '审核通过' : '退回申请' };
        this.comment = action === 'approve' ? '同意，按流程办理。' : '材料不符合要求，退回补正。';
      },
      async submitAudit() {
        this.saving = true;
        try {
          const o = this.audit.order;
          const url = '/api/share/orders/' + o.id + '/' + this.audit.action;
          const d = await JS.api.post(url, { comment: this.comment });
          JS.toast((d && d.msg) || (this.audit.label + '成功'));
          this.audit = null; this.load();
        } catch (e) {} finally { this.saving = false; }
      },
      async withdraw(o) {
        if (!window.confirm('确定撤销申请单 ' + o.order_no + ' 吗？')) return;
        try { await JS.api.post('/api/share/orders/' + o.id + '/withdraw'); JS.toast('申请已撤销'); this.load(); } catch (e) {}
      },
      canAudit(o) {
        const role = this.$root.user?.role_code || '';
        if (o.status === 'pending_center') return ['admin', 'center_auditor'].includes(role);
        if (o.status === 'pending_provider') return ['admin', 'dept_admin', 'center_auditor'].includes(role);
        return false;
      },
      nodeText(o) {
        if (o.status === 'pending_center') return '大数据中心审核';
        if (o.status === 'pending_provider') return '资源提供部门审核';
        return o.current_node || '—';
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">目录与共享 / <b>申请审批</b></div>
            <h2>资源申请审批</h2>
            <p>政务信息资源共享申请实行“大数据中心初审 + 资源提供部门复审”两级审批，审核通过后自动创建共享任务</p>
          </div>
        </div>
        <div class="card">
          <div class="tabs">
            <div v-for="t in tabs" :key="t[0]" class="tab" :class="{active: status === t[0]}" @click="setTab(t[0])">
              {{t[1]}}<span class="cnt">{{t[0] === '' ? totalCount : (counts[t[0]] || 0)}}</span>
            </div>
          </div>
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索申请编号 / 资源 / 申请单位" @keyup.enter="load(1)" />
            <select class="select" v-model="scope" @change="load(1)">
              <option value="">申请方式（全部）</option>
              <option value="共享">共享</option>
              <option value="开放">开放</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="reset">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:130px">申请编号</th><th>申请资源</th><th style="width:130px">申请单位</th><th style="width:150px">提供部门</th>
                <th style="width:70px">方式</th><th style="width:130px">状态</th><th style="width:120px">申请时间</th><th style="width:190px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="o in rows" :key="o.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{o.order_no}}</td>
                  <td><a href="javascript:;" class="bold" @click="openDetail(o)">{{o.resource_name}}</a> <span class="tag tag-gray">{{o.res_type}}</span></td>
                  <td>{{o.apply_org}}</td>
                  <td>{{o.provider_dept}}</td>
                  <td><span class="tag" :class="o.scope === '开放' ? 'tag-cyan' : 'tag-blue'">{{o.scope}}</span></td>
                  <td><span class="tag" :class="'tag-' + st('order', o.status)[1]">{{st('order', o.status)[0]}}</span></td>
                  <td class="muted">{{fmtDate(o.created_at)}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="openDetail(o)">详情</button>
                    <template v-if="canAudit(o)">
                      <button class="link-btn ok" @click="openAudit(o, 'approve')">通过</button>
                      <button class="link-btn danger" @click="openAudit(o, 'reject')">退回</button>
                    </template>
                    <button v-if="o.status === 'pending_center' || o.status === 'pending_provider'" class="link-btn warn" @click="withdraw(o)">撤销</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="8"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无申请单'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="detail" :title="'申请单详情 · ' + detail.order_no" size="wide" @close="detail = null">
          <div class="desc-grid">
            <div class="desc-item"><div class="k">申请资源</div><div class="v bold">{{detail.resource_name}}</div></div>
            <div class="desc-item"><div class="k">资源类型</div><div class="v">{{detail.res_type}}</div></div>
            <div class="desc-item"><div class="k">申请方式</div><div class="v">{{detail.scope}} · {{detail.freq}}</div></div>
            <div class="desc-item"><div class="k">申请单位</div><div class="v">{{detail.apply_org}}</div></div>
            <div class="desc-item"><div class="k">申请人</div><div class="v">{{detail.apply_user}}</div></div>
            <div class="desc-item"><div class="k">提供部门</div><div class="v">{{detail.provider_dept}}</div></div>
            <div class="desc-item"><div class="k">当前状态</div><div class="v"><span class="tag" :class="'tag-' + st('order', detail.status)[1]">{{st('order', detail.status)[0]}}</span></div></div>
            <div class="desc-item"><div class="k">当前节点</div><div class="v">{{nodeText(detail)}}</div></div>
            <div class="desc-item"><div class="k">有效期至</div><div class="v">{{detail.expire_at || '—'}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">申请用途</div><div class="v">{{detail.purpose}}</div></div>
          </div>
          <h4 style="margin:18px 0 12px;font-size:14px">审批流转记录</h4>
          <div class="timeline">
            <div class="tl-item" v-for="l in detail.logs || []" :key="l.id">
              <div class="tt">{{l.node}} · {{l.action}}</div>
              <div class="cc">{{l.comment}}</div>
              <div class="mm">{{l.operator}} · {{fmtTime(l.created_at)}}</div>
            </div>
          </div>
        </Modal>

        <Modal v-if="audit" :title="audit.label + ' · ' + audit.order.order_no" @close="audit = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">申请资源</span><span>{{audit.order.resource_name}}</span></div>
            <div class="kv-row"><span class="k">申请单位</span><span>{{audit.order.apply_org}}</span></div>
            <div class="kv-row"><span class="k">申请用途</span><span>{{audit.order.purpose}}</span></div>
          </div>
          <div class="form-item">
            <label>审核意见</label>
            <textarea class="textarea" v-model="comment" placeholder="请输入审核意见"></textarea>
          </div>
          <template #foot>
            <button class="btn" @click="audit = null">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="submitAudit">{{saving ? '提交中...' : '确认' + audit.label}}</button>
          </template>
        </Modal>
      </div>`,
  };

  // ---------------- 共享任务 ----------------
  window.Pages['ShareTasks'] = {
    components: { Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', status: '', loading: false,
        statuses: [['', '全部'], ['running', '运行中'], ['paused', '已暂停'], ['completed', '已完成']],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtTime, fmtNum, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/share/tasks', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      async toggle(t) {
        try { await JS.api.post('/api/share/tasks/' + t.id + '/toggle'); JS.toast(t.status === 'running' ? '任务已暂停' : '任务已恢复'); this.load(); } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">目录与共享 / <b>共享任务</b></div>
            <h2>共享任务</h2>
            <p>资源申请审核通过后自动生成的共享交换任务，支持任务运行状态监控与暂停恢复</p>
          </div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索任务编号 / 资源名称" @keyup.enter="load(1)" />
            <select class="select" v-model="status" @change="load(1)">
              <option v-for="s in statuses" :key="s[0]" :value="s[0]">{{s[1]}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; status=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 个任务</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:120px">任务编号</th><th>共享资源</th><th style="width:80px">共享方式</th><th style="width:80px">频率</th>
                <th style="width:130px">进度</th><th style="width:90px">状态</th><th style="width:110px">累计数据量</th><th style="width:110px">今日数据量</th>
                <th style="width:120px">最近运行</th><th style="width:90px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="t in rows" :key="t.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{t.task_no}}</td>
                  <td class="bold">{{t.resource_name}}</td>
                  <td><span class="tag tag-blue">{{t.mode}}</span></td>
                  <td class="muted">{{t.freq}}</td>
                  <td><div class="flex"><div class="progress grow" :class="{green: t.progress >= 100}"><i :style="{width: t.progress + '%'}"></i></div><span class="small muted">{{t.progress}}%</span></div></td>
                  <td><span class="tag" :class="'tag-' + st('shareTask', t.status)[1]">{{st('shareTask', t.status)[0]}}</span></td>
                  <td class="muted">{{fmtNum(t.total_rows)}}</td>
                  <td class="muted">{{fmtNum(t.today_rows)}}</td>
                  <td class="muted">{{fmtTime(t.last_run_at)}}</td>
                  <td class="ops"><button class="link-btn" :class="t.status === 'running' ? 'warn' : 'ok'" @click="toggle(t)">{{t.status === 'running' ? '暂停' : '恢复'}}</button></td>
                </tr>
                <tr v-if="!rows.length"><td colspan="10"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无共享任务'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>
      </div>`,
  };

  // ---------------- 数据异议 ----------------
  window.Pages['ShareObjections'] = {
    components: { Modal, Pager },
    data() {
      return {
        rows: [], total: 0, page: 1, size: 10, keyword: '', status: '', loading: false,
        modal: false, saving: false, detail: null, replyObj: null, replyText: '',
        form: { resource_name: '', apply_org: '', obj_type: '信息错误', description: '' },
        statuses: [['', '全部'], ['pending', '待受理'], ['accepted', '已受理'], ['replied', '已反馈'], ['closed', '已办结']],
        objTypes: ['信息错误', '数据缺失', '更新不及时', '数据不一致', '其他'],
      };
    },
    mounted() { this.load(); },
    methods: {
      fmtDate, fmtTime, st,
      async load(p) {
        if (p) this.page = p;
        this.loading = true;
        try {
          const d = await JS.api.get('/api/share/objections', { page: this.page, page_size: this.size, keyword: this.keyword, status: this.status });
          this.rows = d.list; this.total = d.total;
        } finally { this.loading = false; }
      },
      openCreate() { this.form = { resource_name: '', apply_org: this.$root.user?.org_name || '', obj_type: '信息错误', description: '' }; this.modal = true; },
      async save() {
        if (!this.form.resource_name.trim()) { JS.toast('请填写资源名称', 'error'); return; }
        if (!this.form.description.trim()) { JS.toast('请填写异议描述', 'error'); return; }
        this.saving = true;
        try { await JS.api.post('/api/share/objections', this.form); JS.toast('数据异议已提交'); this.modal = false; this.load(); } catch (e) {} finally { this.saving = false; }
      },
      async act(o, action) {
        try { await JS.api.post('/api/share/objections/' + o.id + '/action?action=' + action); JS.toast('操作成功'); this.load(); } catch (e) {}
      },
      openReply(o) { this.replyObj = o; this.replyText = ''; },
      async submitReply() {
        if (!this.replyText.trim()) { JS.toast('请填写反馈内容', 'error'); return; }
        try {
          await JS.api.post('/api/share/objections/' + this.replyObj.id + '/action?action=reply&reply=' + encodeURIComponent(this.replyText));
          JS.toast('已反馈'); this.replyObj = null; this.load();
        } catch (e) {}
      },
    },
    template: `
      <div>
        <div class="page-head">
          <div>
            <div class="crumb">目录与共享 / <b>数据异议</b></div>
            <h2>数据异议管理</h2>
            <p>用数单位对共享数据质量、准确性提出异议，由资源提供部门受理、核实并反馈整改结果</p>
          </div>
          <div class="actions"><button class="btn btn-primary" @click="openCreate">＋ 提交异议</button></div>
        </div>
        <div class="card">
          <div class="filter-bar">
            <input class="input search-input" v-model="keyword" placeholder="搜索异议编号 / 资源 / 单位" @keyup.enter="load(1)" />
            <select class="select" v-model="status" @change="load(1)">
              <option v-for="s in statuses" :key="s[0]" :value="s[0]">{{s[1]}}</option>
            </select>
            <button class="btn btn-primary" @click="load(1)">查询</button>
            <button class="btn" @click="keyword=''; status=''; load(1)">重置</button>
            <span class="muted small" style="margin-left:auto">共 {{total}} 条</span>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th style="width:110px">异议编号</th><th>涉及资源</th><th style="width:130px">提出单位</th><th style="width:100px">异议类型</th>
                <th>问题描述</th><th style="width:140px">提供部门</th><th style="width:90px">状态</th><th style="width:100px">提交时间</th><th style="width:170px">操作</th>
              </tr></thead>
              <tbody>
                <tr v-for="o in rows" :key="o.id">
                  <td style="font-family:Consolas,monospace;font-size:12px">{{o.no}}</td>
                  <td class="bold">{{o.resource_name}}</td>
                  <td>{{o.apply_org}}</td>
                  <td><span class="tag tag-orange">{{o.obj_type}}</span></td>
                  <td class="ellipsis" style="max-width:220px" :title="o.description">{{o.description}}</td>
                  <td>{{o.provider_dept || '—'}}</td>
                  <td><span class="tag" :class="'tag-' + st('objection', o.status)[1]">{{st('objection', o.status)[0]}}</span></td>
                  <td class="muted">{{fmtDate(o.created_at)}}</td>
                  <td class="ops">
                    <button class="link-btn" @click="detail = o">详情</button>
                    <button v-if="o.status === 'pending'" class="link-btn ok" @click="act(o, 'accept')">受理</button>
                    <button v-if="['pending','accepted','processing'].includes(o.status)" class="link-btn" @click="openReply(o)">反馈</button>
                    <button v-if="['replied','processing','accepted'].includes(o.status)" class="link-btn warn" @click="act(o, 'close')">办结</button>
                  </td>
                </tr>
                <tr v-if="!rows.length"><td colspan="9"><div class="empty"><div class="big">◌</div>{{loading ? '加载中...' : '暂无数据异议'}}</div></td></tr>
              </tbody>
            </table>
          </div>
          <Pager :page="page" :total="total" :size="size" @change="load" />
        </div>

        <Modal v-if="modal" title="提交数据异议" @close="modal = false">
          <div class="form-grid">
            <div class="form-item full"><label>涉及资源名称<span class="req">*</span></label><input class="input" v-model="form.resource_name" placeholder="请输入存在问题的共享资源名称" /></div>
            <div class="form-item"><label>提出单位</label><input class="input" v-model="form.apply_org" /></div>
            <div class="form-item">
              <label>异议类型</label>
              <select class="select" v-model="form.obj_type"><option v-for="t in objTypes" :key="t" :value="t">{{t}}</option></select>
            </div>
            <div class="form-item full"><label>问题描述<span class="req">*</span></label><textarea class="textarea" v-model="form.description" placeholder="请详细描述发现的数据问题"></textarea></div>
          </div>
          <template #foot>
            <button class="btn" @click="modal = false">取消</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">{{saving ? '提交中...' : '提交异议'}}</button>
          </template>
        </Modal>

        <Modal v-if="replyObj" :title="'异议反馈 · ' + replyObj.no" @close="replyObj = null">
          <div class="card" style="background:#f8fafd;box-shadow:none;padding:12px 14px;margin-bottom:14px">
            <div class="kv-row"><span class="k">涉及资源</span><span>{{replyObj.resource_name}}</span></div>
            <div class="kv-row"><span class="k">异议类型</span><span>{{replyObj.obj_type}}</span></div>
            <div class="kv-row"><span class="k">问题描述</span><span>{{replyObj.description}}</span></div>
          </div>
          <div class="form-item"><label>反馈内容<span class="req">*</span></label><textarea class="textarea" v-model="replyText" placeholder="请填写核实结果与处理意见"></textarea></div>
          <template #foot>
            <button class="btn" @click="replyObj = null">取消</button>
            <button class="btn btn-primary" @click="submitReply">提交反馈</button>
          </template>
        </Modal>

        <Modal v-if="detail" :title="'异议详情 · ' + detail.no" @close="detail = null">
          <div class="desc-grid" style="grid-template-columns:1fr 1fr">
            <div class="desc-item"><div class="k">涉及资源</div><div class="v bold">{{detail.resource_name}}</div></div>
            <div class="desc-item"><div class="k">异议类型</div><div class="v">{{detail.obj_type}}</div></div>
            <div class="desc-item"><div class="k">提出单位</div><div class="v">{{detail.apply_org}}</div></div>
            <div class="desc-item"><div class="k">提供部门</div><div class="v">{{detail.provider_dept || '—'}}</div></div>
            <div class="desc-item"><div class="k">当前状态</div><div class="v"><span class="tag" :class="'tag-' + st('objection', detail.status)[1]">{{st('objection', detail.status)[0]}}</span></div></div>
            <div class="desc-item"><div class="k">处理人</div><div class="v">{{detail.handler || '—'}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">问题描述</div><div class="v">{{detail.description}}</div></div>
            <div class="desc-item" style="grid-column:1/-1"><div class="k">反馈内容</div><div class="v">{{detail.reply || '暂无反馈'}}</div></div>
          </div>
        </Modal>
      </div>`,
  };
})();
