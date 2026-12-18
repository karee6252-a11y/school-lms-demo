/* Admin Messages — directory + conversations + search (server-side) */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmt = (d) => {
    if (!d) return '';
    if (window.BLSApp?.formatDateTime) return BLSApp.formatDateTime(d);
    try {
      return new Date(d).toLocaleString('en-GB', {
        timeZone: 'Africa/Cairo', day: 'numeric', month: 'short',
        hour: 'numeric', minute: '2-digit', hour12: true,
      });
    } catch {
      return String(d);
    }
  };

  const teacherLabel = (u) => {
    if (window.BLSSubjects?.formatTeacherLabel) return BLSSubjects.formatTeacherLabel(u);
    const name = u?.fullName || '';
    const list = (u?.subjects || []).filter(Boolean);
    return list.length ? `${name} (${list.join(', ')})` : name;
  };

  const state = {
    role: 'teacher',
    grade: '',
    className: '',
    search: '',
    status: '',
    offset: 0,
    limit: 40,
    total: 0,
    users: [],
    selectedUser: null,
    conversations: [],
    activePeerId: '',
    threadMessages: [],
    threadHasMore: false,
    threadLoading: false,
    searchMode: false,
    msgQuery: '',
    msgResults: [],
    msgOffset: 0,
    msgTotal: 0,
    classLevels: [],
    reqSeq: 0,
    debounceTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  function setStatus(el, kind, text) {
    if (!el) return;
    el.className = `adm-msg-status${kind ? ` is-${kind}` : ''}`;
    el.textContent = text || '';
    el.style.display = text ? 'block' : 'none';
  }

  function fillGradeClassFilters() {
    const gradeSel = $('adm-msg-grade');
    const classSel = $('adm-msg-class');
    if (!gradeSel || !classSel) return;
    const levels = state.classLevels || [];
    gradeSel.innerHTML = '<option value="">All grades</option>' + levels.map((l) =>
      `<option value="${esc(l.label)}">${esc(l.label)}</option>`).join('');
    classSel.innerHTML = '<option value="">All classes</option>';
    gradeSel.onchange = () => {
      state.grade = gradeSel.value;
      state.className = '';
      const lvl = levels.find((l) => l.label === state.grade);
      classSel.innerHTML = '<option value="">All classes</option>' + (lvl?.sections || []).map((s) =>
        `<option value="${esc(s.label)}">${esc(s.label)}</option>`).join('');
      state.offset = 0;
      loadUsers();
    };
    classSel.onchange = () => {
      state.className = classSel.value;
      state.offset = 0;
      loadUsers();
    };
  }

  function splitGradeClass(raw) {
    const g = String(raw || '').trim();
    if (!g) return { grade: '', cls: '' };
    const parts = g.split(/\s*[—–-]\s*/);
    if (parts.length >= 2) return { grade: parts[0].trim(), cls: parts.slice(1).join(' — ').trim() };
    return { grade: g, cls: '' };
  }

  function userSubtitle(u) {
    if (u.role === 'teacher') {
      const parts = [];
      if ((u.subjects || []).length) parts.push((u.subjects || []).join(', '));
      else if (u.metadata?.department) parts.push(u.metadata.department);
      if ((u.assignedClasses || []).length) {
        parts.push((u.assignedClasses || []).slice(0, 4).join(', ')
          + ((u.assignedClasses || []).length > 4 ? '…' : ''));
      }
      if (u.email || u.username) parts.push(u.email || u.username);
      return parts.join(' · ') || 'Teacher';
    }
    if (u.role === 'student') {
      const { grade, cls } = splitGradeClass(u.metadata?.grade || u.grade);
      const bits = [];
      if (u.studentCode) bits.push(u.studentCode);
      if (grade) bits.push(grade);
      if (cls) bits.push(`Class ${cls}`);
      return bits.join(' · ') || 'Student';
    }
    if (u.role === 'parent') {
      const kids = (u.children || []).map((c) => {
        const { grade, cls } = splitGradeClass(c.grade);
        const acad = [grade, cls].filter(Boolean).join(' / ');
        return acad ? `${c.fullName} — ${acad}` : c.fullName;
      });
      if (kids.length) return kids.join(' · ');
      return u.email || u.username || 'Parent';
    }
    return u.role || '';
  }

  function userTitle(u) {
    if (u.role === 'teacher') return teacherLabel(u);
    if (u.role === 'student') {
      const { grade, cls } = splitGradeClass(u.metadata?.grade || u.grade);
      const bits = [u.fullName || 'Student'];
      if (grade) bits.push(grade);
      if (cls) bits.push(`Class ${cls}`);
      return bits.join(' — ');
    }
    return u.fullName || 'User';
  }

  function renderUsers() {
    const list = $('adm-msg-users');
    const meta = $('adm-msg-users-meta');
    if (!list) return;
    if (meta) meta.textContent = state.total
      ? `Showing ${state.users.length ? state.offset + 1 : 0}–${state.offset + state.users.length} of ${state.total}`
      : 'No users';
    if (!state.users.length) {
      list.innerHTML = '<div class="adm-msg-empty">No users match these filters.</div>';
      return;
    }
    list.innerHTML = state.users.map((u) => {
      const active = state.selectedUser?.id === u.id ? ' active' : '';
      return `<button type="button" class="adm-msg-user${active}" data-uid="${esc(u.id)}">
        <div class="adm-msg-user-name teacher-label">${esc(userTitle(u))}</div>
        <div class="adm-msg-user-meta">${esc(userSubtitle(u))}</div>
        <div class="adm-msg-user-foot">
          <span class="adm-msg-role">${esc(u.role)}</span>
          <span class="adm-msg-count">${u.messageCount || 0} msgs</span>
          <span class="status-badge ${u.status === 'active' ? 's-active' : ''}">${esc(u.status || '')}</span>
        </div>
      </button>`;
    }).join('');
    list.querySelectorAll('[data-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = state.users.find((x) => String(x.id) === btn.getAttribute('data-uid'));
        if (u) openUser(u);
      });
    });
  }

  async function loadUsers() {
    const seq = ++state.reqSeq;
    const statusEl = $('adm-msg-users-status');
    setStatus(statusEl, 'loading', 'Loading users…');
    try {
      const res = await API.school.adminMessages.users({
        role: state.role || undefined,
        grade: state.grade || undefined,
        class: state.className || undefined,
        search: state.search || undefined,
        status: state.status || undefined,
        limit: state.limit,
        offset: state.offset,
      });
      if (seq !== state.reqSeq) return;
      state.users = res.users || [];
      state.total = res.total || 0;
      renderUsers();
      setStatus(statusEl, '', '');
      const prev = $('adm-msg-prev');
      const next = $('adm-msg-next');
      if (prev) prev.disabled = state.offset <= 0;
      if (next) next.disabled = state.offset + state.users.length >= state.total;
    } catch (e) {
      if (seq !== state.reqSeq) return;
      setStatus(statusEl, 'error', e.message || 'Failed to load users');
      state.users = [];
      renderUsers();
    }
  }

  function renderConversations() {
    const list = $('adm-msg-convos');
    if (!list) return;
    if (!state.conversations.length) {
      list.innerHTML = '<div class="adm-msg-empty">No conversations for this user.</div>';
      return;
    }
    list.innerHTML = state.conversations.map((c) => {
      const active = state.activePeerId === String(c.peerId) ? ' active' : '';
      const name = c.peerRole === 'teacher'
        ? (window.BLSSubjects?.formatTeacherLabel
          ? BLSSubjects.formatTeacherLabel(c.peerName, c.peerSubjects || [])
          : c.peerName)
        : c.peerName;
      return `<button type="button" class="adm-msg-convo${active}" data-peer="${esc(c.peerId)}">
        <div class="adm-msg-user-name teacher-label">${esc(name)}</div>
        <div class="adm-msg-user-meta">${esc(c.peerRole)} · ${esc(String(c.lastBody || c.lastSubject || '').slice(0, 80))}</div>
        <div class="adm-msg-user-foot"><span>${esc(fmt(c.lastAt))}</span><span>${c.messageCount || 0}</span></div>
      </button>`;
    }).join('');
    list.querySelectorAll('[data-peer]').forEach((btn) => {
      btn.addEventListener('click', () => openThread(btn.getAttribute('data-peer')));
    });
  }

  async function openUser(u) {
    state.selectedUser = u;
    state.activePeerId = '';
    state.threadMessages = [];
    state.searchMode = false;
    renderUsers();
    document.getElementById('adm-msg-layout')?.classList.add('show-user');
    document.getElementById('adm-msg-layout')?.classList.remove('show-thread');
    const title = $('adm-msg-panel-title');
    if (title) title.textContent = userTitle(u);
    const sub = $('adm-msg-panel-sub');
    if (sub) sub.textContent = userSubtitle(u);
    const statusEl = $('adm-msg-convos-status');
    setStatus(statusEl, 'loading', 'Loading conversations…');
    try {
      const res = await API.school.adminMessages.conversations(u.id, { limit: 50, offset: 0 });
      state.conversations = res.conversations || [];
      if (res.user) state.selectedUser = { ...u, ...res.user };
      renderConversations();
      setStatus(statusEl, '', '');
    } catch (e) {
      setStatus(statusEl, 'error', e.message || 'Failed to load conversations');
      state.conversations = [];
      renderConversations();
    }
  }

  function renderThread() {
    const el = $('adm-msg-thread');
    if (!el) return;
    if (!state.threadMessages.length) {
      el.innerHTML = '<div class="adm-msg-empty">No messages in this conversation.</div>';
      return;
    }
    const asc = [...state.threadMessages].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    el.innerHTML = asc.map((m) => {
      const mine = m.direction === 'out';
      const edited = m.editedAt ? '<span class="msg-edited">Edited</span>' : '';
      const attach = (m.attachments || []).length
        ? `<div class="msg-attach">${(m.attachments || []).map((a) =>
          `<button type="button" class="btn btn-outline btn-sm" data-file="${esc(a.url)}" data-fname="${esc(a.name || 'file')}"><i class="ti ti-paperclip"></i> ${esc(a.name || 'Attachment')}</button>`
        ).join('')}</div>`
        : '';
      return `<div class="msg-bubble ${mine ? 'mine' : 'theirs'}" data-msg-id="${esc(m.id)}" data-authored-content data-message-authored data-no-translate translate="no">
        <div class="msg-bubble-meta">${esc(m.senderName || '')} · ${esc(fmt(m.createdAt))} ${edited}</div>
        <div class="msg-bubble-body" data-msg-body style="white-space:pre-wrap;word-break:break-word;">${esc(m.body || (m.attachmentName ? '(Attachment)' : ''))}</div>
        ${attach}
      </div>`;
    }).join('');
    el.querySelectorAll('[data-file]').forEach((b) => {
      b.addEventListener('click', () => {
        BLSAuth.openFile(b.getAttribute('data-file'), b.getAttribute('data-fname'))
          .catch((e) => BLS.toast(e.message || 'Could not open file', 'error'));
      });
    });
    el.scrollTop = el.scrollHeight;
  }

  async function openThread(peerId) {
    if (!state.selectedUser?.id || !peerId) return;
    state.activePeerId = String(peerId);
    state.threadMessages = [];
    state.threadHasMore = false;
    document.getElementById('adm-msg-layout')?.classList.add('show-thread');
    renderConversations();
    const peer = state.conversations.find((c) => String(c.peerId) === String(peerId));
    const head = $('adm-msg-thread-title');
    if (head) {
      const name = peer?.peerRole === 'teacher'
        ? (window.BLSSubjects?.formatTeacherLabel
          ? BLSSubjects.formatTeacherLabel(peer.peerName, peer.peerSubjects || [])
          : peer.peerName)
        : (peer?.peerName || 'Conversation');
      head.textContent = name;
    }
    await loadThread({ reset: true });
  }

  async function loadThread({ reset = false } = {}) {
    if (!state.selectedUser?.id || !state.activePeerId || state.threadLoading) return;
    state.threadLoading = true;
    const statusEl = $('adm-msg-thread-status');
    setStatus(statusEl, 'loading', reset ? 'Loading messages…' : 'Loading older…');
    try {
      const before = (!reset && state.threadMessages.length)
        ? state.threadMessages.reduce((min, m) => {
          const t = new Date(m.createdAt).getTime();
          return Number.isFinite(t) && t < min ? t : min;
        }, Infinity)
        : null;
      const beforeIso = before && before < Infinity ? new Date(before).toISOString() : undefined;
      const res = await API.school.adminMessages.thread({
        userId: state.selectedUser.id,
        peerId: state.activePeerId,
        limit: 40,
        before: beforeIso,
      });
      const batch = res.messages || [];
      if (reset) state.threadMessages = batch;
      else {
        const ids = new Set(state.threadMessages.map((m) => String(m.id)));
        for (const m of batch) {
          if (!ids.has(String(m.id))) state.threadMessages.push(m);
        }
      }
      state.threadHasMore = !!res.hasMore;
      renderThread();
      setStatus(statusEl, '', '');
      const older = $('adm-msg-older');
      if (older) older.style.display = state.threadHasMore ? '' : 'none';
    } catch (e) {
      setStatus(statusEl, 'error', e.message || 'Failed to load thread');
    } finally {
      state.threadLoading = false;
    }
  }

  function renderMsgSearch() {
    const list = $('adm-msg-search-results');
    if (!list) return;
    if (!state.msgResults.length) {
      list.innerHTML = '<div class="adm-msg-empty">No messages found.</div>';
      return;
    }
    list.innerHTML = state.msgResults.map((m) =>
      `<button type="button" class="adm-msg-hit" data-sid="${esc(m.senderId)}" data-rid="${esc(m.recipientId)}">
        <div class="adm-msg-user-name">${esc(m.senderName)} → ${esc(m.recipientName)}</div>
        <div class="adm-msg-user-meta">${esc(m.preview || m.subject || '')}</div>
        <div class="adm-msg-user-foot"><span>${esc(fmt(m.createdAt))}</span>${m.editedAt ? '<span>Edited</span>' : ''}</div>
      </button>`
    ).join('');
    list.querySelectorAll('.adm-msg-hit').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.getAttribute('data-sid');
        const rid = btn.getAttribute('data-rid');
        // Open as conversation of sender, peer = recipient
        try {
          const res = await API.school.adminMessages.conversations(sid, { limit: 1 });
          const user = res.user;
          if (!user) throw new Error('User not found');
          state.role = user.role;
          $('adm-msg-role') && ($('adm-msg-role').value = user.role);
          await loadUsers();
          // Ensure user is selected even if not on current page
          state.selectedUser = user;
          await openUser(user);
          await openThread(rid);
        } catch (e) {
          BLS.toast(e.message || 'Could not open conversation', 'error');
        }
      });
    });
  }

  async function runMsgSearch() {
    const q = state.msgQuery.trim();
    if (q.length < 2) {
      state.msgResults = [];
      renderMsgSearch();
      return;
    }
    const statusEl = $('adm-msg-search-status');
    setStatus(statusEl, 'loading', 'Searching…');
    try {
      const res = await API.school.adminMessages.search({
        q,
        role: state.role || undefined,
        grade: state.grade || undefined,
        class: state.className || undefined,
        limit: 40,
        offset: state.msgOffset,
      });
      state.msgResults = res.messages || [];
      state.msgTotal = res.total || 0;
      renderMsgSearch();
      setStatus(statusEl, '', state.msgTotal ? `${state.msgTotal} result(s)` : '');
    } catch (e) {
      setStatus(statusEl, 'error', e.message || 'Search failed');
    }
  }

  const inbox = {
    type: 'all',
    search: '',
    date: '',
    from: '',
    to: '',
    grade: '',
    className: '',
    offset: 0,
    limit: 40,
    total: 0,
    rows: [],
    activeKey: '',
    threadMessages: [],
    threadHasMore: false,
    threadLoading: false,
    userId: '',
    peerId: '',
    debounceTimer: null,
  };

  function fillInboxGradeFilters() {
    const gradeSel = $('adm-inbox-grade');
    const classSel = $('adm-inbox-class');
    if (!gradeSel || !classSel) return;
    const levels = state.classLevels || [];
    gradeSel.innerHTML = '<option value="">All grades</option>' + levels.map((l) =>
      `<option value="${esc(l.label)}">${esc(l.label)}</option>`).join('');
    classSel.innerHTML = '<option value="">All classes</option>';
    gradeSel.onchange = () => {
      inbox.grade = gradeSel.value;
      inbox.className = '';
      const lvl = levels.find((l) => l.label === inbox.grade);
      classSel.innerHTML = '<option value="">All classes</option>' + (lvl?.sections || []).map((s) =>
        `<option value="${esc(s.label)}">${esc(s.label)}</option>`).join('');
      inbox.offset = 0;
      loadInbox();
    };
    classSel.onchange = () => {
      inbox.className = classSel.value;
      inbox.offset = 0;
      loadInbox();
    };
  }

  function renderInbox() {
    const list = $('adm-inbox-list');
    const meta = $('adm-inbox-meta');
    if (!list) return;
    if (!inbox.rows.length) {
      list.innerHTML = '<div class="adm-msg-empty">No conversations match these filters.</div>';
    } else {
      list.innerHTML = inbox.rows.map((c) => {
        const key = `${c.userId}:${c.peerId}`;
        const tLabel = c.participant1?.subjects?.length
          ? `${c.participant1.name} (${c.participant1.subjects.join(', ')})`
          : (c.participant1?.name || 'Teacher');
        const other = c.participant2 || {};
        const stu = c.studentName ? ` · Student: ${c.studentName}` : '';
        return `<button type="button" class="adm-inbox-row${inbox.activeKey === key ? ' active' : ''}" data-uid="${esc(c.userId)}" data-pid="${esc(c.peerId)}">
          <div class="adm-msg-user-name">${esc(c.pairTypeLabel || '')}</div>
          <div class="adm-inbox-meta"><strong>Teacher:</strong> ${esc(tLabel)}<br>
            <strong>${esc(other.role === 'parent' ? 'Parent' : 'Student')}:</strong> ${esc(other.name || '—')}${esc(stu)}</div>
          <div class="adm-inbox-preview">${esc(c.lastPreview || c.lastSubject || '')}</div>
          <div class="adm-msg-user-foot"><span>${esc(fmt(c.lastAt))}</span><span>${c.messageCount || 0} messages</span></div>
        </button>`;
      }).join('');
      list.querySelectorAll('.adm-inbox-row').forEach((btn) => {
        btn.addEventListener('click', () => openInboxThread(btn.getAttribute('data-uid'), btn.getAttribute('data-pid')));
      });
    }
    if (meta) {
      const start = inbox.total ? inbox.offset + 1 : 0;
      const end = Math.min(inbox.offset + inbox.rows.length, inbox.total);
      meta.textContent = inbox.total ? `${start}–${end} of ${inbox.total}` : '0';
    }
  }

  async function loadInbox() {
    const statusEl = $('adm-inbox-status');
    setStatus(statusEl, 'loading', 'Loading conversations…');
    try {
      const params = {
        type: inbox.type || 'all',
        search: inbox.search || undefined,
        date: inbox.date && inbox.date !== 'custom' ? inbox.date : undefined,
        from: inbox.date === 'custom' && inbox.from ? `${inbox.from}T00:00:00` : undefined,
        to: inbox.date === 'custom' && inbox.to ? `${inbox.to}T23:59:59` : undefined,
        grade: inbox.grade || undefined,
        class: inbox.className || undefined,
        limit: inbox.limit,
        offset: inbox.offset,
      };
      const res = await API.school.adminMessages.inbox(params);
      inbox.rows = res.conversations || [];
      inbox.total = res.total || 0;
      renderInbox();
      setStatus(statusEl, '', '');
    } catch (e) {
      setStatus(statusEl, 'error', e.message || 'Failed to load inbox');
      inbox.rows = [];
      renderInbox();
    }
  }

  function renderInboxThread() {
    const el = $('adm-inbox-thread');
    if (!el) return;
    if (!inbox.threadMessages.length) {
      el.innerHTML = '<div class="adm-msg-empty">No messages in this conversation.</div>';
      return;
    }
    const asc = [...inbox.threadMessages].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    el.innerHTML = asc.map((m) => {
      const edited = m.editedAt ? '<span class="msg-edited">Edited</span>' : '';
      const role = m.senderRole ? ` · ${m.senderRole}` : '';
      const attach = (m.attachments || []).length
        ? `<div class="msg-attach">${(m.attachments || []).map((a) =>
          `<button type="button" class="btn btn-outline btn-sm" data-file="${esc(a.url)}" data-fname="${esc(a.name || 'file')}"><i class="ti ti-paperclip"></i> ${esc(a.name || 'Attachment')}</button>`
        ).join('')}</div>`
        : '';
      return `<div class="msg-bubble theirs" data-msg-id="${esc(m.id)}" data-authored-content data-message-authored data-no-translate translate="no">
        <div class="msg-bubble-meta"><strong>${esc(m.senderName || '')}</strong>${esc(role)} · ${esc(fmt(m.createdAt))} ${edited}</div>
        <div class="msg-bubble-body" data-msg-body style="white-space:pre-wrap;word-break:break-word;">${esc(m.body || (m.attachmentName ? '(Attachment)' : ''))}</div>
        ${attach}
      </div>`;
    }).join('');
    el.querySelectorAll('[data-file]').forEach((b) => {
      b.addEventListener('click', () => {
        BLSAuth.openFile(b.getAttribute('data-file'), b.getAttribute('data-fname'))
          .catch((e) => BLS.toast(e.message || 'Could not open file', 'error'));
      });
    });
    el.scrollTop = el.scrollHeight;
  }

  async function loadInboxThread({ reset = false } = {}) {
    if (!inbox.userId || !inbox.peerId || inbox.threadLoading) return;
    inbox.threadLoading = true;
    const statusEl = $('adm-inbox-thread-status');
    setStatus(statusEl, 'loading', reset ? 'Loading messages…' : 'Loading older…');
    try {
      const before = (!reset && inbox.threadMessages.length)
        ? inbox.threadMessages.reduce((min, m) => {
          const t = new Date(m.createdAt).getTime();
          return Number.isFinite(t) && t < min ? t : min;
        }, Infinity)
        : null;
      const beforeIso = before && before < Infinity ? new Date(before).toISOString() : undefined;
      const res = await API.school.adminMessages.thread({
        userId: inbox.userId,
        peerId: inbox.peerId,
        limit: 50,
        before: beforeIso,
      });
      const batch = res.messages || [];
      if (reset) inbox.threadMessages = batch;
      else {
        const ids = new Set(inbox.threadMessages.map((m) => String(m.id)));
        for (const m of batch) {
          if (!ids.has(String(m.id))) inbox.threadMessages.push(m);
        }
      }
      inbox.threadHasMore = !!res.hasMore;
      renderInboxThread();
      setStatus(statusEl, '', '');
      const older = $('adm-inbox-older');
      if (older) older.style.display = inbox.threadHasMore ? '' : 'none';
    } catch (e) {
      setStatus(statusEl, 'error', e.message || 'Failed to load thread');
    } finally {
      inbox.threadLoading = false;
    }
  }

  async function openInboxThread(userId, peerId) {
    inbox.userId = userId;
    inbox.peerId = peerId;
    inbox.activeKey = `${userId}:${peerId}`;
    inbox.threadMessages = [];
    document.getElementById('adm-monitor-grid')?.classList.add('show-thread');
    renderInbox();
    const row = inbox.rows.find((c) => String(c.userId) === String(userId) && String(c.peerId) === String(peerId));
    const title = $('adm-inbox-thread-title');
    const sub = $('adm-inbox-thread-sub');
    if (title) {
      title.textContent = row
        ? `${row.participant1?.name || 'Teacher'} ↔ ${row.participant2?.name || 'Peer'}`
        : 'Conversation';
    }
    if (sub) {
      const bits = [row?.pairTypeLabel, row?.studentName ? `Student: ${row.studentName}` : null].filter(Boolean);
      sub.textContent = bits.join(' · ');
    }
    await loadInboxThread({ reset: true });
  }

  function wireInbox() {
    const q = $('adm-inbox-q');
    q?.addEventListener('input', () => {
      clearTimeout(inbox.debounceTimer);
      inbox.debounceTimer = setTimeout(() => {
        inbox.search = q.value.trim();
        inbox.offset = 0;
        loadInbox();
      }, 300);
    });
    $('adm-inbox-type')?.addEventListener('change', (e) => {
      inbox.type = e.target.value;
      inbox.offset = 0;
      loadInbox();
    });
    $('adm-inbox-date')?.addEventListener('change', (e) => {
      inbox.date = e.target.value;
      const custom = inbox.date === 'custom';
      const from = $('adm-inbox-from');
      const to = $('adm-inbox-to');
      if (from) from.style.display = custom ? '' : 'none';
      if (to) to.style.display = custom ? '' : 'none';
      inbox.offset = 0;
      if (!custom) loadInbox();
    });
    $('adm-inbox-from')?.addEventListener('change', (e) => {
      inbox.from = e.target.value;
      inbox.offset = 0;
      loadInbox();
    });
    $('adm-inbox-to')?.addEventListener('change', (e) => {
      inbox.to = e.target.value;
      inbox.offset = 0;
      loadInbox();
    });
    $('adm-inbox-refresh')?.addEventListener('click', () => loadInbox());
    $('adm-inbox-prev')?.addEventListener('click', () => {
      inbox.offset = Math.max(0, inbox.offset - inbox.limit);
      loadInbox();
    });
    $('adm-inbox-next')?.addEventListener('click', () => {
      inbox.offset += inbox.limit;
      loadInbox();
    });
    $('adm-inbox-back')?.addEventListener('click', () => {
      document.getElementById('adm-monitor-grid')?.classList.remove('show-thread');
      inbox.activeKey = '';
      renderInbox();
    });
    $('adm-inbox-older')?.addEventListener('click', () => loadInboxThread({ reset: false }));
  }

  function wire() {
    $('adm-msg-role')?.addEventListener('change', (e) => {
      state.role = e.target.value;
      state.offset = 0;
      loadUsers();
    });
    $('adm-msg-status')?.addEventListener('change', (e) => {
      state.status = e.target.value;
      state.offset = 0;
      loadUsers();
    });
    const search = $('adm-msg-search');
    search?.addEventListener('input', () => {
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        state.search = search.value.trim();
        state.offset = 0;
        loadUsers();
      }, 300);
    });
    $('adm-msg-prev')?.addEventListener('click', () => {
      state.offset = Math.max(0, state.offset - state.limit);
      loadUsers();
    });
    $('adm-msg-next')?.addEventListener('click', () => {
      state.offset += state.limit;
      loadUsers();
    });
    $('adm-msg-back-users')?.addEventListener('click', () => {
      document.getElementById('adm-msg-layout')?.classList.remove('show-user', 'show-thread');
      state.selectedUser = null;
      state.activePeerId = '';
      renderUsers();
    });
    $('adm-msg-back-convos')?.addEventListener('click', () => {
      document.getElementById('adm-msg-layout')?.classList.remove('show-thread');
      state.activePeerId = '';
      renderConversations();
    });
    $('adm-msg-older')?.addEventListener('click', () => loadThread({ reset: false }));
    const msgQ = $('adm-msg-q');
    $('adm-msg-q-btn')?.addEventListener('click', () => {
      state.msgQuery = msgQ?.value || '';
      state.msgOffset = 0;
      runMsgSearch();
    });
    msgQ?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        state.msgQuery = msgQ.value || '';
        state.msgOffset = 0;
        runMsgSearch();
      }
    });
  }

  async function boot() {
    wire();
    wireInbox();
    try {
      const res = await API.school.classLevels.list();
      state.classLevels = res.levels || [];
    } catch {
      state.classLevels = window.BLSClassLevels?.CLASS_LEVELS || [];
    }
    if (state.classLevels.length && !state.classLevels[0].label && window.BLSClassLevels?.CLASS_LEVELS) {
      state.classLevels = BLSClassLevels.CLASS_LEVELS;
    }
    fillGradeClassFilters();
    fillInboxGradeFilters();
    document.body.classList.add('adm-tab-monitor');
    document.body.classList.remove('adm-tab-sent', 'adm-tab-directory');
    await loadInbox();
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('adm-msg-layout') && !document.getElementById('adm-monitor-panel')) return;
    boot().catch((e) => {
      setStatus($('adm-inbox-status') || $('adm-msg-users-status'), 'error', e.message || 'Failed to start');
    });
  });
})();

