// entrar.js — v1.9 — login, cadastro, convite (completar cadastro) e recuperação de senha
(function () {
  'use strict';

  const A = window.APP || {};
  try {
    const e = localStorage.getItem('pref_escuro') || 'desliga', h = new Date().getHours();
    if (e === 'liga' || (e === 'noite' && (h >= 19 || h < 7))) document.documentElement.dataset.tema = 'escuro';
  } catch (x) {}
  const $ = (id) => document.getElementById(id);
  document.title = 'Entrar · ' + A.NOME;

  if (!window.supabase || !A.SUPABASE_URL || A.SUPABASE_URL.includes('SEU-PROJETO')) {
    msg('mEntrar', 'erro', 'Site ainda não configurado (arquivo config.js).');
    return;
  }
  const sb = window.supabase.createClient(A.SUPABASE_URL, A.SUPABASE_CHAVE_PUBLICA, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  // ---------- utilidades ----------
  function msg(id, tipo, texto) {
    const el = $(id);
    el.className = 'msg ' + (tipo || '');
    el.textContent = texto || '';
  }
  const pasta = location.pathname.replace(/[^/]*$/, '');
  const urlDe = (pagina) => location.origin + pasta + pagina;

  function idade(dataISO) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO || '')) return -1;
    const n = new Date(dataISO + 'T12:00:00'), h = new Date();
    let i = h.getFullYear() - n.getFullYear();
    const m = h.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && h.getDate() < n.getDate())) i--;
    return i;
  }
  const senhaBoa = (s) => typeof s === 'string' && s.length >= 10 && /[A-Za-z]/.test(s) && /\d/.test(s);
  const emailBom = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

  // ---------- abas ----------
  function mostrar(aba) {
    document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('ativa', b.dataset.aba === aba));
    $('fEntrar').classList.toggle('oculto', aba !== 'entrar');
    $('fCadastro').classList.toggle('oculto', aba !== 'cadastro');
    $('fNovaSenha').classList.toggle('oculto', aba !== 'novasenha');
    $('fLink').classList.toggle('oculto', aba !== 'link');
    $('abas').classList.toggle('oculto', aba === 'novasenha' || aba === 'link');
  }
  document.querySelectorAll('#abas button').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.aba)));

  // ---------- para onde vai depois de entrar ----------
  // ---------- Sessão (mesmas regras do base.js) ----------
  const lerLS = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const gravarLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function ficouInativo() {
    const u = parseInt(lerLS('cl_atividade'), 10), lim = (parseInt(lerLS('cl_inativ_min'), 10) || 30) * 60000;
    return !!u && Date.now() - u > lim;
  }
  // Acabou de entrar: começa a contar o tempo e desconecta aparelhos além do limite
  async function novoAcesso(como) {
    gravarLS('cl_atividade', String(Date.now()));
    try {
      const { data } = await sb.rpc('registrar_sessao', { p_como: como || 'senha' });
      if (data > 0) { try { sessionStorage.setItem('cl_aviso_saiu', String(data)); } catch (e) {} }
    } catch (e) {}
  }
  const AVISOS_SAIU = {
    inativo: 'Por segurança, você saiu porque ficou um tempo sem usar. Entre de novo.',
    outro: 'Sua conta foi aberta em outro aparelho, então este foi desconectado. Se não foi você, troque sua senha.',
    codigo: 'Código de acesso rápido errado 3 vezes (ou vencido). Por segurança, entre com e-mail e senha.'
  };
  const saiu = new URLSearchParams(location.search).get('saiu');
  if (AVISOS_SAIU[saiu]) setTimeout(() => msg('mEntrar', 'info', AVISOS_SAIU[saiu]), 0);

  async function encaminhar() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { data: p, error } = await sb.from('perfis').select('status').eq('id', user.id).maybeSingle();
    if (error) { msg('mEntrar', 'erro', 'Não foi possível carregar seu perfil. Tente de novo.'); return; }
    if (!p) { modoCompletar(user); return; }
    if (p.status === 'suspenso' || p.status === 'banido') {
      await sb.auth.signOut({ scope: 'local' });
      msg('mEntrar', 'erro', p.status === 'banido'
        ? 'Esta conta foi encerrada por violar as regras.'
        : 'Sua conta está suspensa enquanto a administração analisa uma denúncia.');
      return;
    }
    location.replace(p.status === 'aprovado' ? 'inicio.html?aba=ultimas' : 'verificacao.html');
  }

  // ---------- CONVITE: completar o cadastro ----------
  let completando = false;
  async function modoCompletar(user) {
    completando = true;
    mostrar('cadastro');
    $('abas').classList.add('oculto');
    $('cEmail').value = user.email; $('cEmail').disabled = true;
    $('bCadastrar').textContent = 'Concluir cadastro';
    const { data } = await sb.rpc('meu_convite');
    const pad = data && data[0] && data[0].padrinho;
    msg('mCadastro', 'info', (pad ? '🎉 Você foi convidado por ' + pad + '! ' : '👋 Falta pouco! ') +
      'Complete seu cadastro e crie sua senha. Depois vem a verificação com selfie e documento.');
  }

  // ---------- Cadastro aberto ou só por convite ----------
  // Só por convite: a aba de cadastro some da tela (quem foi convidado entra pelo link do e-mail)
  sb.rpc('cadastro_aberto').then(({ data }) => {
    if (data === false && !completando) {
      const b = document.querySelector('#abas [data-aba="cadastro"]');
      if (b) b.remove();
      $('abas').style.gridTemplateColumns = '1fr';
      if (!$('fCadastro').classList.contains('oculto')) mostrar('entrar');
    }
  });

  // ---------- ENTRAR ----------
  let falhas = 0, travadoAte = 0;
  $('fEntrar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (Date.now() < travadoAte) {
      msg('mEntrar', 'erro', 'Muitas tentativas. Aguarde um minuto e tente de novo.'); return;
    }
    const email = $('eEmail').value.trim().toLowerCase(), senha = $('eSenha').value;
    if (!emailBom(email) || !senha) { msg('mEntrar', 'erro', 'Preencha e-mail e senha.'); return; }
    $('bEntrar').disabled = true; msg('mEntrar');
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    $('bEntrar').disabled = false;
    if (error) {
      falhas++;
      if (falhas >= 5) { travadoAte = Date.now() + 60000; falhas = 0; }
      const naoConfirmado = /confirm/i.test(error.message);
      msg('mEntrar', 'erro', naoConfirmado
        ? 'Confirme seu e-mail primeiro (veja a caixa de entrada e o spam).'
        : 'E-mail ou senha incorretos.');
      return;
    }
    $('eSenha').value = '';
    await novoAcesso('senha');
    encaminhar();
  });

  // ---------- ESQUECI A SENHA ----------
  $('bEsqueci').addEventListener('click', async () => {
    const email = $('eEmail').value.trim().toLowerCase();
    if (!emailBom(email)) { msg('mEntrar', 'erro', 'Digite seu e-mail no campo acima e toque de novo em "Esqueci minha senha".'); return; }
    await sb.auth.resetPasswordForEmail(email, { redirectTo: urlDe('entrar.html') });
    // Mensagem igual existindo ou não a conta (não revela quem é membro)
    msg('mEntrar', 'ok', 'Se este e-mail tiver conta, você vai receber um link para criar uma nova senha.');
  });

  // Link de "nova senha": quem ainda não tem perfil (convite) vai direto completar o cadastro
  async function aposRecuperacao() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const { data: p } = await sb.from('perfis').select('id').eq('id', user.id).maybeSingle();
    if (!p) modoCompletar(user); else mostrar('novasenha');
  }
  sb.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY' && !linkEmail) aposRecuperacao();
  });

  // ---------- LINK DO E-MAIL ----------
  // O e-mail traz ?token_hash=...&type=... e o código só é usado quando a pessoa toca em "Continuar".
  // Assim o Hotmail/Outlook (que abre os links sozinho para checar vírus) não queima o convite.
  const qs = new URLSearchParams(location.search);
  const hs = new URLSearchParams(location.hash.replace(/^#/, ''));
  const TIPOS_LINK = {
    invite:   ['🎉 Você foi convidado!', 'Toque em continuar para criar sua senha e completar seu cadastro.'],
    recovery: ['🔑 Criar nova senha', 'Toque em continuar para criar sua nova senha.'],
    email:    ['✉️ Confirmar e-mail', 'Toque em continuar para confirmar seu e-mail.'],
    signup:   ['✉️ Confirmar e-mail', 'Toque em continuar para confirmar seu e-mail.']
  };
  const linkEmail = qs.get('token_hash') && TIPOS_LINK[qs.get('type')] ? { hash: qs.get('token_hash'), tipo: qs.get('type') } : null;
  const linkComErro = hs.get('error_code') || hs.get('error') || qs.get('error_code');

  function linkVencido(tipo) {
    mostrar('link');
    $('lTitulo').textContent = '⏰ Este link já foi usado ou venceu';
    $('lTexto').textContent = 'Sem problema: digite seu e-mail e mandamos um link novo. Se você recebeu um convite, por ele você cria a senha e completa o cadastro.';
    $('bLink').classList.add('oculto'); $('lReenviar').classList.remove('oculto');
  }
  $('bReenviar').addEventListener('click', async () => {
    const email = $('lEmail').value.trim().toLowerCase();
    if (!emailBom(email)) { msg('mLink', 'erro', 'Digite um e-mail válido.'); return; }
    $('bReenviar').disabled = true;
    await sb.auth.resetPasswordForEmail(email, { redirectTo: urlDe('entrar.html') });
    msg('mLink', 'ok', 'Se este e-mail tiver convite ou conta, você vai receber um link novo em instantes (veja também o spam).');
  });

  if (linkEmail) {
    history.replaceState({}, '', location.pathname);   // tira o código da barra de endereço
    mostrar('link');
    $('lTitulo').textContent = TIPOS_LINK[linkEmail.tipo][0];
    $('lTexto').textContent = TIPOS_LINK[linkEmail.tipo][1];
    $('bLink').addEventListener('click', async () => {
      $('bLink').disabled = true; msg('mLink', 'info', 'Conferindo o link…');
      await sb.auth.signOut({ scope: 'local' });   // se outra conta estava aberta neste aparelho
      const { error } = await sb.auth.verifyOtp({ token_hash: linkEmail.hash, type: linkEmail.tipo });
      $('bLink').disabled = false;
      if (error) { msg('mLink', null, ''); linkVencido(linkEmail.tipo); return; }
      msg('mLink', null, '');
      await novoAcesso('link');
      if (linkEmail.tipo === 'recovery') aposRecuperacao(); else encaminhar();
    });
  } else if (linkComErro) {
    history.replaceState({}, '', location.pathname);
    linkVencido(hs.get('type') || 'invite');
  }

  $('fNovaSenha').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const s1 = $('nSenha').value, s2 = $('nSenha2').value;
    if (!senhaBoa(s1)) { msg('mNovaSenha', 'erro', 'A senha precisa ter 10 caracteres ou mais, com letras e números.'); return; }
    if (s1 !== s2) { msg('mNovaSenha', 'erro', 'As senhas não são iguais.'); return; }
    $('bNovaSenha').disabled = true;
    const { error } = await sb.auth.updateUser({ password: s1 });
    $('bNovaSenha').disabled = false;
    if (error) { msg('mNovaSenha', 'erro', 'Não foi possível salvar. Peça um novo link.'); return; }
    msg('mNovaSenha', 'ok', 'Senha alterada! Entrando…');
    setTimeout(encaminhar, 900);
  });

  // ---------- CADASTRO ----------
  const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
  $('cUf').innerHTML = '<option value="">UF</option>';
  UFS.forEach(u => { const o = document.createElement('option'); o.value = u; o.textContent = u; $('cUf').appendChild(o); });

  let tipo = null;
  const procura = new Set();

  function rotulos() {
    if (tipo !== 'casal') { $('lNasc1').textContent = 'Data de nascimento'; return; }
    const [s1, s2] = $('cComp').value.split('-');
    const pron = (s) => s === 'M' ? 'dele' : 'dela';
    const igual = s1 === s2;
    $('lNasc1').textContent = 'Nascimento ' + pron(s1) + (igual ? ' (1)' : '');
    $('lNasc2').textContent = 'Nascimento ' + pron(s2) + (igual ? ' (2)' : '');
  }

  document.querySelectorAll('#tipos .tipo').forEach(t => t.addEventListener('click', () => {
    tipo = t.dataset.tipo;
    document.querySelectorAll('#tipos .tipo').forEach(x => x.classList.toggle('sel', x === t));
    $('blocoCasal').classList.toggle('oculto', tipo !== 'casal');
    $('blocoNasc2').classList.toggle('oculto', tipo !== 'casal');
    $('blocoDados').classList.remove('oculto');
    $('t18').textContent = tipo === 'casal'
      ? 'Declaramos que os DOIS têm 18 anos ou mais, que os dois concordam com este perfil, e vamos comprovar com documento na verificação.'
      : 'Declaro que tenho 18 anos ou mais e vou comprovar com documento na verificação.';
    rotulos();
  }));
  $('cComp').addEventListener('change', rotulos);

  document.querySelectorAll('#procura .chip').forEach(c => c.addEventListener('click', () => {
    if (procura.has(c.dataset.v)) procura.delete(c.dataset.v); else procura.add(c.dataset.v);
    c.classList.toggle('sel', procura.has(c.dataset.v));
  }));

  // apelido disponível?
  let apelidoOk = false, apelidoTimer;
  $('cApelido').addEventListener('input', () => {
    clearTimeout(apelidoTimer);
    const v = $('cApelido').value.trim().replace(/\s+/g, ' '), d = $('dApelido');
    apelidoOk = false;
    // Regras: 3 a 24 caracteres; letras (com acento), números, espaço, ponto ou _
    const motivo = v.length < 3 ? 'Muito curto: use pelo menos 3 caracteres.'
      : v.length > 24 ? 'Muito longo: no máximo 24 caracteres.'
      : /[^\p{L}\p{N}_. ]/u.test(v) ? 'Não use "' + (v.match(/[^\p{L}\p{N}_. ]/u) || [''])[0] + '". Pode: letras, números, espaço, ponto e _.'
      : '';
    if (motivo) { d.className = 'dica ruim'; d.textContent = motivo; return; }
    d.className = 'dica'; d.textContent = 'Verificando…';
    apelidoTimer = setTimeout(async () => {
      const { data, error } = await sb.rpc('apelido_disponivel', { p_apelido: v });
      if ($('cApelido').value.trim().replace(/\s+/g, ' ') !== v) return;
      apelidoOk = !error && data === true;
      d.className = 'dica ' + (apelidoOk ? 'ok' : 'ruim');
      d.textContent = apelidoOk ? 'Disponível ✓' : 'Este apelido já está em uso.';
    }, 450);
  });

  $('cSenha').addEventListener('input', () => {
    const ok = senhaBoa($('cSenha').value);
    $('dSenha').className = 'dica ' + (ok ? 'ok' : 'ruim');
    if ($('cSenha2').value) conferirSenhas('cSenha', 'cSenha2', 'dSenha2');
  });

  // ---------- Confere na hora (não espera o fim do cadastro) ----------
  // Data de nascimento: só maiores de 18, sem datas impossíveis (ex.: 2077)
  const hojeISO = new Date().toISOString().slice(0, 10);
  const menos = (anos) => { const d = new Date(); d.setFullYear(d.getFullYear() - anos); return d.toISOString().slice(0, 10); };
  ['cNasc1', 'cNasc2'].forEach(id => { $(id).max = menos(18); $(id).min = menos(100); });
  function signoDe(iso) {
    const m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10)), v = m * 100 + d;
    const t = [[120, 'Capricórnio'], [219, 'Aquário'], [320, 'Peixes'], [420, 'Áries'], [520, 'Touro'], [620, 'Gêmeos'],
               [722, 'Câncer'], [822, 'Leão'], [922, 'Virgem'], [1022, 'Libra'], [1121, 'Escorpião'], [1221, 'Sagitário'], [1231, 'Capricórnio']];
    for (const [lim, nome] of t) if (v <= lim) return nome;
    return '';
  }
  function conferirNascimento(id, dica) {
    const v = $(id).value, d = $(dica);
    if (!v) { d.textContent = ''; d.className = 'dica'; return true; }
    const i = idade(v);
    let txt = '', ok = false;
    if (i < 0 || v > hojeISO) txt = '✗ Data no futuro. Confira o ano (ex.: 1985).';
    else if (i < 18) txt = '✗ Só maiores de 18 anos podem entrar na Comunidade.';
    else if (i > 100) txt = '✗ Ano inválido. Confira a data.';
    else { txt = '✓ ' + i + ' anos · Signo de ' + signoDe(v); ok = true; }
    d.textContent = txt; d.className = 'dica ' + (ok ? 'ok' : 'ruim');
    return ok;
  }
  $('cNasc1').addEventListener('change', () => conferirNascimento('cNasc1', 'dNasc1'));
  $('cNasc1').addEventListener('blur', () => conferirNascimento('cNasc1', 'dNasc1'));
  $('cNasc2').addEventListener('change', () => conferirNascimento('cNasc2', 'dNasc2'));
  $('cNasc2').addEventListener('blur', () => conferirNascimento('cNasc2', 'dNasc2'));
  // Senhas: avisa já na segunda digitação
  function conferirSenhas(a, b, dica) {
    const s1 = $(a).value, s2 = $(b).value, d = $(dica);
    if (!s2) { d.textContent = ''; d.className = 'dica'; return false; }
    const igual = s1 === s2;
    const parcial = !igual && s1.startsWith(s2);
    d.textContent = igual ? '✓ As senhas conferem' : parcial ? 'Continue digitando…' : '✗ As senhas não são iguais';
    d.className = 'dica ' + (igual ? 'ok' : parcial ? '' : 'ruim');
    return igual;
  }
  $('cSenha2').addEventListener('input', () => conferirSenhas('cSenha', 'cSenha2', 'dSenha2'));
  $('cSenha2').addEventListener('blur', () => { if ($('cSenha2').value && $('cSenha').value !== $('cSenha2').value) { $('dSenha2').textContent = '✗ As senhas não são iguais'; $('dSenha2').className = 'dica ruim'; } });
  $('nSenha2').addEventListener('input', () => conferirSenhas('nSenha', 'nSenha2', 'dNSenha2'));

  $('fCadastro').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const erro = (t) => msg('mCadastro', 'erro', t);
    if (!tipo) return erro('Escolha: Casal, Solteira ou Solteiro.');

    let sexo1, sexo2 = '';
    if (tipo === 'casal') [sexo1, sexo2] = $('cComp').value.split('-');
    else sexo1 = tipo === 'solteira' ? 'F' : 'M';

    const n1 = $('cNasc1').value, n2 = tipo === 'casal' ? $('cNasc2').value : '';
    const i1 = idade(n1), i2 = tipo === 'casal' ? idade(n2) : 99;
    if (i1 < 0 || (tipo === 'casal' && i2 < 0)) return erro('Preencha a data de nascimento' + (tipo === 'casal' ? ' dos dois.' : '.'));
    if (i1 < 18 || i2 < 18) return erro('Cadastro permitido somente para maiores de 18 anos' + (tipo === 'casal' ? ' (os dois).' : '.'));
    if (i1 > 100 || i2 > 100) return erro('Data de nascimento inválida.');

    const apelido = $('cApelido').value.trim().replace(/\s+/g, ' ');
    if (!apelidoOk) return erro($('dApelido').textContent && /ruim/.test($('dApelido').className) ? 'Apelido: ' + $('dApelido').textContent : 'Escolha um apelido válido e disponível.');
    const cidade = $('cCidade').value.trim(), uf = $('cUf').value;
    if (cidade.length < 2 || !uf) return erro('Informe cidade e UF.');
    if (procura.size === 0) return erro('Marque quem vocês procuram.');

    const email = $('cEmail').value.trim().toLowerCase();
    if (!emailBom(email)) return erro('E-mail inválido.');
    const s1 = $('cSenha').value, s2 = $('cSenha2').value;
    if (!senhaBoa(s1)) return erro('A senha precisa ter 10 caracteres ou mais, com letras e números.');
    if (s1 !== s2) return erro('As senhas não são iguais.');
    if (s1.toLowerCase().includes(apelido.toLowerCase())) return erro('A senha não pode conter o apelido.');
    if (!$('a18').checked || !$('aRegras').checked || !$('aDados').checked)
      return erro('É preciso marcar as três confirmações para criar a conta.');

    $('bCadastrar').disabled = true; msg('mCadastro');
    if (completando) {
      const dados = { apelido, tipo, sexo_1: sexo1, nascimento_1: n1, sexo_2: sexo2, nascimento_2: n2,
        cidade, uf, procura: [...procura], aceite_termos: 'sim', aceite_maioridade: 'sim',
        aceite_dados_sensiveis: 'sim', termos_versao: A.TERMOS_VERSAO };
      const r1 = await sb.auth.updateUser({ password: s1 });
      if (r1.error) { $('bCadastrar').disabled = false; return erro('Não foi possível salvar a senha. Tente outra.'); }
      const r2 = await sb.rpc('completar_cadastro', { p_dados: dados });
      $('bCadastrar').disabled = false;
      if (r2.error) {
        return erro(/18 anos|Convite|completo|aceitar/.test(r2.error.message) ? r2.error.message
          : 'Não foi possível concluir. Confira a idade e se o apelido ainda está livre.');
      }
      msg('mCadastro', 'ok', 'Cadastro concluído! Indo para a verificação…');
      setTimeout(encaminhar, 900);
      return;
    }
    const { error } = await sb.auth.signUp({
      email, password: s1,
      options: {
        emailRedirectTo: urlDe('entrar.html'),
        data: {
          apelido, tipo, sexo_1: sexo1, nascimento_1: n1, sexo_2: sexo2, nascimento_2: n2,
          cidade, uf, procura: [...procura],
          aceite_termos: 'sim', aceite_maioridade: 'sim', aceite_dados_sensiveis: 'sim',
          termos_versao: A.TERMOS_VERSAO
        }
      }
    });
    $('bCadastrar').disabled = false;

    if (error) {
      if (/registered|already/i.test(error.message)) return erro('Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci minha senha".');
      if (/convite/i.test(error.message)) return erro('No momento, a entrada é somente por convite de um membro.');
      if (/database error/i.test(error.message)) return erro('Não foi possível criar a conta. Confira a idade e se o apelido ainda está livre (ou, se o cadastro estiver fechado, peça um convite).');
      if (/rate|too many/i.test(error.message)) return erro('Muitas tentativas. Aguarde alguns minutos.');
      return erro('Não foi possível criar a conta agora. Tente de novo em instantes.');
    }
    $('cSenha').value = $('cSenha2').value = '';
    $('blocoDados').classList.add('oculto');
    msg('mCadastro', 'ok', 'Conta criada! Enviamos um link para ' + email +
      '. Abra o e-mail (veja também o spam), confirme e depois entre para fazer a verificação do perfil.');
  });

  // Já está logado? (ou voltou pelo link de confirmação) → segue direto
  if (!linkEmail && !linkComErro) sb.auth.getSession().then(({ data }) => {
    if (!data.session || location.hash.includes('type=recovery')) return;
    // Ficou sem usar além do tempo: pede login e senha de novo
    // (com Acesso Rápido neste aparelho, segue e o app pede o código)
    if (saiu || (ficouInativo() && lerLS('cl_codigo_aparelho') !== '1')) { sb.auth.signOut({ scope: 'local' }); return; }
    encaminhar();
  });
  // Teclado: Enter ou espaço marcam o tipo de perfil e as etiquetas de "procuram"
  document.querySelectorAll('#tipos .tipo, #procura .chip').forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); e.click(); } }));
})();
