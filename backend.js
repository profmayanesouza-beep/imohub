/* Ìmọ̀ Hub · ligação com o back-end (Supabase).
   Para ligar o login de verdade, preencha as duas linhas abaixo com os dados do projeto
   (Project URL e chave anon/publishable). Com elas vazias, o site funciona em MODO DEMONSTRAÇÃO:
   tudo fica salvo só neste aparelho, para testar. */
window.IMO_CONFIG = {
  url: 'https://ejjzykzlqqjmbvxlddnk.supabase.co',
  key: 'sb_publishable_HXUI3M31eBUTef21CCFe-Q_Dmrkc00B'
};

window.Backend = (() => {
  const C = window.IMO_CONFIG, demo = !(C.url && C.key);
  const SK = 'imoSessao';
  let sess = null, prof = null;
  const listeners = [];
  const emit = () => listeners.forEach(f => { try { f() } catch (e) {} });
  const store = {
    get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} },
    del: k => { try { localStorage.removeItem(k) } catch (e) {} }
  };
  const ERR = {
    invalid_credentials: 'E-mail ou senha incorretos.',
    email_not_confirmed: 'Falta confirmar o e-mail: abra a mensagem que enviamos e toque no link.',
    user_already_exists: 'Já existe um cadastro com este e-mail. Use "Entrar" ou "Esqueci a senha".',
    weak_password: 'A senha precisa ter pelo menos 6 caracteres.',
    over_email_send_rate_limit: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
    rede: 'Sem conexão com o servidor. Confira a internet e tente de novo.'
  };
  const errMsg = j => {
    const code = j && (j.error_code || j.code || j.error);
    const txt = (j && (j.msg || j.message || j.error_description)) || '';
    if (ERR[code]) return ERR[code];
    if (/already registered|already exists/i.test(txt)) return ERR.user_already_exists;
    if (/invalid login/i.test(txt)) return ERR.invalid_credentials;
    if (/not confirmed/i.test(txt)) return ERR.email_not_confirmed;
    if (/at least 6|weak/i.test(txt)) return ERR.weak_password;
    return 'Não deu certo agora. Tente de novo em instantes.';
  };
  const backTo = () => location.origin + location.pathname;

  /* ---------------- Supabase de verdade ---------------- */
  async function req(path, { method = 'GET', body, auth = true, prefer } = {}) {
    if (auth) await fresh();
    const h = { apikey: C.key, 'Content-Type': 'application/json' };
    if (auth && sess) h.Authorization = 'Bearer ' + sess.access_token;
    if (prefer) h.Prefer = prefer;
    let r;
    try { r = await fetch(C.url.replace(/\/$/, '') + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }) }
    catch (e) { return { ok: false, error: ERR.rede } }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null } catch (e) {}
    if (!r.ok) {
      if (r.status === 401 && auth && sess) { sess = null; prof = null; store.del(SK); emit() }
      return { ok: false, error: errMsg(j), raw: j };
    }
    return { ok: true, data: j };
  }
  function keep(j) {
    sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() / 1000 + (j.expires_in || 3600), user: j.user };
    store.set(SK, sess);
  }
  async function fresh() {
    if (!sess || sess.expires_at - 60 > Date.now() / 1000) return;
    const r = await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: sess.refresh_token } });
    if (r.ok) keep(r.data); else { sess = null; prof = null; store.del(SK) }
  }
  const real = {
    async signUp(f) {
      const r = await req('/auth/v1/signup?redirect_to=' + encodeURIComponent(backTo()), { method: 'POST', auth: false, body: {
        email: f.email, password: f.senha,
        data: { nome_aluno: f.nome_aluno, idade: f.idade, responsavel: f.responsavel, whatsapp: f.whatsapp, consentimento: !!f.consentimento } } });
      if (!r.ok) return r;
      if (r.data && r.data.access_token) { keep(r.data); await this.loadProfile(); return { ok: true, confirm: false } }
      if (r.data && r.data.identities && r.data.identities.length === 0) return { ok: false, error: ERR.user_already_exists };
      return { ok: true, confirm: true };
    },
    async signIn(email, senha) {
      const r = await req('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password: senha } });
      if (!r.ok) return r;
      keep(r.data); await this.loadProfile(); emit(); return { ok: true };
    },
    async signOut() { if (sess) await req('/auth/v1/logout', { method: 'POST' }); sess = null; prof = null; store.del(SK); emit() },
    google(dest) {
      try { sessionStorage.setItem('imoVolta', dest || '#aluno') } catch (e) {}
      location.href = C.url.replace(/\/$/, '') + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(location.origin + location.pathname);
    },
    async updateProfile(f) { const r = await req('/rest/v1/profiles?id=eq.' + sess.user.id, { method: 'PATCH', prefer: 'return=minimal', body: f }); if (r.ok) { await this.loadProfile(); emit() } return r },
    async recover(email) { return req('/auth/v1/recover?redirect_to=' + encodeURIComponent(backTo()), { method: 'POST', auth: false, body: { email } }) },
    async setPassword(senha) { return req('/auth/v1/user', { method: 'PUT', body: { password: senha } }) },
    async loadProfile() {
      if (!sess) { prof = null; return null }
      const r = await req('/rest/v1/profiles?select=*&id=eq.' + sess.user.id);
      prof = r.ok && r.data && r.data[0] ? r.data[0] : null; return prof;
    },
    async progressoMeu() { const r = await req('/rest/v1/progresso?select=jogo,fase,pontos,updated_at&user_id=eq.' + sess.user.id); return r.ok ? r.data : [] },
    async salvarProgresso(jogo, fase, pontos) {
      return req('/rest/v1/progresso?on_conflict=user_id,jogo,fase', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
        body: { user_id: sess.user.id, jogo, fase: String(fase), pontos: pontos == null ? null : Math.round(pontos), concluido: true, updated_at: new Date().toISOString() } });
    },
    async recados() { const r = await req('/rest/v1/recados?select=*&order=created_at.desc'); return r.ok ? r.data : [] },
    async addRecado(texto) { return req('/rest/v1/recados', { method: 'POST', prefer: 'return=minimal', body: { texto } }) },
    async delRecado(id) { return req('/rest/v1/recados?id=eq.' + id, { method: 'DELETE' }) },
    async pacoteAulas() { const r = await req('/rest/v1/aulas_restritas?select=conteudo&id=eq.pacote'); try { return r.ok && r.data[0] ? JSON.parse(r.data[0].conteudo) : null } catch (e) { return null } },
    async alunos() { const r = await req('/rest/v1/profiles?select=*&order=created_at.desc'); return r.ok ? r.data : [] },
    async status(id, novo) { return req('/rest/v1/rpc/definir_status', { method: 'POST', body: { aluno: id, novo } }) },
    async agendamentos() { const r = await req('/rest/v1/agendamentos?select=*&order=created_at.desc'); return r.ok ? r.data : [] },
    async pedidos() { const r = await req('/rest/v1/pedidos?select=*&order=created_at.desc'); return r.ok ? r.data : [] },
    async progressoTodos() { const r = await req('/rest/v1/progresso?select=*&order=updated_at.desc'); return r.ok ? r.data : [] },
    async addAgendamento(row) { return req('/rest/v1/agendamentos', { method: 'POST', auth: !!sess, prefer: 'return=minimal', body: row }) },
    async addPedido(row) { return req('/rest/v1/pedidos', { method: 'POST', auth: !!sess, prefer: 'return=minimal', body: row }) }
  };

  /* ---------------- Modo demonstração (só neste aparelho) ---------------- */
  const DK = 'imoDemo';
  const now = () => new Date().toISOString();
  function db() {
    let d = store.get(DK);
    if (!d) {
      d = { seq: 10, users: [
          { id: 'u-prof', email: 'professora@demo.com', senha: 'demo123' },
          { id: 'u-ana', email: 'ana@demo.com', senha: 'demo123' },
          { id: 'u-beto', email: 'beto@demo.com', senha: 'demo123' } ],
        profiles: [
          { id: 'u-prof', email: 'professora@demo.com', nome_aluno: 'Prof. May Souza', status: 'aprovado', is_admin: true, consentimento: true, created_at: '2026-12-01T10:00:00Z' },
          { id: 'u-ana', email: 'ana@demo.com', nome_aluno: 'Ana (exemplo)', idade: 10, responsavel: 'Responsável da Ana', whatsapp: '71900000000', status: 'aprovado', is_admin: false, consentimento: true, created_at: '2026-12-10T10:00:00Z' },
          { id: 'u-beto', email: 'beto@demo.com', nome_aluno: 'Beto (exemplo)', idade: 9, responsavel: 'Responsável do Beto', whatsapp: '71900000001', status: 'pendente', is_admin: false, consentimento: true, created_at: '2026-12-20T10:00:00Z' } ],
        progresso: [
          { id: 1, user_id: 'u-ana', jogo: 'aula', fase: 'robotica', pontos: 5, updated_at: '2026-12-15T10:00:00Z' },
          { id: 2, user_id: 'u-ana', jogo: 'ponte', fase: '1', pontos: 6, updated_at: '2026-12-16T10:00:00Z' } ],
        agendamentos: [{ id: 1, nome: 'Aluno de exemplo', idade: '8', responsavel: 'Família de exemplo', whatsapp: '71900000002', bairro: 'Itapuã, Salvador', preferencia: 'Tarde', mensagem: '', created_at: '2026-12-21T10:00:00Z' }],
        pedidos: [{ id: 1, produto: 'Organização', item: 'Porta-joias', created_at: '2026-12-21T12:00:00Z' }],
        recados: [{ id: 1, texto: 'Bem-vindos à Área do aluno! (recado de exemplo)', created_at: '2026-12-20T09:00:00Z' }] };
      store.set(DK, d);
    }
    return d;
  }
  const save = d => store.set(DK, d);
  const meDemo = () => sess && db().profiles.find(p => p.id === sess.user.id);
  const isAdm = () => !!(meDemo() && meDemo().is_admin);
  const okAprov = () => { const p = meDemo(); return !!(p && (p.status === 'aprovado' || p.is_admin)) };
  const fake = {
    async signUp(f) {
      const d = db(); const email = (f.email || '').trim().toLowerCase();
      if (d.users.some(u => u.email === email)) return { ok: false, error: ERR.user_already_exists };
      if ((f.senha || '').length < 6) return { ok: false, error: ERR.weak_password };
      const id = 'u-' + (++d.seq);
      d.users.push({ id, email, senha: f.senha });
      d.profiles.push({ id, email, nome_aluno: f.nome_aluno, idade: +f.idade || null, responsavel: f.responsavel, whatsapp: f.whatsapp, consentimento: !!f.consentimento, status: 'pendente', is_admin: false, created_at: now() });
      save(d); sess = { user: { id, email } }; store.set(SK, sess); prof = meDemo(); emit();
      return { ok: true, confirm: false };
    },
    async signIn(email, senha) {
      const u = db().users.find(x => x.email === (email || '').trim().toLowerCase() && x.senha === senha);
      if (!u) return { ok: false, error: ERR.invalid_credentials };
      sess = { user: { id: u.id, email: u.email } }; store.set(SK, sess); prof = meDemo(); emit(); return { ok: true };
    },
    async signOut() { sess = null; prof = null; store.del(SK); emit() },
    google(dest) {
      const d = db(); let u = d.users.find(x => x.email === 'familia.google@demo.com');
      if (!u) { u = { id: 'u-g' + (++d.seq), email: 'familia.google@demo.com', senha: null }; d.users.push(u);
        d.profiles.push({ id: u.id, email: u.email, nome_aluno: 'Família Google (exemplo)', status: 'pendente', is_admin: false, consentimento: false, created_at: now() }); save(d) }
      sess = { user: { id: u.id, email: u.email } }; store.set(SK, sess); prof = meDemo();
      if (dest && location.hash !== dest) location.hash = dest; emit();
    },
    async updateProfile(f) { const d = db(); const p = d.profiles.find(x => x.id === sess.user.id); if (p) Object.assign(p, f); save(d); prof = meDemo(); emit(); return { ok: true } },
    async recover() { return { ok: true } },
    async setPassword(senha) { const d = db(); const u = d.users.find(x => x.id === sess.user.id); if (u) u.senha = senha; save(d); return { ok: true } },
    async loadProfile() { prof = sess ? meDemo() || null : null; return prof },
    async progressoMeu() { return db().progresso.filter(p => p.user_id === sess.user.id) },
    async salvarProgresso(jogo, fase, pontos) {
      if (!okAprov()) return { ok: false };
      const d = db(); fase = String(fase);
      let p = d.progresso.find(x => x.user_id === sess.user.id && x.jogo === jogo && x.fase === fase);
      if (!p) { p = { id: ++d.seq, user_id: sess.user.id, jogo, fase }; d.progresso.push(p) }
      p.pontos = pontos == null ? null : Math.round(pontos); p.updated_at = now(); save(d); return { ok: true };
    },
    async recados() { return okAprov() ? db().recados.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)) : [] },
    async addRecado(texto) { if (!isAdm()) return { ok: false }; const d = db(); d.recados.push({ id: ++d.seq, texto, created_at: now() }); save(d); return { ok: true } },
    async delRecado(id) { if (!isAdm()) return { ok: false }; const d = db(); d.recados = d.recados.filter(r => r.id !== id); save(d); return { ok: true } },
    async pacoteAulas() {
      if (!okAprov()) return null;
      try { const r = await fetch('demo-aulas.json'); return r.ok ? await r.json() : null } catch (e) { return null }
    },
    async alunos() { return isAdm() ? db().profiles.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)) : [] },
    async status(id, novo) { if (!isAdm()) return { ok: false }; const d = db(); const p = d.profiles.find(x => x.id === id); if (p) p.status = novo; save(d); return { ok: true } },
    async agendamentos() { return isAdm() ? db().agendamentos.slice().reverse() : [] },
    async pedidos() { return isAdm() ? db().pedidos.slice().reverse() : [] },
    async progressoTodos() { return isAdm() ? db().progresso.slice() : [] },
    async addAgendamento(row) { const d = db(); d.agendamentos.push({ id: ++d.seq, ...row, created_at: now() }); save(d); return { ok: true } },
    async addPedido(row) { const d = db(); d.pedidos.push({ id: ++d.seq, ...row, created_at: now() }); save(d); return { ok: true } },
    resetDemo() { store.del(DK); store.del(SK); sess = null; prof = null; emit() }
  };

  const api = demo ? fake : real;
  /* Volta de um link do e-mail (confirmação de cadastro ou troca de senha) */
  let recovery = false;
  let authError = '';
  function fromHash() {
    if (!demo && /error_description=/.test(location.hash)) {
      const q = new URLSearchParams(location.hash.slice(1)); authError = 'Não foi possível entrar com o Google: ' + (q.get('error_description') || '').replace(/\+/g, ' ');
      history.replaceState(null, '', location.pathname + '#aluno'); return;
    }
    if (demo || !/access_token=/.test(location.hash)) return;
    const q = new URLSearchParams(location.hash.slice(1));
    keep({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: +q.get('expires_in') || 3600, user: null });
    recovery = q.get('type') === 'recovery';
    try { const pl = JSON.parse(atob(q.get('access_token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); sess.user = { id: pl.sub, email: pl.email }; store.set(SK, sess) } catch (e) {}
    let volta = '#aluno'; try { volta = sessionStorage.getItem('imoVolta') || '#aluno'; sessionStorage.removeItem('imoVolta') } catch (e) {}
    history.replaceState(null, '', location.pathname + volta);
  }
  fromHash();
  if (!sess) sess = store.get(SK);
  const ready = (async () => { if (sess) { await api.loadProfile(); if (!demo && !prof && !sess) emit() } emit() })();

  const out = Object.assign({}, api);
  Object.defineProperties(out, Object.getOwnPropertyDescriptors({
    demo, ready, get authError() { const e = authError; authError = ''; return e }, get recovery() { return recovery }, set recovery(v) { recovery = v },
    onChange(f) { listeners.push(f) },
    get user() { return sess && sess.user },
    get profile() { return prof },
    get aprovado() { return !!(prof && (prof.status === 'aprovado' || prof.is_admin)) },
    get admin() { return !!(prof && prof.is_admin) },
    async refresh() { await api.loadProfile(); emit() }
  }));
  return out;
})();
