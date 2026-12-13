// base.js — v5.0 — conexão com o banco, moldura (topo, menu, barra de baixo) e funções comuns
(function () {
  'use strict';
  // Trava contra "tela falsa por cima" (clickjacking): a Comunidade nunca abre dentro de outro site
  if (window.top !== window.self) {
    try { window.top.location.replace(window.location.href); } catch (e) { document.documentElement.style.display = 'none'; }
    throw new Error('aberto dentro de outro site');
  }
  const A = window.APP || {};
  // App da Play Store (CLLoja): as fotos vêm desfocadas por padrão e só aparecem com 2 toques
  const LOJA = /CLLoja/.test(navigator.userAgent);
  const DISC = LOJA ? 'ligada' : 'desligada';
  // Dentro do app Android (qualquer um dos dois) o Android bloqueia print de tela (FLAG_SECURE).
  // Fora do app (navegador no celular/PC) isso não existe em lugar nenhum — por isso as fotos só aparecem aqui dentro.
  const EH_APP = /CLApp\//.test(navigator.userAgent);
  if (!window.supabase || !A.SUPABASE_URL) {
    document.body.textContent = 'Site não configurado (config.js).';
    throw new Error('sem config');
  }
  const sb = window.supabase.createClient(A.SUPABASE_URL, A.SUPABASE_CHAVE_PUBLICA, {
    auth: { persistSession: true, autoRefreshToken: true }
  });

  const $ = (id) => document.getElementById(id);

  function msg(id, tipo, texto) {
    const el = $(id); if (!el) return;
    el.className = 'msg ' + (tipo || '');
    el.textContent = texto || '';
  }

  function idade(dataISO) {
    if (!dataISO) return null;
    const n = new Date(dataISO + 'T12:00:00'), h = new Date();
    let i = h.getFullYear() - n.getFullYear();
    const m = h.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && h.getDate() < n.getDate())) i--;
    return i;
  }

  function dataBR(dataISO) {
    if (!dataISO) return '';
    const [a, m, d] = String(dataISO).slice(0, 10).split('-');
    return d + '/' + m + '/' + a;
  }

  const NOME_TIPO = { casal: 'Casal', solteira: 'Solteira', solteiro: 'Solteiro' };
  function formacao(p) {
    if (p.tipo !== 'casal') return NOME_TIPO[p.tipo] || p.tipo;
    const n = (s) => s === 'M' ? 'Ele' : 'Ela';
    return 'Casal (' + n(p.sexo_1) + ' e ' + n(p.sexo_2) + ')';
  }

  // Exige login. Devolve { user, perfil } ou manda para a tela de entrar.
  // ---------- Sessão: inatividade, Acesso Rápido, Ele/Ela e aparelhos ----------
  // Sem usar por X minutos (padrão 30): pede o código de 4 números (se este aparelho usa Acesso Rápido)
  // ou volta para o login com e-mail e senha.
  // Entrou em outro aparelho além do limite (solteiro/a 1; casal 1 do Ele + 1 da Ela): o antigo é desconectado.
  const CHAVE_ATIV = 'cl_atividade', CHAVE_LIM = 'cl_inativ_min', CHAVE_COD = 'cl_codigo_aparelho';
  const lerLS = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const gravarLS = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  function limiteInativo() { return (parseInt(lerLS(CHAVE_LIM), 10) || 30) * 60000; }
  function ficouInativo() { const u = parseInt(lerLS(CHAVE_ATIV), 10); return !!u && Date.now() - u > limiteInativo(); }
  const usaCodigo = () => lerLS(CHAVE_COD) === '1';
  let saindo = false, travado = null;
  async function desconectar(motivo) {
    if (saindo) return; saindo = true;
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    gravarLS(CHAVE_ATIV, null);
    location.replace('entrar.html' + (motivo ? '?saiu=' + motivo : ''));
  }
  // Passou do tempo: código (se tiver) ou login
  function tempoEsgotado() {
    if (saindo) return Promise.resolve();
    if (usaCodigo()) return mostrarTrava();
    return desconectar('inativo');
  }
  async function conferirSessao() {
    if (document.hidden || saindo || travado) return;
    if (ficouInativo()) return tempoEsgotado();
    const { data, error } = await sb.rpc('sessao_valida');
    if (!error && data === false) desconectar('outro');
  }
  let ultimaGravacao = 0;
  function marcarAtividade(forcar) {
    const agora = Date.now();
    if (travado || (!forcar && agora - ultimaGravacao < 15000)) return;
    if (!forcar && ficouInativo()) return;        // já passou do tempo: não renova
    ultimaGravacao = agora; gravarLS(CHAVE_ATIV, String(agora));
  }

  const CSS_SESSAO = `
.trava{position:fixed;inset:0;z-index:9500;background:var(--fundo,#0b0a09);color:var(--texto,#f3ece0);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px 16px;overflow:auto;text-align:center}
.trava img{width:74px;height:74px;object-fit:contain;margin-bottom:8px}
.trava h2{font:600 1.15rem Inter,sans-serif;letter-spacing:.18em;margin:6px 0 2px;color:var(--marca,#c9a45c)}
.trava p{margin:4px 0;color:var(--suave,#a8998a);font-size:.92rem;max-width:340px}
.trava .pontos{display:flex;gap:16px;margin:20px 0 6px}
.trava .pontos i{width:16px;height:16px;border-radius:50%;border:2px solid var(--marca,#c9a45c)}
.trava .pontos i.ch{background:var(--marca,#c9a45c)}
.trava .pontos.erro{animation:trv .35s}
@keyframes trv{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
.trava .teclado{display:grid;grid-template-columns:repeat(3,72px);gap:12px;margin:14px 0}
.trava .teclado button{height:64px;border-radius:50%;border:1px solid var(--linha,#2b251c);background:var(--cartao,#15120e);color:inherit;font:600 1.5rem Inter,sans-serif;cursor:pointer}
.trava .teclado button:active{background:var(--marca,#c9a45c);color:#1a1408}
.trava .teclado .vazio{visibility:hidden}
.trava .aviso{min-height:22px;color:#e5484d;font-size:.88rem}
.trava .modos{display:flex;border:1px solid var(--linha,#2b251c);border-radius:999px;overflow:hidden;margin:6px 0 14px}
.trava .modos button{border:0;background:none;color:inherit;padding:8px 16px;font:500 .85rem Inter,sans-serif;cursor:pointer}
.trava .modos button.sel{background:var(--marca,#c9a45c);color:#1a1408}
.trava a{color:var(--marca,#c9a45c);font-size:.9rem}
.trava .quem{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%;max-width:340px;margin:18px 0 10px}
.trava .quem button{padding:22px 10px;border-radius:14px;border:1px solid var(--marca,#c9a45c);background:var(--cartao,#15120e);color:inherit;font:600 1.05rem Inter,sans-serif;cursor:pointer}
.trava .quem button span{display:block;font-size:2rem;margin-bottom:6px}
.trava small{color:var(--suave,#a8998a);font-size:.78rem;max-width:340px;line-height:1.4}`;
  function cssSessao() {
    if (document.getElementById('css-sessao')) return;
    const st = document.createElement('style'); st.id = 'css-sessao'; st.textContent = CSS_SESSAO; document.head.appendChild(st);
  }

  // Tela do Acesso Rápido (código de 4 números)
  function mostrarTrava() {
    if (travado) return travado;
    cssSessao();
    travado = new Promise((pronto) => {
      const t = document.createElement('div'); t.className = 'trava'; t.setAttribute('role', 'dialog');
      t.innerHTML = '<img src="logo-ouro.png" alt=""><h2>ACESSO RÁPIDO</h2><p>Digite seu código de 4 números</p>' +
        '<div class="pontos"><i></i><i></i><i></i><i></i></div><div class="aviso"></div>' +
        '<div class="teclado"></div>' +
        '<div class="modos"><button type="button" data-d="desligada">Modo Normal</button><button type="button" data-d="ligada">Modo Discreto</button></div>' +
        '<a href="#" class="outra">Entrar com e-mail e senha</a>';
      const tec = t.querySelector('.teclado');
      ['1','2','3','4','5','6','7','8','9','', '0','⌫'].forEach(k => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
        if (!k) b.className = 'vazio'; else b.dataset.k = k;
        tec.appendChild(b);
      });
      let cod = '', ocupado = false;
      const pontos = t.querySelector('.pontos'), aviso = t.querySelector('.aviso');
      const pintar = () => pontos.querySelectorAll('i').forEach((p, i) => p.classList.toggle('ch', i < cod.length));
      async function tecla(k) {
        if (ocupado) return;
        if (k === '⌫') { cod = cod.slice(0, -1); pintar(); return; }
        if (!/^\d$/.test(k) || cod.length >= 4) return;
        cod += k; pintar();
        if (cod.length < 4) return;
        ocupado = true; aviso.textContent = '';
        const { data, error } = await sb.rpc('conferir_codigo', { p_codigo: cod });
        const r = (data && data[0]) || {};
        ocupado = false;
        if (!error && r.resultado === 'ok') {
          t.remove(); document.body.style.overflow = ''; travado = null;
          marcarAtividade(true); pronto(); return;
        }
        if (error || r.resultado === 'sair') { desconectar(error ? 'inativo' : 'codigo'); return; }
        cod = ''; pintar(); pontos.classList.remove('erro'); void pontos.offsetWidth; pontos.classList.add('erro');
        aviso.textContent = 'Código errado. ' + (r.restam > 1 ? 'Restam ' + r.restam + ' tentativas.' : 'Última tentativa.');
      }
      tec.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) tecla(b.dataset.k); });
      const teclado = (e) => { if (!t.isConnected) return document.removeEventListener('keydown', teclado); if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('⌫'); };
      document.addEventListener('keydown', teclado);
      const modos = t.querySelectorAll('.modos button');
      const pintarModo = () => modos.forEach(b => b.classList.toggle('sel', pref('discreta', DISC) === b.dataset.d));
      modos.forEach(b => b.addEventListener('click', () => { const ap = () => { salvarPref('discreta', b.dataset.d); pintarModo(); }; if (b.dataset.d === 'desligada') confirmar18(ap); else ap(); }));
      pintarModo();
      t.querySelector('.outra').addEventListener('click', (e) => { e.preventDefault(); desconectar(''); });
      document.body.appendChild(t); document.body.style.overflow = 'hidden';
    });
    return travado;
  }

  // Casal: quem está usando este aparelho?
  function perguntarQuem(trocar) {
    cssSessao();
    return new Promise((pronto) => {
      const t = document.createElement('div'); t.className = 'trava';
      t.innerHTML = '<img src="logo-ouro.png" alt=""><h2>QUEM ESTÁ USANDO?</h2>' +
        '<p>Informe quem está usando o app neste aparelho. Cada um de vocês pode ficar conectado em 1 aparelho ao mesmo tempo.</p>' +
        '<div class="quem"><button type="button" data-q="ele"><span>👨</span>Sou o Ele</button><button type="button" data-q="ela"><span>👩</span>Sou a Ela</button></div>' +
        '<small>Não alterne o mesmo aparelho entre os dois: se o Ele entrar num celular novo, o celular antigo do Ele é desconectado (o da Ela continua).</small>' +
        (trocar ? '<p style="margin-top:14px"><a href="#" class="cancelar">Cancelar</a></p>' : '');
      t.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        const { data, error } = await sb.rpc('definir_quem', { p_quem: b.dataset.q });
        if (error) { b.disabled = false; toast('Não foi possível salvar. Tente de novo.'); return; }
        gravarLS('cl_quem', b.dataset.q);
        t.remove(); document.body.style.overflow = '';
        if (data > 0) setTimeout(() => toast('🔐 O aparelho antigo ' + (b.dataset.q === 'ele' ? 'do Ele' : 'da Ela') + ' foi desconectado.'), 600);
        pronto(b.dataset.q);
      }));
      const c = t.querySelector('.cancelar');
      if (c) c.addEventListener('click', (e) => { e.preventDefault(); t.remove(); document.body.style.overflow = ''; pronto(null); });
      document.body.appendChild(t); document.body.style.overflow = 'hidden';
    });
  }

  // ---------- Localização (GPS) ----------
  // O celular SEMPRE pergunta na primeira vez (regra do Android/iPhone: nenhum site ou app libera sozinho).
  // Aqui o app explica antes de perguntar e, se estiver bloqueado, mostra o passo a passo do aparelho.
  const ehIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const ehApp = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function passosLiberar() {
    if (ehIOS) return ehApp
      ? ['Abra os <b>Ajustes</b> do iPhone', 'Toque em <b>Privacidade e Segurança → Serviços de Localização</b> e confira se está <b>ligado</b>', 'Desça até <b>Sites do Safari</b> e escolha <b>Durante o Uso</b>', 'Volte ao app e toque em <b>Tentar de novo</b>']
      : ['No Safari, toque em <b>aA</b> (ao lado do endereço)', 'Toque em <b>Ajustes do Site → Localização → Permitir</b>', 'Confira em Ajustes → Privacidade → Serviços de Localização → Sites do Safari: <b>Durante o Uso</b>', 'Toque em <b>Tentar de novo</b>'];
    return ehApp
      ? ['<b>Segure o dedo no ícone da Comunidade</b> na tela do celular', 'Toque em <b>ⓘ Informações do app</b> (ou "Configurações do site")', 'Toque em <b>Permissões → Localização → Permitir</b>', 'Confira se a <b>Localização do celular</b> está ligada (puxe a barra de cima)', 'Volte ao app e toque em <b>Tentar de novo</b>']
      : ['Toque no <b>cadeado 🔒</b> ao lado do endereço do site', 'Toque em <b>Permissões → Localização → Permitir</b>', 'Confira se a <b>Localização do celular</b> está ligada', 'Toque em <b>Tentar de novo</b>'];
  }
  function ajudaLocalizacao(motivo) {
    cssSessao();
    return new Promise((pronto) => {
      const t = document.createElement('div'); t.className = 'trava';
      const bloqueado = motivo === 'negado';
      t.innerHTML = '<div style="font-size:3rem">📍</div><h2>' + (bloqueado ? 'LOCALIZAÇÃO BLOQUEADA' : 'USAR SUA LOCALIZAÇÃO') + '</h2>' +
        (bloqueado
          ? '<p>A localização está bloqueada para a Comunidade neste aparelho. Por segurança, só você pode liberar (nenhum app libera sozinho):</p><ol style="text-align:left;max-width:340px;color:var(--suave);font-size:.9rem;line-height:1.55"></ol>'
          : '<p>Para o check-in e o Radar, a Comunidade precisa saber onde você está. O celular vai perguntar: toque em <b>Permitir</b> (ou "Ao usar o app").</p><p style="font-size:.82rem">Ninguém vê onde você está: os outros veem só a distância aproximada.</p>') +
        '<div style="display:grid;gap:10px;width:100%;max-width:340px;margin-top:14px"><button type="button" class="btn ok">' + (bloqueado ? 'Tentar de novo' : 'Continuar') + '</button><button type="button" class="btn secundario nao">Agora não</button></div>';
      if (bloqueado) { const ol = t.querySelector('ol'); passosLiberar().forEach(x => { const li = document.createElement('li'); li.innerHTML = x; ol.appendChild(li); }); }
      const fim = (v) => { t.remove(); document.body.style.overflow = ''; pronto(v); };
      t.querySelector('.ok').addEventListener('click', () => fim(true));
      t.querySelector('.nao').addEventListener('click', () => fim(false));
      document.body.appendChild(t); document.body.style.overflow = 'hidden';
    });
  }
  async function estadoPermissao() {
    try { const r = await navigator.permissions.query({ name: 'geolocation' }); return r.state; } catch (e) { return 'desconhecido'; }
  }
  // GPS sem travar: pega logo a posição aproximada (rede/Wi-Fi) e vai melhorando com o GPS.
  // Termina assim que tiver uma boa (até 80 m); com 6 s aceita até 300 m; com 12 s, a melhor que tiver.
  function lerGPS(maxIdade) {
    return new Promise((ok, falha) => {
      const geo = navigator.geolocation;
      let melhor = null, ultimoErro = null, fim = false, w = null, t1 = null, t2 = null, t3 = null;
      const terminar = (pos, erro) => {
        if (fim) return; fim = true; clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
        try { if (w != null) geo.clearWatch(w); } catch (e) {}
        if (pos) ok(pos); else falha(erro || { code: 3 });
      };
      const chegou = (p) => {
        if (!melhor || p.coords.accuracy < melhor.accuracy) melhor = p.coords;
        if (melhor.accuracy <= 80) terminar(melhor);
      };
      const erro = (e) => { ultimoErro = e; if (e && e.code === 1) terminar(null, e); };
      try { geo.getCurrentPosition(chegou, erro, { enableHighAccuracy: false, timeout: 8000, maximumAge: Math.max(maxIdade || 0, 30000) }); } catch (e) {}
      try { w = geo.watchPosition(chegou, erro, { enableHighAccuracy: true, timeout: 25000, maximumAge: maxIdade || 0 }); } catch (e) {}
      t1 = setTimeout(() => { if (melhor && melhor.accuracy <= 300) terminar(melhor); }, 6000);   // já serve
      t3 = setTimeout(() => { if (melhor) terminar(melhor); }, 12000);                             // a melhor que tiver
      t2 = setTimeout(() => terminar(melhor, ultimoErro && ultimoErro.code !== 3 ? ultimoErro : { code: 3 }), 25000);
    });
  }
  async function posicao(maxIdade, silencioso) {
    if (!navigator.geolocation) throw new Error('Este aparelho não informa a localização.');
    let st = await estadoPermissao();
    if (silencioso) {                       // atualização automática: nunca abre telas
      if (st !== 'granted') throw new Error('sem permissão');
      return lerGPS(maxIdade);
    }
    if (st === 'prompt' && lerLS('cl_gps_explicado') !== '1') {        // explica antes da pergunta do celular
      if (!await ajudaLocalizacao('primeira')) throw new Error('Sem a localização não dá para usar esta função.');
      gravarLS('cl_gps_explicado', '1');
    }
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      if (st === 'denied') {
        if (!await ajudaLocalizacao('negado')) throw new Error('A localização está bloqueada neste aparelho.');
      }
      try { return await lerGPS(maxIdade); } catch (e) {
        if (e.code === 1) { st = 'denied'; continue; }
        if (e.code === 3) throw new Error('O GPS demorou para responder. Vá para perto da entrada ou de uma janela e tente de novo.');
        throw new Error('Não consegui pegar a sua localização. Confira se a Localização do celular está ligada (puxe a barra de cima do celular).');
      }
    }
    throw new Error('A localização está bloqueada neste aparelho.');
  }

  let vigiando = false, estadoSessao = {};
  function vigiarSessao() {
    if (vigiando) return; vigiando = true;
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => window.addEventListener(ev, () => marcarAtividade(), { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirSessao(); });
    setInterval(() => { if (!document.hidden && !travado && ficouInativo()) tempoEsgotado(); }, 30000);
    setInterval(conferirSessao, 60000);
    sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && !saindo) { saindo = true; location.replace('entrar.html?saiu=outro'); } });
  }

  async function exigirLogin() {
    const inativo = ficouInativo();
    if (inativo && !usaCodigo()) { await desconectar('inativo'); throw new Error('inativo'); }
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { location.replace('entrar.html'); throw new Error('sem login'); }
    const { data: est } = await sb.rpc('estado_sessao');
    const e = (est && est[0]) || {};
    estadoSessao = e;
    if (e.valida === false) { await desconectar('outro'); throw new Error('outro aparelho'); }
    if (e.inatividade_min) gravarLS(CHAVE_LIM, String(e.inatividade_min));
    if (e.tem_codigo === false) gravarLS(CHAVE_COD, null);
    if (inativo) {
      if (!usaCodigo() || e.codigo_vale === false) { await desconectar('inativo'); throw new Error('inativo'); }
      await mostrarTrava();
    }
    marcarAtividade(true); vigiarSessao();
    if (e.tipo === 'casal' && !e.quem) { e.quem = await perguntarQuem(false); estadoSessao = e; }
    if (e.quem) gravarLS('cl_quem', e.quem);
    // aviso: aparelhos antigos desconectados ao entrar
    let n = 0; try { n = parseInt(sessionStorage.getItem('cl_aviso_saiu'), 10) || 0; sessionStorage.removeItem('cl_aviso_saiu'); } catch (x) {}
    if (n) setTimeout(() => toast('🔐 Sua conta permite ' + e.limite + (e.limite > 1 ? ' aparelhos' : ' aparelho') + ' ao mesmo tempo. ' +
      (n > 1 ? n + ' aparelhos antigos foram desconectados.' : 'O aparelho anterior foi desconectado.')), 1500);
    const { data: perfil } = await sb.from('perfis')
      .select('id, numero, apelido, tipo, sexo_1, sexo_2, status, verificado, foto_perfil, cidade, uf, bio, procura, isento, acesso_ate, detalhes, msg_so_quem_sigo')
      .eq('id', user.id).maybeSingle();
    if (!perfil) { await sair(); throw new Error('sem perfil'); }
    return { user, perfil };
  }

  async function sair() {
    saindo = true;
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}   // só este aparelho (o do parceiro continua)
    gravarLS(CHAVE_ATIV, null);
    location.replace('entrar.html');
  }

  // Reduz a foto, tira dados escondidos (GPS, modelo do celular) e devolve JPEG
  const MAX_FOTO = 1600;
  // Caminho rápido: pede pro navegador decodificar já no tamanho pequeno (em vez de decodificar a foto
  // inteira da câmera, que pode vir enorme, e só depois reduzir — isso é o que deixava o envio lento)
  async function prepararFotoRapido(arquivo) {
    if (!window.createImageBitmap) return null;
    let orig;
    try { orig = await createImageBitmap(arquivo); } catch (e) { return null; }
    const escala = Math.min(1, MAX_FOTO / Math.max(orig.width, orig.height));
    const w = Math.max(1, Math.round(orig.width * escala)), h = Math.max(1, Math.round(orig.height * escala));
    let pequena = orig;
    if (escala < 1) {
      try { pequena = await createImageBitmap(arquivo, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); }
      catch (e) { pequena = orig; }
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(pequena, 0, 0, w, h);
    try { orig.close(); } catch (e) {} try { pequena.close(); } catch (e) {}
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  }
  async function prepararFoto(arquivo) {
    if (!arquivo || !/^image\//.test(arquivo.type)) throw new Error('Envie apenas fotos (JPG ou PNG).');
    if (arquivo.size > 25 * 1024 * 1024) throw new Error('Foto muito grande.');
    try {
      const rapido = await prepararFotoRapido(arquivo);
      if (rapido) return rapido;
    } catch (e) { /* cai no caminho de sempre, abaixo */ }
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const escala = Math.min(1, MAX_FOTO / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * escala);
      c.height = Math.round(img.naturalHeight * escala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
      if (!blob) throw new Error('Não consegui ler esta foto. Tente outra.');
      return blob;
    } catch (e) {
      throw new Error(e && e.message && !/decode/i.test(e.message) ? e.message
        : 'Não consegui ler esta foto. Tire um print dela ou use outra.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }


  // ---------- Fotos protegidas ----------
  // Links temporários (1 hora) para arquivos da pasta privada "fotos"
  const cacheLinks = {};
  async function links(caminhos) {
    const faltam = [...new Set(caminhos.filter(c => c && !cacheLinks[c]))];
    if (faltam.length) {
      const { data } = await sb.storage.from('fotos').createSignedUrls(faltam, 3600);
      (data || []).forEach(d => { if (d.signedUrl) cacheLinks[d.path] = d.signedUrl; });
    }
    const r = {};
    caminhos.forEach(c => { if (cacheLinks[c]) r[c] = cacheLinks[c]; });
    return r;
  }

  // Desenha a foto num quadro com a marca d'água do DONO DA FOTO (nº + apelido).
  // opcoes.dono = id do dono (o nº e o apelido são buscados uma vez e guardados)
  // Sem dono informado, usa a marca de quem está vendo (proteção contra print).
  let marcaTexto = '', marcaVisitante = '', meuId = null;
  function definirMarca(perfil) {
    marcaTexto = 'nº ' + perfil.numero + ' · ' + perfil.apelido;
    marcaVisitante = marcaTexto;
    meuId = perfil.id;
    marcas[perfil.id] = Promise.resolve(marcaTexto);
  }
  const marcas = {};
  let filaMarcas = null;
  function marcaDe(id) {
    if (!id) return Promise.resolve(marcaTexto);
    if (marcas[id]) return marcas[id];
    if (!filaMarcas) {
      filaMarcas = { ids: [], esperando: {} };
      setTimeout(async () => {
        const f = filaMarcas; filaMarcas = null;
        const { data } = await sb.from('perfis_publicos').select('id, numero, apelido').in('id', f.ids);
        const achou = {}; (data || []).forEach(p => { achou[p.id] = 'nº ' + p.numero + ' · ' + p.apelido; });
        f.ids.forEach(i => f.esperando[i](achou[i] || ''));
      }, 40);
    }
    const fila = filaMarcas;
    marcas[id] = new Promise(ok => { fila.esperando[id] = ok; });
    fila.ids.push(id);
    return marcas[id];
  }

  // Fora do app: em vez da foto (que daria pra printar sem bloqueio nenhum), mostra um aviso no lugar dela
  function fotoSoApp(o) {
    const pequena = o.largura <= 120;
    const d = document.createElement('div');
    d.className = 'foto-protegida foto-so-app';
    d.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;' +
      'width:' + o.largura + 'px;height:' + (o.cortar ? o.largura : Math.round(o.largura * 1.25)) + 'px;max-height:100%;' +
      'background:rgba(127,127,127,.18);color:var(--suave,#999);text-align:center;padding:4px;box-sizing:border-box;overflow:hidden';
    const icone = document.createElement('div'); icone.textContent = '🔒'; icone.style.fontSize = pequena ? '1rem' : '1.7rem';
    d.appendChild(icone);
    if (!pequena) {
      const t = document.createElement('div'); t.textContent = 'Foto só no app'; t.style.cssText = 'font-size:.72rem;font-weight:600';
      const a = document.createElement('a'); a.href = 'instalar.html'; a.textContent = 'Instalar o app'; a.style.cssText = 'font-size:.68rem;color:var(--marca);text-decoration:underline';
      d.append(t, a);
    }
    return d;
  }
  function fotoProtegida(url, opcoes) {
    const o = Object.assign({ largura: 900, cortar: false, alt: '' }, opcoes || {});
    // Fora do app só trava foto de OUTRA pessoa — gerenciar as próprias fotos continua funcionando no navegador
    if (!EH_APP && o.dono && o.dono !== meuId) return fotoSoApp(o);
    const c = document.createElement('canvas');
    c.className = 'foto-protegida' + (o.perfil ? ' revelada' : '');   // foto de PERFIL fica nítida; as demais seguem a Navegação Discreta
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', o.alt || 'Foto');
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('dragstart', e => e.preventDefault());
    // Navegação discreta: a foto vem desfocada; o primeiro toque revela
    c.addEventListener('click', e => {
      if (document.body.classList.contains('discreta') && !c.classList.contains('revelada')) {
        e.stopPropagation(); e.preventDefault();
        if (LOJA && !c.classList.contains('quase')) { c.classList.add('quase'); toast('Toque de novo para ver a foto (18+)'); return; }
        c.classList.add('revelada');
      }
    }, true);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      let w = img.naturalWidth, h = img.naturalHeight, sx = 0, sy = 0, sw = w, sh = h;
      if (o.cortar) {                 // quadrado (miniaturas)
        const lado = Math.min(w, h); sx = (w - lado) / 2; sy = (h - lado) / 2; sw = sh = lado;
        w = h = Math.min(o.largura, lado);
      } else {
        const esc = Math.min(1, o.largura / w); w = Math.round(w * esc); h = Math.round(h * esc);
      }
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      if (o.semMarca) return;
      Promise.resolve(o.marca || (o.dono ? marcaDe(o.dono) : marcaTexto)).then(marcaTexto => {
      if (marcaTexto) {
        const fonte = Math.max(11, Math.round(w / 26));
        g.save();
        g.font = '600 ' + fonte + 'px Inter, Helvetica, sans-serif';
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 1;
        g.translate(w / 2, h / 2); g.rotate(-Math.PI / 6);
        const passoX = g.measureText(marcaTexto).width + fonte * 3, passoY = fonte * 4;
        const lim = Math.hypot(w, h);
        for (let y = -lim; y < lim; y += passoY) {
          for (let x = -lim + ((y / passoY) % 2 ? passoX / 2 : 0); x < lim; x += passoX) {
            g.strokeText(marcaTexto, x, y); g.fillText(marcaTexto, x, y);
          }
        }
        g.restore();
      }
      // Álbum privado: além da marca do dono, um aviso pequeno de quem está vendo (se vazar print, dá para saber)
      if (o.vistoPor && o.dono && marcaVisitante && marcaVisitante !== marcaTexto) {
        const f2 = Math.max(10, Math.round(w / 34));
        g.font = '600 ' + f2 + 'px Inter, Helvetica, sans-serif'; g.textAlign = 'right';
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
        const t = 'visto por ' + marcaVisitante;
        g.strokeText(t, w - f2 * 0.6, h - f2 * 0.6); g.fillText(t, w - f2 * 0.6, h - f2 * 0.6);
      }
      });
    };
    img.src = url;
    return c;
  }

  // "online agora", "visto hoje"…
  function visto(dataISO) {
    if (!dataISO) return '';
    const min = (Date.now() - new Date(dataISO).getTime()) / 60000;
    if (min < 15) return '🟢 online agora';
    if (min < 60 * 24) return 'visto hoje';
    if (min < 60 * 24 * 7) return 'visto esta semana';
    return 'visto há mais de uma semana';
  }

  function idades(p) {
    return p.tipo === 'casal' ? (p.idade_1 + ' e ' + p.idade_2 + ' anos') : (p.idade_1 + ' anos');
  }

  const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');

  // Abre a foto em tela cheia (com marca d'água)
  function abrirVisor(url, dono, vistoPor) {
    const v = document.createElement('div'); v.className = 'visor';
    const fechar = document.createElement('button'); fechar.className = 'fechar'; fechar.type = 'button'; fechar.textContent = '✕ Fechar';
    const fim = () => { v.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') fim(); };
    fechar.addEventListener('click', fim);
    v.addEventListener('click', (e) => { if (e.target === v) fim(); });
    document.addEventListener('keydown', tecla);
    v.append(fotoProtegida(url, { largura: 1400, dono, vistoPor }), fechar);
    document.body.appendChild(v);
  }

  // ---------- Galeria: fotos em sequência (‹ ›, arrastar, teclado), com curtir e comentar ----------
  // itens = [{ url, dono, post, texto, curtidas, eu_curti, comentarios, criado_em }]
  function abrirGaleria(itens, inicio, opcoes) {
    const o = opcoes || {};
    if (!itens || !itens.length) return;
    let i = Math.max(0, Math.min(inicio || 0, itens.length - 1));
    const E = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    const v = E('div', 'visor galeria');
    const topo = E('div', 'gl-topo');
    const cont = E('span', 'gl-cont');
    const fechar = E('button', 'fechar', '✕ Fechar'); fechar.type = 'button';
    topo.append(cont, fechar);
    const palco = E('div', 'gl-palco');
    const ant = E('button', 'gl-seta ant', '‹'); ant.type = 'button'; ant.setAttribute('aria-label', 'Foto anterior');
    const prox = E('button', 'gl-seta prox', '›'); prox.type = 'button'; prox.setAttribute('aria-label', 'Próxima foto');
    const base = E('div', 'gl-base');
    const leg = E('div', 'gl-leg');
    const acoes = E('div', 'gl-acoes');
    const bCurtir = E('button'); bCurtir.type = 'button';
    const bComent = E('button'); bComent.type = 'button';
    acoes.append(bCurtir, bComent);
    const coments = E('div', 'gl-coments oculto');
    const listaC = E('div');
    const form = E('form', 'gl-novo');
    const inp = E('input'); inp.type = 'text'; inp.maxLength = 1000; inp.placeholder = 'Escreva um comentário…';
    const env = E('button', null, 'Enviar'); env.type = 'submit';
    form.append(inp, env); coments.append(listaC, form);
    base.append(leg, acoes, coments);
    v.append(topo, palco, ant, prox, base);

    function pintarAcoes() {
      const it = itens[i];
      acoes.classList.toggle('oculto', !it.post);
      if (!it.post) return;
      bCurtir.textContent = (it.eu_curti ? '❤️ Curtiu' : '🤍 Curtir') + (it.curtidas ? ' (' + it.curtidas + ')' : '');
      bCurtir.classList.toggle('curti', !!it.eu_curti);
      bComent.textContent = '💬 Comentar' + (it.comentarios ? ' (' + it.comentarios + ')' : '');
      bCurtir.disabled = o.eu && it.dono === o.eu;
      if (bCurtir.disabled) bCurtir.textContent = '❤️ ' + (it.curtidas || 0) + (it.curtidas === 1 ? ' curtida' : ' curtidas');
    }
    function mostrar() {
      const it = itens[i];
      palco.innerHTML = '';
      palco.appendChild(fotoProtegida(it.url, { largura: 1400, dono: it.dono, vistoPor: o.vistoPor }));
      cont.textContent = itens.length > 1 ? (i + 1) + ' de ' + itens.length : '';
      ant.classList.toggle('oculto', i === 0); prox.classList.toggle('oculto', i === itens.length - 1);
      leg.textContent = [it.texto, it.criado_em ? tempo(it.criado_em) : ''].filter(Boolean).join(' · ');
      coments.classList.add('oculto');
      pintarAcoes();
      // já deixa a próxima carregada
      const nx = itens[i + 1]; if (nx && !nx._pre) { nx._pre = new Image(); nx._pre.referrerPolicy = 'no-referrer'; nx._pre.src = nx.url; }
    }
    const ir = (d) => { const n = i + d; if (n < 0 || n >= itens.length) return; i = n; mostrar(); };
    ant.addEventListener('click', (e) => { e.stopPropagation(); ir(-1); });
    prox.addEventListener('click', (e) => { e.stopPropagation(); ir(1); });
    // arrastar para o lado (celular)
    let x0 = null, y0 = null;
    palco.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    palco.addEventListener('touchend', (e) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) ir(dx < 0 ? 1 : -1);
    });
    const fim = () => { v.remove(); document.removeEventListener('keydown', tecla); document.body.classList.remove('sem-rolar'); };
    const tecla = (e) => { if (e.target === inp) return; if (e.key === 'Escape') fim(); if (e.key === 'ArrowRight') ir(1); if (e.key === 'ArrowLeft') ir(-1); };
    fechar.addEventListener('click', fim);
    palco.addEventListener('click', (e) => { if (e.target === palco) fim(); });
    document.addEventListener('keydown', tecla);

    bCurtir.addEventListener('click', async () => {
      const it = itens[i]; if (!it.post) return;
      bCurtir.disabled = true;
      const { data, error } = await sb.rpc('alternar_curtida', { p_post: it.post });
      bCurtir.disabled = false;
      if (error || !data || !data[0]) { toast('Não foi possível curtir.'); return; }
      it.eu_curti = data[0].curtido; it.curtidas = data[0].total; pintarAcoes();
      if (o.aoMudar) o.aoMudar(it);
    });
    async function carregarComentarios() {
      const it = itens[i];
      const { data } = await sb.rpc('comentarios_do_post', { p_post: it.post });
      listaC.innerHTML = '';
      if (!data || !data.length) listaC.appendChild(E('p', 'suave', 'Nenhum comentário ainda.'));
      (data || []).forEach(k => {
        const d = E('div', 'coment');
        const a = E('a', null, k.apelido); a.href = 'perfil.html?id=' + encodeURIComponent(k.autor);
        d.append(a, ' ' + k.texto + ' ', E('span', 'suave', '· ' + tempo(k.criado_em)));
        listaC.appendChild(d);
      });
    }
    bComent.addEventListener('click', () => {
      coments.classList.toggle('oculto');
      if (!coments.classList.contains('oculto')) { carregarComentarios(); inp.focus(); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const it = itens[i]; const t = inp.value.trim(); if (!t || !it.post) return;
      env.disabled = true;
      const { data: { user } } = await sb.auth.getUser();
      const { error } = await sb.from('comentarios').insert({ post: it.post, autor: user.id, texto: t });
      env.disabled = false;
      if (error) { toast(/Limite/.test(error.message) ? error.message : 'Não foi possível comentar.'); return; }
      inp.value = ''; it.comentarios = (it.comentarios || 0) + 1; pintarAcoes(); carregarComentarios();
    });

    document.body.classList.add('sem-rolar');
    document.body.appendChild(v);
    mostrar();
  }

  // Monta uma grade de miniaturas. fotos = [{caminho, album, ...}] — o toque abre a galeria em sequência
  async function gradeFotos(container, fotos, opcoes) {
    const o = opcoes || {};
    container.innerHTML = '';
    const urls = await links(fotos.map(f => f.caminho));
    const validas = fotos.filter(f => urls[f.caminho]);
    const itens = validas.map(f => Object.assign({}, f, { url: urls[f.caminho], dono: o.dono || f.dono }));
    validas.forEach((f, n) => {
      const item = document.createElement('div'); item.className = 'item';
      const dono = o.dono || f.dono;
      item.appendChild(fotoProtegida(urls[f.caminho], { cortar: true, largura: 360, dono, vistoPor: o.vistoPor }));
      if (o.etiqueta) { const e = o.etiqueta(f); if (e) { const t = document.createElement('span'); t.className = 'etiqueta'; t.textContent = e; item.appendChild(t); } }
      if (o.selo) { const e = o.selo(f); if (e) { const t = document.createElement('span'); t.className = 'selo-foto'; t.textContent = e; item.appendChild(t); } }
      item.addEventListener('click', () => (o.aoClicar ? o.aoClicar(f, urls[f.caminho]) : abrirGaleria(itens, n, { vistoPor: o.vistoPor, eu: o.eu, aoMudar: o.aoMudar })));
      container.appendChild(item);
    });
  }


  // ---------- Preferências deste aparelho (modo escuro, letras, discreta) ----------
  // Na versão da loja, tirar o desfoque de todas as fotos pede confirmação de maioridade (2 ações)
  function confirmar18(feito) {
    if (!LOJA) { feito(); return; }
    const f = document.createElement('div'); f.className = 'dialogo-18';
    f.innerHTML = '<div class="caixa"><b>Mostrar as fotos sem desfoque?</b><p>Algumas fotos podem ter conteúdo adulto. Confirme que você tem 18 anos ou mais.</p>' +
      '<button type="button" class="btn sim">Tenho 18 anos ou mais</button><button type="button" class="btn secundario nao">Cancelar</button></div>';
    f.querySelector('.sim').addEventListener('click', () => { f.remove(); feito(); });
    f.querySelector('.nao').addEventListener('click', () => f.remove());
    document.body.appendChild(f);
  }
  function pref(chave, padrao) { try { return localStorage.getItem('pref_' + chave) || padrao; } catch (e) { return padrao; } }
  function salvarPref(chave, valor) { try { localStorage.setItem('pref_' + chave, valor); } catch (e) {} aplicarPrefs(); }
  function aplicarPrefs() {
    const escuro = pref('escuro', 'liga');
    const h = new Date().getHours();
    const ligar = escuro === 'liga' || (escuro === 'noite' && (h >= 19 || h < 7));
    document.documentElement.dataset.tema = ligar ? 'escuro' : 'claro';
    document.documentElement.classList.toggle('letras-grandes', pref('letras', 'normais') === 'grandes');
    if (document.body) document.body.classList.toggle('discreta', pref('discreta', DISC) === 'ligada');
  }
  aplicarPrefs();

  // ---------- Aparência de aplicativo (instalar na tela inicial) ----------
  (function modoApp() {
    const add = (tag, attrs) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); document.head.appendChild(e); };
    if (!document.querySelector('link[rel=manifest]')) add('link', { rel: 'manifest', href: 'manifest.json' });
    const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = '#0b0a09'; else add('meta', { name: 'theme-color', content: '#0b0a09' });
    add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
    add('meta', { name: 'apple-mobile-web-app-title', content: 'Comunidade' });
    add('link', { rel: 'apple-touch-icon', href: 'icone-180.png' });
    add('link', { rel: 'icon', type: 'image/png', href: 'favicon-64.png' });
    // App instalável: registra o service worker (não guarda dados pessoais, só a tela de "sem internet")
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();

  // Endereço público do flyer de um evento
  const flyer = (caminho) => caminho ? sb.storage.from('eventos').getPublicUrl(caminho).data.publicUrl : null;

  // ---------- Pequenas utilidades ----------
  function toast(texto, tempoMs) {
    document.querySelectorAll('.aviso-toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'aviso-toast'; t.textContent = texto;
    document.body.appendChild(t); setTimeout(() => t.remove(), tempoMs || 2600);
  }
  const emBreve = () => toast('Em breve nesta comunidade 😉');

  function tempo(dataISO) {
    const s = Math.max(0, (Date.now() - new Date(dataISO).getTime()) / 1000);
    if (s < 60) return 'agora';
    if (s < 3600) return 'há ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'há ' + Math.floor(s / 3600) + ' h';
    const d = new Date(dataISO);
    return d.toLocaleDateString('pt-BR') + ' às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  // ♂♀ coloridos conforme o perfil
  function sexos(p) {
    const f = document.createDocumentFragment();
    [p.sexo_1, p.tipo === 'casal' ? p.sexo_2 : null].filter(Boolean).forEach(sx => {
      const s = document.createElement('span'); s.className = sx === 'M' ? 'sx-m' : 'sx-f'; s.textContent = sx === 'M' ? '♂' : '♀';
      f.appendChild(s);
    });
    return f;
  }

  // Avatar redondo (foto de perfil ou emoji)
  async function avatar(el, p, largura) {
    el.textContent = p.tipo === 'casal' ? '💑' : (p.tipo === 'solteira' ? '👩' : '👨');
    if (!p.foto_perfil) return;
    const u = await links([p.foto_perfil]);
    const dono = p.autor || p.membro || p.outro || p.id;
    if (u[p.foto_perfil]) { el.textContent = ''; el.appendChild(fotoProtegida(u[p.foto_perfil], { cortar: true, largura: largura || 200, dono, perfil: true })); }
  }

  // ---------- Acesso: precisa estar aprovado e com assinatura ativa ----------
  async function exigirMembro(opcoes) {
    const o = opcoes || {};
    const { user, perfil } = await exigirLogin();
    if (perfil.status !== 'aprovado') { location.replace('verificacao.html'); throw new Error('nao aprovado'); }
    const { data: ass } = await sb.rpc('minha_assinatura');
    const assinatura = (ass && ass[0]) || { ativa: false };
    if (!assinatura.ativa && !o.semAssinatura) {
      // Sem assinatura: usa o tempo grátis do dia (o servidor conta e corta)
      const r = await tempoGratis();
      if (!r || r.restante <= 0) { location.replace('planos.html?tempo=acabou'); throw new Error('tempo acabou'); }
      assinatura.gratis = r;
    }
    definirMarca(perfil);
    return { user, perfil, assinatura };
  }

  // ---------- Tempo grátis diário (quem não é assinante) ----------
  let relogio = null, fimTempo = 0, pingTimer = null;
  async function avisarUso(pausa) {
    const { data, error } = await sb.rpc('registrar_uso', { p_pausa: !!pausa });
    if (error || !data || !data[0]) return null;
    return data[0];
  }
  function tempoAcabou() { location.replace('planos.html?tempo=acabou'); }
  function desenharRelogio() {
    if (!relogio) return;
    const s = Math.max(0, Math.round((fimTempo - Date.now()) / 1000));
    relogio.querySelector('b').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    relogio.classList.toggle('acabando', s <= 60);
    if (s <= 0) tempoAcabou();
  }
  async function tempoGratis() {
    const r = await avisarUso(false);
    if (!r || r.ilimitado) return r ? { restante: Infinity } : null;
    fimTempo = Date.now() + r.restante * 1000;
    if (r.restante > 0 && !relogio) {
      relogio = document.createElement('a');
      relogio.className = 'tempo-gratis'; relogio.href = 'planos.html';
      relogio.innerHTML = '⏱ Tempo grátis hoje: <b></b> · <u>Assinar</u>';
      document.body.appendChild(relogio);
      setInterval(desenharRelogio, 1000);
      const ping = async () => {
        if (document.hidden) return;
        const x = await avisarUso(false);
        if (x && !x.ilimitado) { fimTempo = Date.now() + x.restante * 1000; if (x.restante <= 0) tempoAcabou(); }
      };
      pingTimer = setInterval(ping, 20000);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) avisarUso(true); else ping();
      });
      window.addEventListener('pagehide', () => { avisarUso(true); });
    }
    desenharRelogio();
    return r;
  }

  // ---------- Ícones ----------
  const ICONE = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
    agenda: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M9 14h2v2H9z"/>',
    perfil: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7 18c1-2.5 3-3.5 5-3.5s4 1 5 3.5"/>',
    recado: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 7l9 6 9-6"/>',
    chat: '<path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2H10l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z"/><path d="M8 10h8M8 13h5"/>',
    camera: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    sigame: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 16a0 0 0 010 0M8 12a4 4 0 014 4M8 8a8 8 0 018 8"/>',
    ultimas: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l4-4 3 3 4-5 5 6"/><circle cx="9" cy="9" r="1.5"/>',
    radar: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    forum: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M7 9h10M7 12h7M9 17l-2 3"/>',
    grupos: '<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
    pagamento: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>',
    olho: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/><path d="M4 4l16 16"/>',
    lua: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    letra: '<path d="M4 19l5-14 5 14M6 14h6M15 19l3-8 3 8M16 16.5h4"/>',
    amigos: '<circle cx="9" cy="8" r="3"/><path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.3 0 4.2 1.2 5 3.5"/>',
    estrela: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    coracao: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
    nota: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
    convite: '<path d="M4 9l8-5 8 5v10H4z"/><path d="M4 9l8 6 8-6"/>',
    trofeu: '<path d="M8 4h8v5a4 4 0 01-8 0zM6 5H4v2a3 3 0 003 3M18 5h2v2a3 3 0 01-3 3M12 13v4M8 20h8"/>',
    lapis: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    chave: '<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9M16 6l3 3"/>',
    escudo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    celular: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
    bloqueio: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
    ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.8-2.5 2-2.5 4M12 17h.01"/>',
    admin: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    baixar: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/>',
    sair: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>'
  };
  function icone(nome) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONE[nome] || '') + '</svg>'; }

  // Aviso de mensagem nova (aparece no alto da tela; tocar abre a conversa)
  function avisoMensagem(apelido, de, texto) {
    document.querySelectorAll('.aviso-msg').forEach(x => x.remove());
    const a = document.createElement('a');
    a.className = 'aviso-msg'; a.href = 'chat.html?com=' + encodeURIComponent(de);
    const b = document.createElement('b'); b.textContent = '💬 ' + apelido;
    const t = document.createElement('span'); t.textContent = texto ? texto.slice(0, 80) : '📷 Foto';
    a.append(b, t); document.body.appendChild(a);
    try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
    setTimeout(() => a.remove(), 6000);
  }

  // ---------- Moldura das telas: topo, menu lateral e barra de baixo ----------
  // ativo: 'sigame' | 'ultimas' | 'radar' | 'perfil' | 'busca' | ...
  let suporteNovas = 0, notif = {};
  // ---------- Proteção contra print (todos menos a administração) ----------
  // Um site não consegue bloquear 100% o print do celular. O que dá para fazer:
  // esconder as fotos sempre que o app sai da frente (troca de app, prévia de apps recentes,
  // ferramenta de captura do computador), apagar a área de transferência na tecla Print Screen,
  // impedir salvar/arrastar/copiar as fotos e manter a marca d'água com o nº e o apelido do dono.
  let protecaoLigada = false;
  function protegerTela() {
    if (protecaoLigada) return; protecaoLigada = true;
    const css = document.createElement('style');
    css.textContent = 'body.anti-print .foto-protegida,body.anti-print .av-meio canvas,body.anti-print .perfil-capa canvas{filter:blur(28px)!important}' +
      'body.anti-print-total::after{content:"🔒 Conteúdo protegido";position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:#000;color:#d6b26e;font:700 20px Inter,sans-serif}' +
      '.foto-protegida,.av-meio canvas{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}' +
      '@media print{body{display:none!important}}';
    document.head.appendChild(css);
    const esconder = () => document.body.classList.add('anti-print', 'anti-print-total');
    const mostrar = () => document.body.classList.remove('anti-print', 'anti-print-total');
    document.addEventListener('visibilitychange', () => { if (document.hidden) esconder(); else setTimeout(mostrar, 250); });
    window.addEventListener('blur', () => document.body.classList.add('anti-print'));   // só desfoca as fotos
    window.addEventListener('focus', () => setTimeout(mostrar, 250));
    window.addEventListener('pagehide', esconder);
    document.addEventListener('keyup', (e) => {
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        esconder();
        try { navigator.clipboard.writeText('Conteúdo protegido · Comunidade Liberal').catch(() => {}); } catch (x) {}
        toast('🔒 Print bloqueado. As fotos têm marca d\'água com o nº do dono.');
        setTimeout(mostrar, 1500);
      }
    });
    document.addEventListener('keydown', (e) => {
      // Ctrl/Cmd+S (salvar), Ctrl/Cmd+P (imprimir), Cmd+Shift+3/4/5 (print do Mac)
      const k = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'p')) { e.preventDefault(); toast('🔒 Conteúdo protegido.'); }
      if (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(k)) esconder();
    });
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('canvas,img')) e.preventDefault(); });
  }

  // ---------- Radar ligado automaticamente no app ----------
  // Entrou no app: liga/atualiza o Radar (no máximo a cada 5 min), menos para quem desligou de propósito.
  async function radarAuto(pagina) {
    if (!/CLApp\//.test(navigator.userAgent) || pagina === 'radar' || !navigator.geolocation) return;
    if (Date.now() - (parseInt(lerLS('cl_radar_auto'), 10) || 0) < 5 * 60000) return;
    gravarLS('cl_radar_auto', String(Date.now()));
    try {
      if (await estadoPermissao() === 'denied') return;
      // primeira vez: explica e o celular pergunta; depois, lê direto, sem telas
      const c = lerLS('cl_gps_explicado') === '1' ? await lerGPS(120000) : await posicao(120000);
      const { data } = await sb.rpc('radar_auto', { p_lat: c.latitude, p_lng: c.longitude, p_precisao: Math.round(c.accuracy || 0), p_cidade: null, p_uf: null });
      if (data === true && lerLS('cl_radar_aviso') !== '1') {
        gravarLS('cl_radar_aviso', '1');
        toast('📡 Seu Radar está ligado: os membros veem só a distância. Para ficar invisível ou desligar, abra o Radar e toque em ⚙️.', 8000);
      }
    } catch (e) { /* sem GPS agora: tenta na próxima */ }
  }

  // ---------- Android no navegador (ou atalho "instalado"): avisa e abre o app de verdade ----------
  // Fora do app as fotos ficam escondidas e o Radar não funciona. Se o app já estiver instalado, o botão
  // abre a mesma tela dentro dele; se não estiver, baixa o app.
  const APK = 'https://github.com/andrezinhoeclub/eclub/releases/download/app-android/comunidade-liberal.apk';
  function avisoAbrirApp() {
    if (EH_APP || !/Android/i.test(navigator.userAgent) || lerLS('cl_aviso_app_fechado') === new Date().toDateString()) return;
    const destino = location.host + location.pathname + location.search;
    const intent = 'intent://' + destino + '#Intent;scheme=https;package=br.curitiba.eclub.comunidade;S.browser_fallback_url=' + encodeURIComponent(APK) + ';end';
    const st = document.createElement('style');
    st.textContent = '.aviso-app{position:relative;z-index:31;background:linear-gradient(135deg,#f1d999,#c9a45c 45%,#f6e3ae 70%,#b8913f);color:#1a1408;padding:10px 12px;display:flex;gap:10px;align-items:center;font:600 .85rem/1.3 Inter,sans-serif}' +
      '.aviso-app span{flex:1}.aviso-app a{background:#1a1408;color:#f6e3ae;text-decoration:none;border-radius:10px;padding:9px 12px;font-weight:800;white-space:nowrap}' +
      '.aviso-app button{background:none;border:0;color:#1a1408;font-size:1.2rem;padding:4px;cursor:pointer}';
    document.head.appendChild(st);
    const d = document.createElement('div'); d.className = 'aviso-app';
    d.innerHTML = '<span>📱 Você está no navegador: aqui as fotos ficam escondidas e o Radar não funciona.</span><a>Abrir no app</a><button type="button" aria-label="Fechar">✕</button>';
    d.querySelector('a').href = intent;
    d.querySelector('button').addEventListener('click', () => { gravarLS('cl_aviso_app_fechado', new Date().toDateString()); d.remove(); });
    document.body.prepend(d);
  }

  async function moldura(perfil, assinatura, ativo) {
    setTimeout(avisoAbrirApp, 300);
    if (!(assinatura && assinatura.admin)) protegerTela();
    setTimeout(() => radarAuto(ativo), 1500);
    const pag = (n, rotulo, href, extra) =>
      '<' + (href ? 'a href="' + href + '"' : 'button type="button"') + ' data-id="' + n + '" aria-label="' + rotulo + '"' + (extra || '') + '>' +
      icone(n) + '<span class="bolinha" id="b_' + n + '"></span></' + (href ? 'a' : 'button') + '>';

    const topo = document.createElement('div'); topo.className = 'barra-topo';
    topo.innerHTML = '<div class="icones"><a class="marca-app" href="inicio.html" aria-label="Início"><img src="logo-ouro.png" alt=""><span>Comunidade</span><i>Liberal</i></a>' +
      pag('menu', 'Menu') + pag('agenda', 'Eventos', 'eventos.html') + pag('amigos', 'Amigos e pedidos de amizade', 'minhas.html?ver=amigos') +
      pag('recado', 'Recados', 'recados.html') + pag('chat', 'Mensagens', 'chat.html') + pag('camera', 'Publicar foto', 'inicio.html?postar=foto') +
      pag('busca', 'Buscar membros', 'aovivo.html?busca=1') + '</div>';
    document.body.prepend(topo);

    const baixo = document.createElement('div'); baixo.className = 'barra-baixo';
    const bb = (n, rotulo, href) => '<' + (href ? 'a href="' + href + '"' : 'button type="button"') + ' data-id="' + n + '">' +
      icone(n) + '<span>' + rotulo + '</span><span class="bolinha" id="bb_' + n + '"></span></' + (href ? 'a' : 'button') + '>';
    baixo.innerHTML = '<nav>' + bb('sigame', 'Siga-me', 'inicio.html') + bb('ultimas', 'Últimas', 'inicio.html?aba=ultimas') +
      bb('radar', 'Radar', 'radar.html') + bb('forum', 'Fórum', 'forum.html') + bb('grupos', 'Grupos', 'circulos.html') + '</nav>';
    document.body.appendChild(baixo);

    [...topo.querySelectorAll('[data-id]'), ...baixo.querySelectorAll('[data-id]')].forEach(el => {
      if (el.dataset.id === ativo) el.classList.add('ativo');
      if (el.tagName === 'BUTTON' && el.dataset.id !== 'menu') el.addEventListener('click', emBreve);
    });
    topo.querySelector('[data-id="menu"]').addEventListener('click', () => abrirMenu(perfil, assinatura));

    // 📷 com curtida/comentário novo: abre as Atividades; sem nada novo: publicar foto
    topo.querySelector('[data-id="camera"]').addEventListener('click', (e) => {
      if (notif.fotolog_posts > 0) { e.preventDefault(); location.href = 'inicio.html?ver=atividades'; }
    });
    // Entrou na seção: o que tinha de novo ali já foi visto
    const SECAO_VISTA = { sigame: 'sigame', ultimas: 'ultimas', forum: 'forum' };
    const marcarSecao = SECAO_VISTA[ativo] ? sb.rpc('marcar_visto', { p_chave: SECAO_VISTA[ativo] }) : Promise.resolve();

    // Avisos: mensagens não lidas e recados novos
    // Notificações (como no CRS): uma consulta só e cada número no seu ícone
    async function avisos() {
      const { data } = await sb.rpc('minhas_notificacoes');
      notif = data || {}; window.BASE.notif = notif;
      const n = (v) => v ? (v > 99 ? '99+' : String(v)) : '';
      const por = (id, v) => { const e = $(id); if (e) e.textContent = n(v); };
      por('b_agenda', notif.eventos); por('b_amigos', notif.amigos); por('b_recado', notif.recados);
      por('b_chat', notif.chat); por('b_camera', notif.fotolog);
      por('bb_sigame', notif.sigame); por('bb_ultimas', notif.ultimas); por('bb_radar', notif.radar);
      por('bb_forum', notif.forum); por('bb_grupos', notif.grupos);
      suporteNovas = notif.suporte || 0;
      const menu = (notif.privado || 0) + (notif.depoimentos || 0) + (notif.paqueras || 0) + (notif.admin || 0);
      $('b_menu').textContent = suporteNovas ? '!' : n(menu);
      document.title = document.title.replace(/^\(\d+\+?\) /, '');
      if (notif.total) document.title = '(' + n(notif.total) + ') ' + document.title;
      document.dispatchEvent(new CustomEvent('notificacoes', { detail: notif }));
    }
    window.BASE.avisos = avisos;
    marcarSecao.then(avisos, avisos);
    setInterval(() => { if (!document.hidden) avisos(); }, 45000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) avisos(); });
    // Mensagem nova chega na hora (tempo real)
    try {
      sb.channel('avisos-' + perfil.id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens', filter: 'para=eq.' + perfil.id },
            async (ev) => {
              avisos();
              document.dispatchEvent(new CustomEvent('mensagem-nova'));
              // Aviso na tela (fora da conversa aberta)
              const naConversa = /chat\.html/.test(location.pathname) && new URLSearchParams(location.search).get('com') === ev.new.de;
              if (naConversa) return;
              const { data: q } = await sb.from('perfis_publicos').select('apelido').eq('id', ev.new.de).maybeSingle();
              avisoMensagem((q && q.apelido) || 'um membro', ev.new.de, ev.new.texto);
            })
        .subscribe();
    } catch (e) {}

    // "Estou online" a cada 4 minutos
    sb.rpc('registrar_acesso');
    setInterval(() => { if (!document.hidden) sb.rpc('registrar_acesso'); }, 240000);
  }

  function abrirMenu(perfil, assinatura) {
    const fundo = document.createElement('div'); fundo.className = 'menu-fundo';
    const m = document.createElement('aside'); m.className = 'menu-lateral';
    const fechar = () => { fundo.remove(); m.remove(); };
    fundo.addEventListener('click', fechar);

    const item = (ic, texto, acao, dir) => {
      const el = document.createElement(typeof acao === 'string' ? 'a' : 'button');
      el.className = 'item';
      if (typeof acao === 'string') el.href = acao; else el.type = 'button';
      el.innerHTML = icone(ic) + '<span></span>';
      el.querySelector('span').textContent = texto;
      if (typeof acao === 'function') el.addEventListener('click', acao);
      if (dir) el.appendChild(dir);
      if (acao === null) { const b = document.createElement('span'); b.className = 'breve'; b.textContent = 'em breve'; el.appendChild(b); el.addEventListener('click', emBreve); }
      m.appendChild(el); return el;
    };
    const secao = (t) => { const s = document.createElement('div'); s.className = 'secao'; s.textContent = t; m.appendChild(s); };
    const alternador = (chave, opcoes, padrao) => {
      const a = document.createElement('span'); a.className = 'alternador';
      opcoes.forEach(([valor, rot]) => {
        const o = document.createElement('span'); o.textContent = rot;
        if (pref(chave, padrao) === valor) o.classList.add('sel');
        o.addEventListener('click', (e) => { e.stopPropagation();
          const aplicar = () => { salvarPref(chave, valor); a.querySelectorAll('span').forEach(x => x.classList.toggle('sel', x === o)); };
          if (chave === 'discreta' && valor === 'desligada') confirmar18(aplicar); else aplicar(); });
        a.appendChild(o);
      });
      return a;
    };
    const etiqueta = (t, cls) => { const e = document.createElement('span'); e.className = 'etq ' + (cls || ''); e.textContent = t; return e; };

    const bFechar = document.createElement('button'); bFechar.className = 'fechar'; bFechar.type = 'button';
    bFechar.innerHTML = icone('fechar'); bFechar.addEventListener('click', fechar); m.appendChild(bFechar);

    const eu = document.createElement('a'); eu.className = 'eu'; eu.href = 'meu-perfil.html';
    eu.innerHTML = '<span class="av"></span><b></b><small></small>';
    eu.querySelector('b').append(sexos(perfil), ' ' + perfil.apelido);
    eu.querySelector('small').textContent = 'Nº ' + perfil.numero + (assinatura.isento || assinatura.admin ? ' 👑' : '');
    eu.style.textDecoration = 'none'; eu.style.color = 'inherit';
    avatar(eu.querySelector('.av'), perfil, 100);
    m.appendChild(eu);

    // Busca de ferramentas (como no CRS)
    const busca = document.createElement('div'); busca.className = 'menu-busca';
    busca.innerHTML = '<input type="search" placeholder="Buscar ferramenta…" aria-label="Buscar ferramenta"><div class="menu-vazio oculto">Nenhuma ferramenta encontrada.</div>';
    m.appendChild(busca);
    const PALAVRAS = {
      'Pagamento': 'pagar assinatura plano pix cartao renovar mensalidade', 'Navegação Discreta': 'discreto ocultar tela privacidade fotos borradas',
      'Modo Escuro': 'noite escuro claro tema', 'Meus Recados': 'recado mensagem mural', 'Meus Amigos': 'amigo amizade real virtual intimo pedidos conflitos',
      '+ Atualizar Fotolog': 'foto postar publicar fotolog', 'Meu Fotolog': 'fotos fotolog publicacoes', '+ Postar Foto de Rosto': 'rosto album privado foto',
      'Fotos de Rosto': 'rosto album privado', 'Minha Agenda': 'agenda eventos festas viagens', 'Meus Depoimentos': 'depoimento testemunho elogio',
      'Minhas Paqueras': 'paquera flerte favoritos retribuida', 'Minhas Anotações': 'anotacao notas lembrete', 'Convidar Amigos': 'convite convidar indicar',
      'Meus Seguidores': 'seguidores seguir seguindo', 'Siga-me': 'feed inicio publicacoes', 'Últimas Atualizações': 'ultimas novidades recentes',
      'Radar CL': 'radar gps perto localizacao pessoas cutucar', 'Ao Vivo (online agora)': 'online ao vivo', 'Fórum CL': 'forum topicos debate discussao perguntas',
      'Círculos': 'grupos circulos comunidades', 'Eventos': 'evento festa balada agenda', 'Fazer Check-in': 'checkin check-in gps lugar casa',
      'Ranking TOP CL': 'ranking top votos', 'Editar Meu Perfil': 'editar perfil dados proposta bio', 'Trocar Senha': 'senha trocar',
      'Acesso Rápido (código)': 'codigo pin acesso rapido', 'Privacidade e Segurança': 'privacidade seguranca', 'Aparelhos e Acessos': 'aparelhos celular acessos sair',
      'Perfis Bloqueados': 'bloqueio bloquear desbloquear', 'Letras': 'fonte tamanho letras grandes', 'Informativos': 'regras termos normas lgpd privacidade',
      'Ajuda': 'ajuda duvidas perguntas faq', 'Instalar o App no celular': 'app instalar baixar apk', 'Falar com a Administração': 'administracao suporte contato denunciar',
      'Painel da Administração': 'admin painel', 'SAIR': 'sair logout' };
    const semAcento = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const escondidos = [];
    const mais = (el) => { el.classList.add('oculto'); escondidos.push(el); return el; };

    secao('Configurações');
    // App da Play Store (CLLoja): sem menu de pagamento por enquanto (regras de cobrança da Play ainda em decisão)
    if (!LOJA) item('pagamento', 'Pagamento', 'planos.html',
      assinatura.admin ? etiqueta('administração') : assinatura.isento ? etiqueta('isento') :
      assinatura.ativa ? etiqueta(assinatura.dias_restantes + ' dias restantes') : etiqueta('vencido', 'vencido'));
    item('olho', 'Navegação Discreta', () => {}, alternador('discreta', [['desligada', 'Desligada'], ['ligada', 'Ligada']], DISC));
    item('lua', 'Modo Escuro', () => {}, alternador('escuro', [['desliga', 'Desliga'], ['noite', 'só à noite'], ['liga', 'Liga']], 'liga'));

    secao('Minhas Coisas');
    const iRecados = mais(item('recado', 'Meus Recados', 'recados.html'));
    const iAmigos = mais(item('amigos', 'Meus Amigos', 'minhas.html?ver=amigos'));
    item('camera', '+ Atualizar Fotolog', 'inicio.html?postar=foto');
    item('camera', 'Meu Fotolog', 'meu-perfil.html#fotos');
    item('perfil', '+ Postar Foto de Rosto', 'meu-perfil.html?album=privado#fotos');
    const iRostos = item('perfil', 'Fotos de Rosto', 'meu-perfil.html#fotos');
    item('agenda', 'Minha Agenda', 'eventos.html?aba=agenda');
    const iDepo = mais(item('estrela', 'Meus Depoimentos', 'minhas.html?ver=depoimentos'));
    const iPaq = mais(item('coracao', 'Minhas Paqueras', 'minhas.html?ver=paqueras'));
    const iAnot = mais(item('nota', 'Minhas Anotações', 'minhas.html?ver=anotacoes'));
    item('convite', 'Convidar Amigos', 'convidar.html');
    const bMais = document.createElement('button'); bMais.type = 'button'; bMais.className = 'menu-mais'; bMais.textContent = 'mostrar mais ferramentas…';
    bMais.addEventListener('click', () => { escondidos.forEach(e => e.classList.remove('oculto')); bMais.remove(); });
    m.appendChild(bMais);

    secao('Ferramentas');
    item('amigos', 'Meus Seguidores', 'minhas.html?ver=seguidores');
    item('sigame', 'Siga-me', 'inicio.html');
    item('ultimas', 'Últimas Atualizações', 'inicio.html?aba=ultimas');
    item('radar', 'Radar CL', 'radar.html');
    item('ultimas', 'Ao Vivo (online agora)', 'aovivo.html');
    item('forum', 'Fórum CL', 'forum.html');
    item('grupos', 'Círculos', 'circulos.html');
    item('agenda', 'Eventos', 'eventos.html');
    item('pin', 'Fazer Check-in', 'checkin.html');
    item('trofeu', 'Ranking TOP CL', 'ranking.html');

    secao('Configurações');
    item('lapis', 'Editar Meu Perfil', 'meu-perfil.html');
    item('chave', 'Trocar Senha', async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      await sb.auth.resetPasswordForEmail(user.email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'entrar.html' });
      toast('Enviamos um link para o seu e-mail para criar a nova senha.');
    });
    item('cadeado', 'Acesso Rápido (código)', 'seguranca.html#codigo');
    item('escudo', 'Privacidade e Segurança', 'seguranca.html');
    item('celular', 'Aparelhos e Acessos', 'seguranca.html#aparelhos');
    item('bloqueio', 'Perfis Bloqueados', 'meu-perfil.html#bloqueados');
    if (perfil.tipo === 'casal') {
      const q = lerLS('cl_quem');
      item('perfil', 'Quem está usando: ' + (q === 'ela' ? 'Ela' : q === 'ele' ? 'Ele' : '—'), () => { fechar(); perguntarQuem(true).then(r => { if (r) toast('Agora: ' + (r === 'ele' ? 'Ele' : 'Ela') + ' ✓'); }); });
    }
    item('letra', 'Letras', () => {}, alternador('letras', [['normais', 'Normais'], ['grandes', 'Grandes']], 'normais'));
    item('nota', 'Informativos', 'regras.html');
    item('ajuda', 'Ajuda', 'suporte.html#faq');
    const inst = item('baixar', 'Instalar o App no celular', 'instalar.html'); inst.classList.add('instalar');
    const sup = item('chat', 'Falar com a Administração', 'suporte.html');
    if (suporteNovas) sup.appendChild(etiqueta(suporteNovas + (suporteNovas > 1 ? ' respostas' : ' resposta'), 'vencido'));
    const iAdm = assinatura.admin ? item('admin', 'Painel da Administração', 'admin.html') : null;
    // Equipe de casa parceira: atalho do painel da casa (check-ins e brindes da noite)
    sb.rpc('minhas_casas').then(({ data }) => {
      if (!data || !data.length) return;
      const pc = item('pin', 'Painel da casa (brindes)', 'casa.html' + (data.length === 1 ? '?id=' + data[0].id : ''));
      const sairEl = m.querySelector('.sair'); if (sairEl) sairEl.parentNode.insertBefore(pc, sairEl);
      const n = data.reduce((t, c) => t + (c.no_prazo || 0), 0);
      if (n) pc.appendChild(etiqueta(n + ' no prazo', 'vencido'));
    }).catch(() => {});
    // Avisos no menu: pedidos de amizade, depoimentos para aceitar, paqueras retribuídas, pedidos do álbum, admin
    const marcar = (el, n, t) => { if (!n || !el) return; el.classList.remove('oculto'); el.appendChild(etiqueta(n + ' ' + t, 'vencido')); };
    marcar(iAmigos, notif.amigos, notif.amigos > 1 ? 'pedidos' : 'pedido');
    marcar(iDepo, notif.depoimentos, 'para aceitar');
    marcar(iPaq, notif.paqueras, notif.paqueras > 1 ? 'retribuídas' : 'retribuída');
    marcar(iRostos, notif.privado, notif.privado > 1 ? 'pedidos de acesso' : 'pedido de acesso');
    marcar(iAdm, notif.admin, 'pendentes');
    sb.rpc('social_avisos').then(({ data }) => {
      const a = (data && data[0]) || {};
      if (a.anotacoes) iAnot.querySelector('span').textContent = 'Minhas Anotações (' + a.anotacoes + ')';
    });
    const s = item('sair', 'SAIR', sair); s.classList.add('sair');

    const campo = busca.querySelector('input'), nada = busca.querySelector('.menu-vazio');
    campo.addEventListener('input', () => {
      const q = semAcento(campo.value.trim());
      let algum = false;
      m.querySelectorAll('.item').forEach(it => {
        const rot = it.querySelector('span') ? it.querySelector('span').textContent : '';
        const ok = !q || semAcento(rot + ' ' + (PALAVRAS[rot.replace(/ \(\d+\)$/, '')] || '')).includes(q);
        it.classList.toggle('busca-fora', !ok);
        if (q && ok && escondidos.includes(it)) it.classList.remove('oculto');
        if (ok) algum = true;
      });
      m.querySelectorAll('.secao').forEach(sc => { sc.classList.toggle('busca-fora', !!q); });
      m.querySelectorAll('.menu-mais,.eu').forEach(x => x.classList.toggle('busca-fora', !!q));
      nada.classList.toggle('oculto', algum);
    });

    const rod = document.createElement('div'); rod.className = 'menu-rodape';
    rod.textContent = A.NOME + ' · Credibilidade · Responsabilidade · Segurança';
    m.appendChild(rod);

    document.body.append(fundo, m);
  }

  // ---------- Campos do perfil (Ele / Ela) e preferências ----------
  const CAMPOS = {
    pessoa: [
      ['orientacao', 'Orientação', ['Heterossexual', 'Bissexual', 'Homossexual', 'Pansexual', 'Bicurioso(a)']],
      ['etnia', 'Etnia', ['Branco', 'Negro', 'Pardo', 'Amarelo', 'Indígena', 'Outra']],
      ['cabelos', 'Cabelos', ['Preto', 'Castanho Escuro', 'Castanho Claro', 'Loiro', 'Ruivo', 'Grisalho', 'Muda com Frequência', 'Careca']],
      ['tipo_cabelo', 'Tipo de Cabelo', ['Curtos', 'Médios', 'Longos', 'Raspado', 'Outros']],
      ['olhos', 'Olhos', ['Castanhos', 'Pretos', 'Verdes', 'Azuis', 'Mel', 'Outros']],
      ['altura', 'Altura (cm)', 'numero'],
      ['peso', 'Peso (kg)', 'numero'],
      ['tipo_fisico', 'Tipo Físico', ['Magro(a)', 'Normal', 'Atlético(a)', 'Musculoso(a)', 'Fofinho(a)', 'Gordinho(a)']],
      ['fumo', 'Fumo', ['Não', 'Socialmente', 'Sim']],
      ['escolaridade', 'Escolaridade', ['Fundamental', 'Ensino Médio', 'Superior Incompleto', 'Superior Completo', 'Pós-graduação']],
      ['tatuagens', 'Tatuagens', ['Nenhuma', '1', '2', '3 ou mais']]
    ],
    geral: [
      ['estado_civil', 'Estado Civil', ['Casado(a)', 'União Estável', 'Noivo(a)', 'Namorando', 'Solteiro(a)', 'Divorciado(a)', 'Viúvo(a)']],
      ['filhos', 'Filhos', ['Não', 'Sim']]
    ],
    interesse: ['Homem', 'Mulher', 'Casal', 'Trans'],
    praticas: ['Mesmo Ambiente', 'Troca de Carícias', 'Troca de Carícias (elas)', 'Troca de Carícias (eles)',
               'Bi Feminino', 'Bi Masculino', 'Ménage Feminino', 'Ménage Masculino', 'Troca de Casais',
               'Grupal', 'Cuckold', 'Voyeur', 'Exibicionismo']
  };

  function signo(mmdd) {
    if (!mmdd) return '';
    const [m, d] = mmdd.split('-').map(Number), v = m * 100 + d;
    const t = [[120, 'Capricórnio'], [219, 'Aquário'], [320, 'Peixes'], [420, 'Áries'], [520, 'Touro'], [620, 'Gêmeos'],
               [722, 'Câncer'], [822, 'Leão'], [922, 'Virgem'], [1022, 'Libra'], [1121, 'Escorpião'], [1221, 'Sagitário'], [1231, 'Capricórnio']];
    for (const [lim, nome] of t) if (v <= lim) return nome;
    return '';
  }
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const mesDe = (mmdd) => (mmdd ? MESES[Number(mmdd.slice(0, 2)) - 1] : '');

  // ---------- Conversa do suporte (membro e admin usam a mesma) ----------
  function conversaSuporte(box, msgs, quando) {
    (msgs || []).forEach(m => {
      const b = document.createElement('div'); b.className = 'sup-msg' + (m.de_admin ? ' adm' : '');
      const q = document.createElement('small'); q.textContent = (m.de_admin ? '👑 Administração' : m.autor_apelido || 'Membro') + ' · ' + quando(m.criado_em);
      const t = document.createElement('div'); t.textContent = m.texto;
      b.append(q, t); box.appendChild(b);
    });
  }
  window.SUPORTE_conversa = conversaSuporte;

  window.BASE = { sb, $, msg, idade, dataBR, formacao, exigirLogin, exigirMembro, sair, prepararFoto,
                  links, definirMarca, moldura, abrirVisor, abrirGaleria, gradeFotos, fotoProtegida, visto, idades, tempo,
                  sexos, avatar, toast, emBreve, icone, flyer, CAMPOS, signo, mesDe, UFS, NOME_TIPO, NOME: A.NOME,
                  perguntarQuem, estadoSessao: () => estadoSessao, posicao,
                  codigoNesteAparelho: (sim) => { if (sim === undefined) return usaCodigo(); gravarLS(CHAVE_COD, sim ? '1' : null); } };

  // Nome da comunidade no topo e no título
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-nome-app]').forEach(el => { el.textContent = A.NOME; });
    if (document.title.indexOf('·') < 0) document.title = document.title + ' · ' + A.NOME;
    const bSair = document.getElementById('bSair');
    if (bSair) bSair.addEventListener('click', sair);
  });
})();