/* Admin Compose & Send + Admin Sent history. Recipient count/scope always come from the server. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const fmt = (d) => {
    if (!d) return '';
    if (window.BLSApp?.formatDateTime) return BLSApp.formatDateTime(d);
    try {
      return new Date(d).toLocaleString('en-GB', {
        timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
      });
    } catch { return String(d); }
  };
  const newRequestId = () => (window.crypto?.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

  const cmp = {
    mode: 'users',
    selected: new Map(),
    autoParentExclusions: new Set(),
    stage: '',
    grade: '',
    className: '',
    files: [],
    preview: null,
    previewSeq: 0,
    previewTimer: null,
    searchSeq: 0,
    searchTimer: null,
    sending: false,
    requestId: newRequestId(),
  };
  const sent = { offset: 0, limit: 15, total: 0, rows: [], activeId: '', detailOffset: 0 };

  function types() {
    return [...document.querySelectorAll('#cmp-types input:checked')].map((i) => i.value);
  }

  function labelForUser(u) {
    const name = u.fullName || 'User';
    if (u.role === 'teacher') {
      const subs = (u.subjects || []).filter(Boolean);
      return subs.length ? `${name} — Teacher — ${subs.join(', ')}` : `${name} — Teacher`;
    }
    if (u.role === 'student') {
      const [g, c] = String(u.metadata?.grade || u.grade || '').split(/\s*—\s*/);
      return [name, 'Student', g, c ? `Class ${c.toUpperCase()}` : ''].filter(Boolean).join(' — ');
    }
    if (u.role === 'parent') {
      const kids = (u.children || []).map((k) => k.fullName).filter(Boolean);
      return kids.length ? `${name} — Parent — Parent of ${kids.join(', ')}` : `${name} — Parent`;
    }
    return name;
  }

  function levelPool() {
    const CL = window.BLSClassLevels;
    if (!CL) return [];
    return CL.levelsForUser ? CL.levelsForUser(window.BLSAuth?.currentUser || null) : CL.CLASS_LEVELS;
  }

  function fillScopeSelects() {
    const CL = window.BLSClassLevels || {};
    const pool = levelPool();
    const poolIds = new Set(pool.map((l) => l.id));
    const stages = (CL.STAGES || []).filter((s) => s.levelIds.some((id) => poolIds.has(id)));
    const stageSel = $('cmp-stage');
    const gradeSel = $('cmp-grade');
    const classSel = $('cmp-class');
    stageSel.innerHTML = '<option value="">All stages</option>'
      + stages.map((s) => `<option value="${esc(s.id)}"${cmp.stage === s.id ? ' selected' : ''}>${esc(s.label)}</option>`).join('');
    const grades = cmp.stage && CL.levelsForStage ? CL.levelsForStage(cmp.stage, pool) : pool;
    gradeSel.innerHTML = '<option value="">All grades</option>'
      + grades.map((l) => `<option value="${esc(l.label)}"${cmp.grade === l.label ? ' selected' : ''}>${esc(l.label)}</option>`).join('');
    const level = pool.find((l) => l.label === cmp.grade);
    classSel.innerHTML = '<option value="">All classes</option>'
      + (level?.sections || []).map((s) => `<option value="${esc(s.id)}"${cmp.className === s.id ? ' selected' : ''}>${esc(s.label.toUpperCase())}</option>`).join('');
    classSel.disabled = !level;
  }

  function payload() {
    const base = { recipientMode: cmp.mode, recipientTypes: types() };
    if (cmp.mode === 'users') return { ...base, userIds: [...cmp.selected.keys()] };
    return {
      ...base,
      stage: cmp.stage || undefined,
      grade: cmp.grade || undefined,
      class: cmp.className || undefined,
    };
  }

  function syncAutoParents() {
    const wanted = new Map();
    for (const student of cmp.selected.values()) {
      if (student.role !== 'student') continue;
      for (const parent of student.parents || []) {
        const id = String(parent.id || '');
        if (!id || cmp.autoParentExclusions.has(id)) continue;
        if (!wanted.has(id)) wanted.set(id, { id, fullName: parent.fullName || 'Parent', studentIds: [], studentNames: [] });
        const link = wanted.get(id);
        link.studentIds.push(String(student.id));
        link.studentNames.push(student.fullName || student.label || 'Student');
      }
    }
    for (const [id, selected] of [...cmp.selected.entries()]) {
      if (selected.role !== 'parent' || selected.manual) continue;
      const link = wanted.get(id);
      if (!link) { cmp.selected.delete(id); continue; }
      selected.autoFor = link.studentIds;
      selected.fullName = link.fullName;
      selected.label = `${link.fullName} — Parent — Parent of ${link.studentNames.join(', ')}`;
    }
    for (const [id, link] of wanted) {
      const existing = cmp.selected.get(id);
      if (existing) {
        if (existing.role === 'parent') existing.autoFor = link.studentIds;
        continue;
      }
      cmp.selected.set(id, {
        id, role: 'parent', fullName: link.fullName, label: `${link.fullName} — Parent — Parent of ${link.studentNames.join(', ')}`,
        manual: false, autoFor: link.studentIds,
      });
    }
  }

  function removeSelected(id) {
    const selected = cmp.selected.get(id);
    if (!selected) return;
    cmp.selected.delete(id);
    if (selected.role === 'parent') cmp.autoParentExclusions.add(id);
    if (selected.role === 'student') syncAutoParents();
    renderChips();
    const q = $('cmp-search')?.value.trim() || '';
    if (cmp.mode === 'users' && q.length >= 2) runSearch(q);
    else renderResults(null);
    schedulePreview();
  }

  function selectUser(user) {
    const id = String(user.id);
    if (user.role === 'parent') cmp.autoParentExclusions.delete(id);
    const parents = user.role === 'student' && Array.isArray(user.parents) ? user.parents : [];
    cmp.selected.set(id, {
      id, role: user.role, fullName: user.fullName || '', label: labelForUser(user),
      manual: true, parents,
    });
    if (user.role === 'student') syncAutoParents();
    renderChips();
    schedulePreview();
  }

  function renderChips() {
    const box = $('cmp-chips');
    box.innerHTML = [...cmp.selected.values()].map((u) =>
      `<span class="cmp-chip" title="${esc(u.label)}"><span>${esc(u.label)}</span><button type="button" data-rm="${esc(u.id)}" aria-label="Remove">&times;</button></span>`
    ).join('');
    box.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => removeSelected(b.getAttribute('data-rm'))));
  }

  function renderCount() {
    const el = $('cmp-count');
    const p = cmp.preview;
    if (!p) {
      el.innerHTML = cmp.mode === 'users' && !cmp.selected.size
        ? 'Select recipients to see the count.'
        : 'Calculating recipients…';
      return;
    }
    if (p.error) {
      el.innerHTML = `<div class="warn">${esc(p.error)}</div>`;
      return;
    }
    const parts = [];
    if (p.byRole?.teacher) parts.push(`${p.byRole.teacher} teacher${p.byRole.teacher === 1 ? '' : 's'}`);
    if (p.byRole?.student) parts.push(`${p.byRole.student} student${p.byRole.student === 1 ? '' : 's'}`);
    if (p.byRole?.parent) parts.push(`${p.byRole.parent} parent${p.byRole.parent === 1 ? '' : 's'}`);
    const sample = (p.sample || []).slice(0, 5).map((u) => esc(u.label)).join('<br/>');
    el.innerHTML = `<strong>${p.count}</strong> unique recipient${p.count === 1 ? '' : 's'}`
      + (parts.length ? ` · ${esc(parts.join(' · '))}` : '')
      + `<div style="font-size:12px;color:#667;margin-top:2px;">Scope: ${esc(p.scope?.label || '')}</div>`
      + (sample ? `<div style="font-size:11px;color:#667;margin-top:6px;">e.g.<br/>${sample}${p.count > 5 ? '<br/>…' : ''}</div>` : '')
      + (p.warnings || []).map((w) => `<div class="warn">${esc(w)}</div>`).join('');
  }

  function schedulePreview() {
    clearTimeout(cmp.previewTimer);
    cmp.preview = null;
    if (cmp.mode === 'users' && !cmp.selected.size) { renderCount(); return; }
    if (cmp.mode === 'scope' && !types().length) {
      cmp.preview = { error: 'Choose at least one recipient type.' };
      renderCount();
      return;
    }
    renderCount();
    cmp.previewTimer = setTimeout(runPreview, 300);
  }

  async function runPreview() {
    const seq = ++cmp.previewSeq;
    try {
      const res = await API.school.adminMessages.recipientPreview(payload());
      if (seq !== cmp.previewSeq) return null;
      cmp.preview = res;
    } catch (e) {
      if (seq !== cmp.previewSeq) return null;
      cmp.preview = { error: e.message || 'Could not calculate recipients' };
    }
    renderCount();
    return cmp.preview;
  }

  function renderResults(users) {
    const box = $('cmp-results');
    if (!users) { box.classList.remove('show'); box.innerHTML = ''; return; }
    box.classList.add('show');
    if (!users.length) { box.innerHTML = '<div class="adm-msg-empty">No matching users.</div>'; return; }
    box.innerHTML = users.map((u) => {
      const picked = cmp.selected.has(String(u.id));
      return `<button type="button" class="cmp-result" data-pick="${esc(u.id)}"${picked ? ' disabled' : ''}>${esc(labelForUser(u))}${picked ? ' ✓' : ''}</button>`;
    }).join('');
    box.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => {
      const u = users.find((x) => String(x.id) === b.getAttribute('data-pick'));
      if (!u) return;
      selectUser(u);
      renderResults(users);
    }));
  }

  async function runSearch(q) {
    const seq = ++cmp.searchSeq;
    const roles = types();
    if (!roles.length) { renderResults([]); return; }
    try {
      const res = await API.school.adminMessages.users({ roles: roles.join(','), search: q, status: 'active', limit: 20 });
      if (seq !== cmp.searchSeq) return;
      renderResults(res.users || []);
    } catch (e) {
      if (seq !== cmp.searchSeq) return;
      $('cmp-results').classList.add('show');
      $('cmp-results').innerHTML = `<div class="adm-msg-empty">${esc(e.message || 'Search failed')}</div>`;
    }
  }

  function setMode(mode) {
    cmp.mode = mode === 'scope' ? 'scope' : 'users';
    $('cmp-users-block').style.display = cmp.mode === 'users' ? '' : 'none';
    $('cmp-scope-block').style.display = cmp.mode === 'scope' ? '' : 'none';
    schedulePreview();
  }

  function showResult(kind, html) {
    const el = $('cmp-result');
    el.className = `cmp-result-box ${kind || ''}`;
    el.innerHTML = html || '';
  }

  function resetCompose() {
    cmp.selected.clear();
    cmp.autoParentExclusions.clear();
    cmp.stage = ''; cmp.grade = ''; cmp.className = '';
    cmp.files = [];
    cmp.preview = null;
    cmp.requestId = newRequestId();
    $('cmp-subject').value = '';
    $('cmp-body').value = '';
    $('cmp-files').value = '';
    $('cmp-files-list').textContent = '';
    $('cmp-search').value = '';
    renderResults(null);
    renderChips();
    fillScopeSelects();
    renderCount();
  }

  function openCompose() {
    showResult('', '');
    fillScopeSelects();
    renderCount();
    BLS.openModal('adm-compose');
    setTimeout(() => $('cmp-search')?.focus(), 50);
  }

  function askConfirm(count) {
    return new Promise((resolve) => {
      $('cmp-confirm-text').textContent = `You are about to send this message to ${count} recipient${count === 1 ? '' : 's'}.`;
      const ok = $('cmp-confirm-ok');
      const cancel = $('cmp-confirm-cancel');
      const done = (v) => {
        ok.onclick = null; cancel.onclick = null;
        BLS.closeModal('adm-compose-confirm');
        resolve(v);
      };
      ok.onclick = () => done(true);
      cancel.onclick = () => done(false);
      BLS.openModal('adm-compose-confirm');
    });
  }

  async function send() {
    if (cmp.sending) return;
    const subject = $('cmp-subject').value.trim();
    const body = $('cmp-body').value.trim();
    if (!subject) { showResult('err', 'Subject is required.'); return; }
    if (!body && !cmp.files.length) { showResult('err', 'Write a message or attach a file.'); return; }
    if (cmp.mode === 'users' && !cmp.selected.size) { showResult('err', 'Select at least one recipient.'); return; }

    const btn = $('cmp-send');
    cmp.sending = true;
    btn.disabled = true;
    showResult('', '');
    try {
      clearTimeout(cmp.previewTimer);
      const preview = await runPreview();
      if (!preview || preview.error) throw new Error(preview?.error || 'Could not calculate recipients');
      if (!preview.count) throw new Error('No active recipients match this selection.');
      if (preview.count > 1 && !(await askConfirm(preview.count))) return;

      btn.innerHTML = '<i class="ti ti-loader"></i> Sending…';
      const res = await API.school.adminMessages.send({
        ...payload(),
        subject,
        body,
        confirmed: true,
        expectedCount: preview.count,
        clientRequestId: cmp.requestId,
      }, cmp.files);

      const fails = res.failures || [];
      let html = `Message sent to <strong>${res.sentCount}</strong> recipient${res.sentCount === 1 ? '' : 's'}.`;
      if (res.failedCount) {
        html += ` <strong>${res.failedCount}</strong> failed.<ul style="margin:6px 0 0 18px;padding:0;">`
          + fails.slice(0, 10).map((f) => `<li>${esc(f.label || f.userId)} — ${esc(f.reason)}</li>`).join('')
          + '</ul>';
      }
      if (res.notificationWarning) html += `<div style="margin-top:4px;">${esc(res.notificationWarning)}</div>`;
      BLS.toast(`Message sent to ${res.sentCount} recipient${res.sentCount === 1 ? '' : 's'}`, 'success');
      resetCompose();
      showResult(res.failedCount ? 'err' : 'ok', html);
      if (document.body.classList.contains('adm-tab-sent')) loadSent();
    } catch (e) {
      showResult('err', esc(e.message || 'Send failed'));
      if (/recipient list changed/i.test(e.message || '')) schedulePreview();
    } finally {
      cmp.sending = false;
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-send"></i> Send';
    }
  }

  function badge(status) {
    const s = String(status || 'sent');
    return `<span class="adm-sent-badge ${esc(s)}">${esc(s)}</span>`;
  }

  function renderSentList() {
    const list = $('adm-sent-list');
    $('adm-sent-meta').textContent = sent.total
      ? `${sent.offset + 1}–${sent.offset + sent.rows.length} of ${sent.total}` : 'No sent messages';
    $('adm-sent-prev').disabled = sent.offset <= 0;
    $('adm-sent-next').disabled = sent.offset + sent.rows.length >= sent.total;
    if (!sent.rows.length) {
      list.innerHTML = '<div class="adm-msg-empty">Nothing sent from Compose yet.</div>';
      return;
    }
    list.innerHTML = sent.rows.map((b) => `<button type="button" class="adm-sent-row${sent.activeId === b.id ? ' active' : ''}" data-batch="${esc(b.id)}">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
        <div class="adm-msg-user-name">${esc(b.subject)}</div>${badge(b.status)}
      </div>
      <div class="adm-msg-user-meta">${esc(b.preview || '')}</div>
      <div class="adm-msg-user-foot">
        <span>${esc(fmt(b.createdAt))}</span>
        <span>${esc(b.scopeLabel || '')}${(b.recipientTypes || []).length ? ` · ${esc(b.recipientTypes.join(', '))}` : ''}</span>
        <span>${b.sentCount}/${b.recipientCount} delivered</span>
        ${b.failedCount ? `<span style="color:#B3261E;">${b.failedCount} failed</span>` : ''}
        <span>${b.readCount || 0} read</span>
        ${b.attachmentCount ? `<span><i class="ti ti-paperclip"></i>${b.attachmentCount}</span>` : ''}
      </div>
    </button>`).join('');
    list.querySelectorAll('[data-batch]').forEach((btn) => btn.addEventListener('click', () => {
      sent.activeId = btn.getAttribute('data-batch');
      sent.detailOffset = 0;
      renderSentList();
      loadSentDetail();
    }));
  }

  async function loadSent() {
    const st = $('adm-sent-status');
    st.className = 'adm-msg-status is-loading'; st.textContent = 'Loading…'; st.style.display = 'block';
    try {
      const res = await API.school.adminMessages.sent({ limit: sent.limit, offset: sent.offset });
      sent.rows = res.batches || [];
      sent.total = res.total || 0;
      st.style.display = 'none';
      renderSentList();
    } catch (e) {
      st.className = 'adm-msg-status is-error'; st.textContent = e.message || 'Failed to load sent messages';
    }
  }

  async function loadSentDetail() {
    const box = $('adm-sent-detail');
    if (!sent.activeId) return;
    box.innerHTML = '<div class="adm-msg-empty">Loading…</div>';
    try {
      const res = await API.school.adminMessages.sentDetail(sent.activeId, { limit: 50, offset: sent.detailOffset });
      const b = res.batch;
      const attach = (b.attachments || []).map((a) =>
        `<button type="button" class="btn btn-outline btn-sm" data-file="${esc(a.url)}" data-fname="${esc(a.name || 'file')}"><i class="ti ti-paperclip"></i> ${esc(a.name || 'Attachment')}</button>`).join(' ');
      const fails = (b.failures || []).map((f) => `<li>${esc(f.label)} — ${esc(f.reason)}</li>`).join('');
      const more = res.offset + res.recipients.length < res.recipientsTotal;
      box.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
          <h4 style="margin:0;">${esc(b.subject)}</h4>${badge(b.status)}
        </div>
        <div class="adm-msg-user-meta">${esc(fmt(b.createdAt))} · by ${esc(b.senderName || '')} · ${esc(b.scopeLabel || '')}</div>
        <div style="white-space:pre-wrap;word-break:break-word;margin:10px 0;font-size:14px;">${esc(b.body || '')}</div>
        ${attach ? `<div style="margin-bottom:10px;">${attach}</div>` : ''}
        <div class="cmp-count">Recipients: <strong>${b.recipientCount}</strong> · Delivered: <strong>${b.sentCount}</strong>
          · Failed: <strong>${b.failedCount}</strong> · Read: <strong>${b.readCount || 0}</strong> · Notified: <strong>${b.notifiedCount}</strong></div>
        ${fails ? `<div style="margin-top:10px;"><strong style="font-size:13px;">Failures</strong><ul style="font-size:12px;margin:4px 0 0 18px;padding:0;">${fails}</ul></div>` : ''}
        <div style="margin-top:12px;font-size:13px;font-weight:700;">Recipients (${res.offset + 1}–${res.offset + res.recipients.length} of ${res.recipientsTotal})</div>
        <div style="max-height:320px;overflow:auto;margin-top:6px;">
          ${res.recipients.map((r) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #F0F2F7;font-size:12px;">
            <span>${esc(r.label)}</span><span style="color:${r.read ? '#146C2E' : '#889'};white-space:nowrap;">${r.read ? 'Read' : 'Unread'}${r.editedAt ? ' · Edited' : ''}</span></div>`).join('')}
        </div>
        <div class="adm-msg-pager" style="padding:8px 0 0;border:none;">
          <button type="button" class="btn btn-outline btn-sm" id="adm-sent-rprev"${res.offset <= 0 ? ' disabled' : ''}>Prev</button>
          <button type="button" class="btn btn-outline btn-sm" id="adm-sent-rnext"${more ? '' : ' disabled'}>Next</button>
        </div>`;
      box.querySelectorAll('[data-file]').forEach((btn) => btn.addEventListener('click', () => {
        BLSAuth.openFile(btn.getAttribute('data-file'), btn.getAttribute('data-fname'))
          .catch((e) => BLS.toast(e.message || 'Could not open file', 'error'));
      }));
      $('adm-sent-rprev')?.addEventListener('click', () => { sent.detailOffset = Math.max(0, sent.detailOffset - 50); loadSentDetail(); });
      $('adm-sent-rnext')?.addEventListener('click', () => { sent.detailOffset += 50; loadSentDetail(); });
    } catch (e) {
      box.innerHTML = `<div class="adm-msg-empty">${esc(e.message || 'Failed to load')}</div>`;
    }
  }

  function setTab(tab) {
    document.body.classList.toggle('adm-tab-sent', tab === 'sent');
    document.body.classList.toggle('adm-tab-directory', tab === 'directory');
    document.body.classList.toggle('adm-tab-monitor', tab === 'monitor');
    document.querySelectorAll('.adm-msg-tab').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === tab));
    if (tab === 'sent') loadSent();
    if (tab === 'monitor') document.getElementById('adm-inbox-refresh')?.click();
    if (tab === 'directory') document.getElementById('adm-msg-role')?.dispatchEvent(new Event('change'));
  }

  function wire() {
    $('adm-new-msg').addEventListener('click', openCompose);
    document.querySelectorAll('[data-close-compose]').forEach((b) => b.addEventListener('click', () => BLS.closeModal('adm-compose')));
    document.querySelectorAll('.adm-msg-tab').forEach((b) => b.addEventListener('click', () => setTab(b.getAttribute('data-tab'))));
    document.querySelectorAll('#cmp-mode input').forEach((r) => r.addEventListener('change', () => setMode(r.value)));
    document.querySelectorAll('#cmp-types input').forEach((c) => c.addEventListener('change', () => {
      const q = $('cmp-search').value.trim();
      if (cmp.mode === 'users' && q) runSearch(q);
      schedulePreview();
    }));
    $('cmp-search').addEventListener('input', () => {
      clearTimeout(cmp.searchTimer);
      const q = $('cmp-search').value.trim();
      if (q.length < 2) { renderResults(null); return; }
      cmp.searchTimer = setTimeout(() => runSearch(q), 300);
    });
    $('cmp-stage').addEventListener('change', (e) => {
      cmp.stage = e.target.value; cmp.grade = ''; cmp.className = '';
      fillScopeSelects(); schedulePreview();
    });
    $('cmp-grade').addEventListener('change', (e) => {
      cmp.grade = e.target.value; cmp.className = '';
      fillScopeSelects(); schedulePreview();
    });
    $('cmp-class').addEventListener('change', (e) => {
      cmp.className = e.target.value;
      schedulePreview();
    });
    $('cmp-files').addEventListener('change', (e) => {
      cmp.files = [...(e.target.files || [])].slice(0, 10);
      $('cmp-files-list').textContent = cmp.files.length
        ? cmp.files.map((f) => `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`).join(' · ')
        : '';
    });
    $('cmp-send').addEventListener('click', send);
    $('adm-sent-prev').addEventListener('click', () => { sent.offset = Math.max(0, sent.offset - sent.limit); loadSent(); });
    $('adm-sent-next').addEventListener('click', () => { sent.offset += sent.limit; loadSent(); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!$('adm-new-msg') || !$('adm-compose')) return;
    wire();
    fillScopeSelects();
  });
})();
