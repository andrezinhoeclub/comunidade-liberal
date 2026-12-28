// admin.js — v2.17 — verificações, membros (privilégios), e-mails, planos, destaques, lugares, denúncias e suporte
(async function () {
  'use strict';
  const { sb, $, msg, idade, dataBR, formacao, exigirLogin, exigirMembro, moldura, toast } = window.BASE;

  await exigirLogin();
  const { data: souAdmin } = await sb.rpc('e_admin');
  $('carregando').classList.add('oculto');
  if (souAdmin !== true) { $('negado').classList.remove('oculto'); return; }
  const { perfil: eu, assinatura } = await exigirMembro();
  moldura(eu, assinatura, '');
  $('painel').classList.remove('oculto');

  // ---------- Abas ----------
  const ABAS = { verif: 'abaVerif', eventos: 'abaEventos', membros: 'abaMembros', emails: 'abaEmails', planos: 'abaPlanos', destaques: 'abaDestaques', lugares: 'abaLugares', suporte: 'abaSuporte', influenciadores: 'abaInfl', denuncias: 'abaDenuncias' };
  document.querySelectorAll('#abasAdmin button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#abasAdmin button').forEach(x => x.classList.toggle('sel', x === b));
    Object.entries(ABAS).forEach(([k, id]) => $(id).classList.toggle('oculto', k !== b.dataset.aba));
    if (b.dataset.aba === 'membros') carregarMembros();
    if (b.dataset.aba === 'emails') { limparVelhos(true); carregarEmails(); }
    if (b.dataset.aba === 'planos') carregarPlanos();
    if (b.dataset.aba === 'destaques') carregarDestaques();
    if (b.dataset.aba === 'eventos') carregarEventos();
    if (b.dataset.aba === 'lugares') carregarLugares();
    if (b.dataset.aba === 'suporte') carregarSuporte();
    if (b.dataset.aba === 'influenciadores') carregarInfluenciadores();
    if (b.dataset.aba === 'denuncias') carregarDenuncias();
  }));
  // E-mail ao membro depois da análise da verificação (função "avisar" no Supabase)
  async function avisarPorEmail(idVerif, card, prefixo) {
    try {
      const { data, error } = await sb.functions.invoke('avisar', { body: { verificacao: idVerif } });
      const erro = error ? ((await (error.context && error.context.json ? error.context.json().catch(() => null) : null)) || {}).erro || error.message : (data && data.erro);
      resultado(card, erro ? 'erro' : 'ok', prefixo + (erro ? ' — mas o e-mail NÃO foi enviado: ' + erro : ' — e-mail enviado ao membro ✉️'));
    } catch (e) { resultado(card, 'erro', prefixo + ' — mas o e-mail NÃO foi enviado.'); }
  }
  // Banir = apagar a conta inteira (função "excluir-conta" no Supabase): perfil, apelido, fotos,
  // conversas, tudo. O e-mail fica livre para um convite novo no futuro.
  async function excluirConta(id) {
    try {
      const { data, error } = await sb.functions.invoke('excluir-conta', { body: { alvo: id } });
      const erro = error ? ((await (error.context && error.context.json ? error.context.json().catch(() => null) : null)) || {}).erro || error.message : (data && data.erro);
      return erro || null;
    } catch (e) { return 'Não foi possível falar com o servidor.'; }
  }
  const AVISO_BANIR = 'Isso APAGA a conta inteira para sempre (perfil, fotos, conversas, tudo) e libera o apelido e o e-mail. Toque de novo para confirmar.';
  const novoEl = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };

  // ---------- Membros ----------
  let filtroM = '', timerM;
  document.querySelectorAll('#mFiltro .chip').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('#mFiltro .chip').forEach(x => x.classList.toggle('sel', x === c));
    filtroM = c.dataset.f; carregarMembros();
  }));
  $('mBusca').addEventListener('input', () => { clearTimeout(timerM); timerM = setTimeout(carregarMembros, 400); });

  // Cadastro aberto / só por convite
  async function carregarCadastro() {
    const { data } = await sb.from('config').select('valor').eq('chave', 'cadastro_aberto').maybeSingle();
    const aberto = !data || data.valor === true;
    document.querySelectorAll('#cadAberto .chip').forEach(c => c.classList.toggle('sel', (c.dataset.v === 'true') === aberto));
  }
  document.querySelectorAll('#cadAberto .chip').forEach(c => c.addEventListener('click', async () => {
    const { error } = await sb.from('config').upsert({ chave: 'cadastro_aberto', valor: c.dataset.v === 'true' });
    toast(error ? 'Erro: ' + error.message : (c.dataset.v === 'true' ? 'Cadastro ABERTO ✓' : 'Entrada só por convite ✓'));
    carregarCadastro();
  }));

  // Segurança do login (aparelhos por vez e tempo sem uso)
  const REGRAS_SG = { sgSolteiro: ['acessos_solteiro', 1], sgSolteira: ['acessos_solteira', 1], sgCasal: ['acessos_casal', 2], sgInativo: ['inatividade_min', 30], sgForum: ['forum_min_respostas', 25] };
  async function carregarSeguranca() {
    const { data } = await sb.from('config').select('chave, valor').in('chave', Object.values(REGRAS_SG).map(x => x[0]));
    const v = {}; (data || []).forEach(r => { v[r.chave] = r.valor; });
    Object.entries(REGRAS_SG).forEach(([id, [k, pad]]) => { $(id).value = v[k] != null ? v[k] : pad; });
  }
  $('sgSalvar').addEventListener('click', async () => {
    const linhas = Object.entries(REGRAS_SG).map(([id, [k, pad]]) => {
      let n = parseInt($(id).value, 10); if (isNaN(n) || (n < 1 && k !== 'forum_min_respostas')) n = pad;
      if (k === 'forum_min_respostas') n = Math.min(200, Math.max(0, n));
      else if (k === 'inatividade_min') n = Math.min(1440, Math.max(5, n)); else n = Math.min(5, n);
      return { chave: k, valor: n };
    });
    const { error } = await sb.from('config').upsert(linhas);
    toast(error ? 'Erro: ' + error.message : 'Regras de login salvas ✓'); carregarSeguranca();
  });

  // Atalho: da lista de membros direto para a verificação daquela pessoa
  async function irParaVerificacao(idPerfil) {
    const aba = document.querySelector('#abasAdmin [data-aba="verif"]'); aba.click();
    await carregar();
    const card = [...document.querySelectorAll('#lista > .cartao')].find(c => c.dataset.perfil === idPerfil);
    if (!card) { toast('Essa pessoa ainda não enviou a verificação (documento e selfie).'); return; }
    card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    card.classList.add('destaque-verif'); setTimeout(() => card.classList.remove('destaque-verif'), 2500);
  }

  // Ficha do membro: painel que sobe de baixo no celular e abre ao lado no computador
  let fichaVolta = null;
  function fichaAbrir(titulo, sub) {
    const f = $('ficha'); $('fTitulo').textContent = titulo; $('fSub').textContent = sub;
    fichaVolta = document.activeElement; f.classList.remove('oculto'); document.body.classList.add('ficha-aberta');
    const fechar = () => { f.classList.add('oculto'); document.body.classList.remove('ficha-aberta'); document.removeEventListener('keydown', tecla); if (fichaVolta && fichaVolta.focus) fichaVolta.focus(); };
    const tecla = (ev) => { if (ev.key === 'Escape') fechar(); };
    document.addEventListener('keydown', tecla);
    $('fFechar').onclick = fechar; $('fFundo').onclick = fechar;
    setTimeout(() => $('fFechar').focus(), 0);
    return fechar;
  }

  async function carregarMembros() {
    carregarCadastro(); carregarSeguranca();
    let q = sb.from('perfis').select('id, numero, apelido, tipo, sexo_1, sexo_2, cidade, uf, status, isento, acesso_ate, teste_ate, criado_em')
      .order('criado_em', { ascending: false }).limit(50);
    const busca = $('mBusca').value.trim().replace(/[%_\\,()]/g, '');
    if (/^\d+$/.test(busca)) q = q.eq('numero', Number(busca));
    else if (busca) q = q.ilike('apelido', '%' + busca + '%');
    const { data: adms } = await sb.from('admins').select('user_id, criado_em').order('criado_em');
    const ADM = new Set((adms || []).map(x => x.user_id));
    const dono = adms && adms[0] ? adms[0].user_id : null;
    const { data: infl } = await sb.from('influenciadores').select('perfil, comissao_pct, chave_pix');
    const INFL = new Map((infl || []).map(x => [x.perfil, x]));
    if (filtroM === 'isento') q = q.eq('isento', true);
    else if (filtroM === 'influenciador') q = q.in('id', INFL.size ? [...INFL.keys()] : ['00000000-0000-0000-0000-000000000000']);
    else if (filtroM === 'admin') q = q.in('id', [...ADM].length ? [...ADM] : ['00000000-0000-0000-0000-000000000000']);
    else if (filtroM) q = q.eq('status', filtroM);
    const { data, error } = await q;
    $('mLista').innerHTML = '';
    if (error) { $('mLista').textContent = 'Erro: ' + error.message; return; }
    if (!data.length) { $('mLista').appendChild(novoEl('p', 'suave', 'Ninguém encontrado.')); return; }
    data.forEach(m => {
      const ehAdm = ADM.has(m.id);
      const agora = new Date();
      const ativo = m.isento || (m.acesso_ate && new Date(m.acesso_ate) > agora);
      const emTeste = !m.isento && m.teste_ate && new Date(m.teste_ate) > agora && m.acesso_ate && new Date(m.acesso_ate) > agora && new Date(m.acesso_ate) <= new Date(new Date(m.teste_ate).getTime() + 60000);
      const dt = (d) => new Date(d).toLocaleDateString('pt-BR');
      const curto = ehAdm ? 'Admin, sem mensalidade' : INFL.has(m.id) ? 'Influenciador, ' + INFL.get(m.id).comissao_pct + '%' : m.isento ? 'Isento' : emTeste ? 'Teste até ' + dt(m.acesso_ate) : m.acesso_ate ? (ativo ? 'Até ' : 'Venceu ') + dt(m.acesso_ate) : 'Sem plano';
      const longo = ehAdm ? 'Admin: não paga mensalidade, a data de vencimento não vale' : m.isento ? 'Isento, não paga mensalidade' : emTeste ? 'Teste grátis até ' + dt(m.acesso_ate) : m.acesso_ate ? (ativo ? 'Acesso até ' : 'Venceu em ') + dt(m.acesso_ate) : 'Sem assinatura';
      const ROT = { aprovado: 'Aprovado', pendente: 'Aguardando verificação', suspenso: 'Suspenso', banido: 'Banido' };
      const tipoTxt = formacao(m);

      // linha da lista: toque abre a ficha
      const linha = novoEl('div', 'mrow st-' + m.status); linha.tabIndex = 0; linha.setAttribute('role', 'button');
      linha.setAttribute('aria-label', 'Abrir ficha de ' + m.apelido);
      const esq = novoEl('div', 'mrow-esq');
      const nome = novoEl('div', 'mrow-nome'); nome.append(novoEl('b', null, m.apelido), novoEl('span', 'mrow-num', 'nº ' + m.numero));
      if (ehAdm) nome.appendChild(novoEl('span', 'mrow-tag', 'admin'));
      if (INFL.has(m.id)) nome.appendChild(novoEl('span', 'mrow-tag', 'influenciador'));
      esq.append(nome, novoEl('div', 'mrow-sub', tipoTxt + ' · ' + m.cidade + '/' + m.uf));
      const dir = novoEl('div', 'mrow-dir');
      dir.append(novoEl('div', 'mrow-acesso' + (ehAdm ? ' isento' : !ativo && m.acesso_ate ? ' venceu' : m.isento ? ' isento' : ''), curto));
      if (m.status === 'pendente') {
        const bv = novoEl('button', 'mrow-verificar', 'Verificar agora'); bv.type = 'button';
        bv.addEventListener('click', (ev) => { ev.stopPropagation(); irParaVerificacao(m.id); });
        bv.addEventListener('keydown', (ev) => ev.stopPropagation());
        dir.appendChild(bv);
      } else if (m.status !== 'aprovado') dir.appendChild(novoEl('div', 'mrow-st', ROT[m.status] || m.status));
      linha.append(esq, dir, novoEl('span', 'mrow-seta', '›'));
      const abrir = () => abrirFicha();
      linha.addEventListener('click', abrir);
      linha.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(); } });
      $('mLista').appendChild(linha);

      function abrirFicha() {
        const fecharFicha = fichaAbrir(m.apelido, 'nº ' + m.numero + ' · ' + (ROT[m.status] || m.status) + (ehAdm ? ' · admin' : ''));
        const corpo = $('fCorpo'); corpo.innerHTML = '';
        const dados = novoEl('dl', 'f-dados');
        [['Perfil', tipoTxt], ['Cidade', m.cidade + '/' + m.uf], ['Acesso', longo], ['Cadastro', m.criado_em ? dt(m.criado_em) : '—']].forEach(([k, v]) => { dados.append(novoEl('dt', null, k), novoEl('dd', null, v)); });
        corpo.appendChild(dados);
        // Aprovado/recusado mas o e-mail de aviso não saiu (ex.: senha do e-mail vencida): permite reenviar
        if (m.status !== 'pendente') {
          const sE = secao('E-mail de aprovação'); sE.classList.add('oculto');
          sb.from('verificacoes').select('id, status').eq('perfil', m.id).in('status', ['aprovada', 'recusada']).is('avisado_em', null).order('id', { ascending: false }).limit(1)
            .then(({ data: pend }) => {
              if (!pend || !pend.length) return;
              const vp = pend[0];
              sE.classList.remove('oculto');
              sE.appendChild(novoEl('p', 'f-nota', 'O e-mail de ' + (vp.status === 'aprovada' ? 'aprovação' : 'recusa') + ' ainda não foi enviado para ' + m.apelido + '.'));
              const bE = novoEl('button', 'f-item f-destaque'); bE.type = 'button';
              bE.append(novoEl('span', 'f-t', 'Reenviar e-mail agora'), novoEl('span', 'f-d', 'Envia o aviso de ' + (vp.status === 'aprovada' ? 'aprovação' : 'recusa') + ' para o e-mail do membro'));
              bE.addEventListener('click', async () => {
                bE.disabled = true;
                try {
                  const { data, error } = await sb.functions.invoke('avisar', { body: { verificacao: vp.id } });
                  const erro = error ? ((await (error.context && error.context.json ? error.context.json().catch(() => null) : null)) || {}).erro || error.message : (data && data.erro);
                  if (erro) { toast('E-mail não enviado: ' + erro); bE.disabled = false; return; }
                  toast('E-mail enviado ✉️'); sE.classList.add('oculto');
                } catch (e) { toast('E-mail não enviado.'); bE.disabled = false; }
              });
              sE.appendChild(bE);
            });
        }
        const rpc = async (isento, dias) => { const { error: e } = await sb.rpc('admin_definir_acesso', { p_id: m.id, p_isento: isento, p_somar_dias: dias }); toast(e ? 'Erro: ' + e.message : 'Feito ✓'); return !e; };
        const status = async (st) => { const { error: e } = await sb.from('perfis').update({ status: st }).eq('id', m.id); toast(e ? 'Erro: ' + e.message : 'Feito ✓'); return !e; };
        const admin = async (sim) => { const { error: e } = await sb.rpc('admin_definir_admin', { p_id: m.id, p_admin: sim }); toast(e ? 'Erro: ' + e.message : (sim ? m.apelido + ' agora é admin ✓' : 'Admin removido ✓')); return !e; };
        let ultimoAviso = '';
        const confirmar = (texto) => { if (ultimoAviso === texto) return true; ultimoAviso = texto; toast(texto); setTimeout(() => { ultimoAviso = ''; }, 5000); return false; };
        const secao = (titulo) => { const sec = novoEl('div', 'f-sec'); sec.appendChild(novoEl('h3', null, titulo)); corpo.appendChild(sec); return sec; };
        const item = (sec, titulo, dica, acao, cls) => {
          const b = novoEl('button', 'f-item' + (cls ? ' ' + cls : '')); b.type = 'button';
          b.append(novoEl('span', 'f-t', titulo)); if (dica) b.append(novoEl('span', 'f-d', dica));
          b.addEventListener('click', async () => { b.disabled = true; const r = await acao(); if (r === false) { b.disabled = false; return; } fecharFicha(); carregarMembros(); });
          sec.appendChild(b); return b;
        };
        if (m.status === 'pendente') {
          const sV = secao('Verificação');
          const bV = novoEl('button', 'f-item f-destaque'); bV.type = 'button';
          bV.append(novoEl('span', 'f-t', 'Verificar agora'), novoEl('span', 'f-d', 'Abre o documento e a selfie para aprovar ou recusar'));
          bV.addEventListener('click', () => { fecharFicha(); irParaVerificacao(m.id); });
          sV.appendChild(bV);
        }
        // influenciador: isento de mensalidade e recebe comissão sobre quem ele convidou
        if (!ehAdm) {
          const sI = secao('Influenciador');
          const inf = INFL.get(m.id);
          sI.appendChild(novoEl('p', 'f-nota', inf
            ? 'Comissão de ' + inf.comissao_pct + '% sobre o valor líquido dos pagamentos de quem ele convidou. Pix: ' + (inf.chave_pix || 'não informado') + '. Não paga mensalidade.'
            : 'Quem é influenciador não paga mensalidade e recebe comissão sobre o valor líquido dos pagamentos de quem ele convidou.'));
          const form = novoEl('div', 'f-inf');
          const pct = novoEl('input'); pct.type = 'number'; pct.inputMode = 'decimal'; pct.min = '0'; pct.max = '100'; pct.step = '0.5'; pct.value = inf ? inf.comissao_pct : 40;
          const pix = novoEl('input'); pix.type = 'text'; pix.maxLength = 120; pix.value = (inf && inf.chave_pix) || ''; pix.placeholder = 'Chave Pix para o repasse';
          const cp = novoEl('label', 'plano-campo'); cp.append(novoEl('span', null, 'Comissão (%)'), pct);
          const cx = novoEl('label', 'plano-campo'); cx.append(novoEl('span', null, 'Chave Pix'), pix);
          const salvarInf = novoEl('button', 'f-sec-btn', inf ? 'Salvar comissão e Pix' : 'Tornar influenciador'); salvarInf.type = 'button';
          salvarInf.addEventListener('click', async () => {
            const v = Number(pct.value);
            if (!(v >= 0 && v <= 100)) { toast('A comissão vai de 0 a 100%.'); return; }
            salvarInf.disabled = true;
            const { error: e } = await sb.rpc('admin_definir_influenciador', { p_id: m.id, p_sim: true, p_pct: v, p_pix: pix.value.trim() || null });
            toast(e ? 'Erro: ' + e.message : (inf ? 'Salvo ✓' : m.apelido + ' agora é influenciador e está isento de mensalidade ✓'));
            if (e) { salvarInf.disabled = false; return; }
            fecharFicha(); carregarMembros();
          });
          form.append(cp, cx, salvarInf); sI.appendChild(form);
          if (inf) item(sI, 'Tirar status de influenciador', 'Volta a pagar mensalidade; para de gerar comissão', async () => {
            if (!confirmar('Tirar o status de ' + m.apelido + '? Ele volta a pagar mensalidade e os pagamentos novos dos convidados deixam de gerar comissão. Toque de novo para confirmar.')) return false;
            const { error: e } = await sb.rpc('admin_definir_influenciador', { p_id: m.id, p_sim: false });
            toast(e ? 'Erro: ' + e.message : 'Status removido ✓'); return !e;
          });
        }
        const sMens = ehAdm ? null : secao('Mensalidade');
        if (!ehAdm) item(sMens, m.isento ? 'Voltar a cobrar' : 'Isentar mensalidade', m.isento ? 'Passa a pagar de novo' : 'Acesso livre, sem cobrança', () => rpc(!m.isento, 0));
        if (!ehAdm) item(sMens, 'Dar 30 dias grátis', 'Soma 30 dias ao acesso', () => rpc(null, 30));
        if (!ehAdm) item(sMens, 'Tirar 30 dias', 'Diminui 30 dias do acesso', () => rpc(null, -30));
        const sConta = secao('Conta');
        const lk = novoEl('a', 'f-item', ''); lk.href = 'perfil.html?id=' + encodeURIComponent(m.id); lk.append(novoEl('span', 'f-t', 'Ver perfil'), novoEl('span', 'f-d', 'Abre a página do membro')); sConta.appendChild(lk);
        if (m.status === 'aprovado') item(sConta, 'Suspender', 'Bloqueia o acesso, sem apagar nada', () => status('suspenso'));
        if (m.status === 'suspenso') item(sConta, 'Reativar', 'Libera o acesso de novo', () => status('aprovado'));
        if (m.status === 'aprovado' && !ehAdm) item(sConta, 'Tornar admin', 'Vê tudo, inclusive álbuns privados', async () => {
          if (!confirmar('Admin vê tudo, inclusive álbuns privados e conversas. Toque de novo para confirmar.')) return false; return admin(true); });
        if (ehAdm && m.id !== eu.id && m.id !== dono) item(sConta, 'Tirar admin', 'Volta a ser membro comum', async () => {
          if (!confirmar('Toque de novo em Tirar admin para confirmar.')) return false; return admin(false); });
        if (!ehAdm) {
          const perigo = novoEl('div', 'f-sec f-perigo');
          perigo.append(novoEl('h3', null, 'Excluir conta'),
            novoEl('p', null, 'Apaga o perfil, as fotos e as conversas de ' + m.apelido + '. O nº ' + m.numero + ' é apagado junto com a conta. O e-mail e o apelido ficam livres.'));
          const bEx = novoEl('button', 'f-excluir', 'Excluir conta'); bEx.type = 'button';
          const conf = novoEl('div', 'f-conf oculto');
          conf.appendChild(novoEl('p', null, 'Excluir ' + m.apelido + ' (nº ' + m.numero + ') de vez? Não dá para desfazer.'));
          const bNao = novoEl('button', 'f-cancelar', 'Cancelar'); bNao.type = 'button';
          const bSim = novoEl('button', 'f-excluir', 'Sim, excluir'); bSim.type = 'button';
          bEx.addEventListener('click', () => { conf.classList.remove('oculto'); bEx.classList.add('oculto'); bNao.focus(); });
          bNao.addEventListener('click', () => { conf.classList.add('oculto'); bEx.classList.remove('oculto'); bEx.focus(); });
          bSim.addEventListener('click', async () => {
            bSim.disabled = true; bNao.disabled = true;
            const erro = await excluirConta(m.id);
            toast(erro ? 'Erro: ' + erro : 'Conta excluída ✓ O nº ' + m.numero + ' foi apagado junto.');
            if (erro) { bSim.disabled = false; bNao.disabled = false; return; }
            fecharFicha(); carregarMembros();
          });
          const par = novoEl('div', 'f-par'); par.append(bNao, bSim); conf.appendChild(par);
          perigo.append(bEx, conf); corpo.appendChild(perigo);
        }
      }
    });
  }


  // ---------- Influenciadores: fechamento do mês ----------
  let mesInfl = new Date(); mesInfl.setDate(1);
  const mesISO = () => mesInfl.getFullYear() + '-' + String(mesInfl.getMonth() + 1).padStart(2, '0') + '-01';
  const mesTxt = () => mesInfl.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
  $('iAnt').addEventListener('click', () => { mesInfl.setMonth(mesInfl.getMonth() - 1); carregarInfluenciadores(); });
  $('iProx').addEventListener('click', () => { mesInfl.setMonth(mesInfl.getMonth() + 1); carregarInfluenciadores(); });
  $('iTaxaSalvar').addEventListener('click', async () => {
    const t = Number($('iTaxa').value);
    if (!(t >= 0 && t < 100)) { toast('A taxa vai de 0 a 99%.'); return; }
    const { error } = await sb.rpc('admin_taxa_google', { p_taxa: t });
    toast(error ? 'Erro: ' + error.message : 'Taxa salva ✓'); if (!error) carregarInfluenciadores();
  });
  async function carregarInfluenciadores() {
    $('iMes').textContent = mesTxt();
    const box = $('iLista'); box.innerHTML = '';
    const { data: taxa } = await sb.rpc('admin_taxa_google', { p_taxa: null });
    if (taxa != null && document.activeElement !== $('iTaxa')) $('iTaxa').value = taxa;
    const { data, error } = await sb.rpc('admin_comissoes', { p_mes: mesISO() });
    if (error) { box.textContent = 'Erro: ' + error.message + ' (falta rodar o SQL das comissões no Supabase)'; $('iTotal').textContent = ''; return; }
    if (!data.length) { box.appendChild(novoEl('p', 'suave', 'Nenhum influenciador ainda. Na aba Membros, abra a ficha de alguém e toque em "Tornar influenciador".')); $('iTotal').textContent = ''; return; }
    const aRepassar = data.filter(x => !x.pago).reduce((t, x) => t + Number(x.comissao), 0);
    $('iTotal').textContent = 'A repassar em ' + mesTxt() + ': ' + brl(aRepassar);
    data.forEach(x => {
      const linha = novoEl('div', 'mrow ' + (x.pago ? 'st-aprovado' : Number(x.comissao) > 0 ? 'st-pendente' : 'st-neutro')); linha.tabIndex = 0; linha.setAttribute('role', 'button');
      const esq = novoEl('div', 'mrow-esq');
      const nome = novoEl('div', 'mrow-nome'); nome.append(novoEl('b', null, x.apelido), novoEl('span', 'mrow-num', 'nº ' + x.numero));
      esq.append(nome, novoEl('div', 'mrow-sub', x.indicados + ' convidados · ' + x.pagantes + ' pagaram · ' + x.comissao_pct + '%'));
      const dir = novoEl('div', 'mrow-dir');
      dir.append(novoEl('div', 'mrow-valor', brl(x.pago ? x.valor_pago : x.comissao)), novoEl('div', 'mrow-acesso' + (x.pago ? ' isento' : ''), x.pago ? 'Pago' : 'A repassar'));
      linha.append(esq, dir, novoEl('span', 'mrow-seta', '›'));
      const abre = () => fichaInfluenciador(x);
      linha.addEventListener('click', abre);
      linha.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abre(); } });
      box.appendChild(linha);
    });
  }
  async function fichaInfluenciador(x) {
    const fechar = fichaAbrir(x.apelido, 'nº ' + x.numero + ' · ' + mesTxt());
    const corpo = $('fCorpo'); corpo.innerHTML = '';
    const dados = novoEl('dl', 'f-dados');
    [['Convidados aprovados', String(x.indicados)], ['Pagaram no mês', x.pagantes + ' pessoa(s), ' + x.vendas + ' pagamento(s)'], ['Total pago', brl(x.bruto)],
     ['Líquido (sem taxa do Google)', brl(x.liquido)], ['Comissão ' + x.comissao_pct + '%', brl(x.comissao)], ['Chave Pix', x.chave_pix || 'não informada']]
      .forEach(([k, v]) => dados.append(novoEl('dt', null, k), novoEl('dd', null, v)));
    corpo.appendChild(dados);
    const sec = (t) => { const e = novoEl('div', 'f-sec'); e.appendChild(novoEl('h3', null, t)); corpo.appendChild(e); return e; };
    const sA = sec('Repasse');
    const btn = (p, t, d, acao) => { const b = novoEl('button', 'f-item'); b.type = 'button'; b.append(novoEl('span', 'f-t', t), novoEl('span', 'f-d', d)); b.addEventListener('click', acao); p.appendChild(b); return b; };
    if (x.chave_pix) btn(sA, 'Copiar chave Pix', x.chave_pix, async () => { try { await navigator.clipboard.writeText(x.chave_pix); toast('Pix copiado ✓'); } catch (e) { toast('Selecione e copie: ' + x.chave_pix); } });
    const resumo = 'Olá, ' + x.apelido + '! Em ' + mesTxt() + ' ' + x.pagantes + ' pessoa(s) que você convidou assinaram a Comunidade. Sua comissão de ' + x.comissao_pct + '% foi ' + brl(x.comissao) + '.';
    btn(sA, 'Copiar resumo para enviar', 'Texto pronto para mandar ao influenciador', async () => { try { await navigator.clipboard.writeText(resumo); toast('Resumo copiado ✓'); } catch (e) { toast('Não consegui copiar.'); } });
    if (!x.pago) btn(sA, 'Marcar como pago ' + brl(x.comissao), 'Guarda no histórico de ' + mesTxt(), async () => {
      const { error } = await sb.rpc('admin_pagar_comissao', { p_infl: x.influenciador, p_mes: mesISO(), p_valor: x.comissao, p_pago: true });
      toast(error ? 'Erro: ' + error.message : 'Marcado como pago ✓'); if (!error) { fechar(); carregarInfluenciadores(); }
    });
    else btn(sA, 'Desfazer "pago"', 'Pago em ' + new Date(x.pago_em).toLocaleDateString('pt-BR') + ': ' + brl(x.valor_pago), async () => {
      const { error } = await sb.rpc('admin_pagar_comissao', { p_infl: x.influenciador, p_mes: mesISO(), p_valor: 0, p_pago: false });
      toast(error ? 'Erro: ' + error.message : 'Voltou para "a repassar"'); if (!error) { fechar(); carregarInfluenciadores(); }
    });
    const sP = sec('Pagamentos do mês');
    const { data: det, error: ed } = await sb.rpc('admin_comissao_detalhe', { p_infl: x.influenciador, p_mes: mesISO() });
    if (ed) { sP.appendChild(novoEl('p', 'f-nota', 'Erro: ' + ed.message)); return; }
    if (!det.length) { sP.appendChild(novoEl('p', 'f-nota', 'Nenhum pagamento dos convidados neste mês.')); return; }
    det.forEach(d => {
      const l = novoEl('div', 'f-pag' + (d.estornada ? ' estornada' : ''));
      const t = novoEl('div'); t.append(novoEl('b', null, d.apelido + ' · nº ' + d.numero), novoEl('div', 'suave', d.dias + ' dias · ' + brl(d.valor) + ' · ' + new Date(d.criado_em).toLocaleDateString('pt-BR') + (d.estornada ? ' · estornado' : '')));
      const b = novoEl('button', 'f-sec-btn', d.estornada ? 'Desfazer' : 'Estornou?'); b.type = 'button';
      b.addEventListener('click', async () => {
        if (!d.estornada && !confirm_(b)) return;
        const { error } = await sb.rpc('admin_estornar_compra', { p_token: d.token, p_sim: !d.estornada });
        toast(error ? 'Erro: ' + error.message : d.estornada ? 'Pagamento voltou a contar ✓' : 'Pagamento marcado como estornado: não gera comissão ✓');
        if (!error) { fechar(); carregarInfluenciadores(); }
      });
      l.append(t, b); sP.appendChild(l);
    });
    function confirm_(b) { if (b.dataset.c) return true; b.dataset.c = '1'; b.textContent = 'Confirmar'; setTimeout(() => { delete b.dataset.c; b.textContent = 'Estornou?'; }, 4000); return false; }
  }

  // ---------- E-mails (todas as contas) ----------
  let filtroE = 'todos', timerE;
  document.querySelectorAll('#eFiltro .chip').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('#eFiltro .chip').forEach(x => x.classList.toggle('sel', x === c));
    filtroE = c.dataset.f; carregarEmails();
  }));
  $('eBusca').addEventListener('input', () => { clearTimeout(timerE); timerE = setTimeout(carregarEmails, 400); });
  // Apaga quem passou de 48 h sem concluir (também roda sozinho de hora em hora no banco)
  async function limparVelhos(silencioso) {
    const { data, error } = await sb.rpc('admin_limpar_cadastros');
    if (error) { if (!silencioso) toast('Erro: ' + error.message); return; }
    if (data > 0) { toast(data + ' cadastro(s) não concluído(s) apagado(s) ✓'); carregarEmails(); }
    else if (!silencioso) toast('Nenhum cadastro passou de 48 h ✓');
  }
  $('eLimpar').addEventListener('click', () => limparVelhos(false));
  const quandoE = (d) => d ? new Date(d).toLocaleDateString('pt-BR') + ' ' + new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
  async function carregarEmails() {
    const { data, error } = await sb.rpc('admin_contas', { p_busca: $('eBusca').value.trim() || null, p_filtro: filtroE });
    $('eLista').innerHTML = '';
    if (error) { $('eLista').appendChild(novoEl('p', 'suave', 'Erro: ' + error.message)); $('eTotal').textContent = ''; return; }
    const total = data && data.length ? Number(data[0].total) : 0;
    $('eTotal').textContent = total + ' conta' + (total === 1 ? '' : 's') + (total > 300 ? ' (mostrando as 300 mais novas)' : '');
    if (!data || !data.length) { $('eLista').appendChild(novoEl('p', 'suave', 'Nenhuma conta encontrada.')); return; }
    data.forEach(c => {
      const linha = novoEl('div', 'pessoa');
      const info = novoEl('div'); info.style.minWidth = '0';
      const em = novoEl('b', null, c.email || '(sem e-mail)'); em.style.wordBreak = 'break-all';
      info.appendChild(em);
      if (c.apelido) { const a = novoEl('a', null, c.apelido + (c.numero ? ' · nº ' + c.numero : '')); a.href = 'perfil.html?id=' + encodeURIComponent(c.id); a.style.display = 'block'; info.appendChild(a); }
      const icone = c.e_admin ? '🛡️ ' : c.incompleto ? '⏳ ' : c.status === 'aprovado' ? '✅ ' : c.status === 'pendente' ? '🕓 ' : '⚠️ ';
      info.appendChild(novoEl('div', 'suave', icone + c.situacao + ' · criado em ' + quandoE(c.criado_em) + (c.ultimo_acesso ? ' · último acesso ' + quandoE(c.ultimo_acesso) : ' · nunca entrou')));
      if (c.incompleto && c.apaga_em) {
        const falta = new Date(c.apaga_em) - new Date();
        info.appendChild(novoEl('div', 'suave', falta > 0 ? '🧹 Será apagado sozinho em ' + quandoE(c.apaga_em) : '🧹 Já passou de 48 h — será apagado na próxima limpeza'));
      }
      const bt = novoEl('div', 'botoes');
      if (!c.e_admin) {
        const b = novoEl('button', 'nao', '🗑️ Excluir conta'); b.type = 'button';
        b.addEventListener('click', async () => {
          if (linha.dataset.confirma !== '1') {
            linha.dataset.confirma = '1'; setTimeout(() => delete linha.dataset.confirma, 5000);
            toast(c.incompleto ? 'Toque de novo para apagar este cadastro e liberar o e-mail.' : AVISO_BANIR); return;
          }
          b.disabled = true;
          const erro = await excluirConta(c.id);
          toast(erro ? 'Erro: ' + erro : (c.email || 'Conta') + ' foi apagada ✓');
          if (erro) b.disabled = false; else carregarEmails();
        });
        bt.appendChild(b);
      }
      linha.append(info, bt); $('eLista').appendChild(linha);
    });
  }

  // ---------- Denúncias ----------
  let filtroD = 'abertas';
  const MOTIVO = { perfil_falso: 'Perfil falso', menor_de_idade: '🚨 Menor de idade', foto_sem_consentimento: '🚨 Foto sem consentimento',
    assedio: 'Assédio', cobranca_ou_prostituicao: 'Cobrança / prostituição', golpe: 'Golpe', conteudo_ilegal: '🚨 Conteúdo ilegal', rosto_a_mostra: '📷 Foto com rosto à mostra', outro: 'Outro' };
  const ROT_D = { aberta: 'Nova', em_analise: 'Em análise', resolvida: 'Procedente', descartada: 'Descartada' };
  async function pendentesDenuncias() {
    const { data } = await sb.rpc('admin_denuncias_abertas');
    $('denPend').textContent = data ? data : '';
  }
  pendentesDenuncias(); setInterval(() => { if (!document.hidden) pendentesDenuncias(); }, 60000);
  document.querySelectorAll('#denFiltro .chip').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('#denFiltro .chip').forEach(x => x.classList.toggle('sel', x === c));
    filtroD = c.dataset.f; carregarDenuncias();
  }));
  async function carregarDenuncias() {
    pendentesDenuncias();
    const { data, error } = await sb.rpc('admin_denuncias', { p_status: filtroD });
    const box = $('denLista'); box.innerHTML = '';
    if (error) { box.textContent = 'Erro: ' + error.message; return; }
    if (!data.length) { box.appendChild(novoEl('div', 'cartao suave', filtroD === 'abertas' ? 'Nenhuma denúncia para analisar. ✓' : 'Nada por aqui.')); return; }
    data.forEach(d => {
      const card = novoEl('div', 'cartao sup-card' + (d.status === 'aberta' ? ' novo' : ''));
      const topo = novoEl('div', 'sup-topo');
      const alvo = novoEl('a', null, '⚠️ ' + d.alvo_apelido + ' · nº ' + d.alvo_numero + (d.alvo_uf ? ' · ' + d.alvo_uf : '')); alvo.href = 'perfil.html?id=' + d.alvo;
      topo.append(alvo, novoEl('span', 'selo sup-' + (d.status === 'aberta' ? 'aberto' : d.status === 'resolvida' ? 'respondido' : d.status === 'descartada' ? 'fechado' : 'aberto'), ROT_D[d.status] || d.status));
      const mot = novoEl('div', 'sup-assunto', (MOTIVO[d.motivo] || d.motivo) + ' · ' + quando(d.criado_em));
      const det = novoEl('div', null, d.detalhes || (d.post ? '' : '(sem detalhes)')); det.style.cssText = 'white-space:pre-wrap;margin:4px 0';
      // Publicação denunciada: mostra as fotos para conferir
      const pub = novoEl('div');
      if (d.post) {
        pub.style.cssText = 'margin:6px 0;padding:8px;border:1px solid var(--linha);border-radius:10px';
        if (d.post_texto) pub.appendChild(novoEl('div', 'suave', '“' + d.post_texto.slice(0, 200) + '”'));
        const g = novoEl('div'); g.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px'; pub.appendChild(g);
        window.BASE.links(d.post_fotos || []).then(L => (d.post_fotos || []).forEach(c => {
          if (!L[c]) return;
          const a = novoEl('a'); a.href = L[c]; a.target = '_blank'; a.rel = 'noopener';
          const im = novoEl('img'); im.src = L[c]; im.alt = 'Foto denunciada'; im.style.cssText = 'width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:8px';
          a.appendChild(im); g.appendChild(a);
        }));
      } else if (d.motivo === 'rosto_a_mostra') pub.appendChild(novoEl('div', 'suave', 'A publicação já foi apagada.'));
      const info = novoEl('div', 'suave', 'Denunciado por ' + (d.denunciante_apelido ? d.denunciante_apelido + ' (nº ' + d.denunciante_numero + ')' : 'conta apagada') +
        ' · este perfil tem ' + d.total_contra + ' denúncia(s) · situação do perfil: ' + d.alvo_status +
        (d.tratada_por_apelido ? ' · tratada por ' + d.tratada_por_apelido + ' em ' + quando(d.tratada_em) : '') +
        (d.nota_admin ? ' · nota: ' + d.nota_admin : ''));
      info.style.fontSize = '.82rem';
      const bt = novoEl('div', 'botoes'); bt.style.cssText = 'margin-top:8px;flex-wrap:wrap';
      const tratar = (st, rot, cls) => { const b = novoEl('button', cls || '', rot); b.type = 'button';
        b.addEventListener('click', async () => {
          const { error: e } = await sb.rpc('admin_tratar_denuncia', { p_id: d.id, p_status: st });
          toast(e ? 'Erro: ' + e.message : 'Denúncia marcada como ' + ROT_D[st].toLowerCase() + ' ✓'); if (!e) carregarDenuncias();
        }); bt.appendChild(b); };
      const perfilSt = (st, rot, cls) => { const b = novoEl('button', cls || '', rot); b.type = 'button';
        b.addEventListener('click', async () => {
          if (st === 'banido' && !card.dataset.ok) { card.dataset.ok = '1'; toast('Toque em Banir de novo para confirmar.'); setTimeout(() => delete card.dataset.ok, 5000); return; }
          const { error: e } = await sb.from('perfis').update({ status: st }).eq('id', d.alvo);
          if (e) { toast('Erro: ' + e.message); return; }
          await sb.rpc('admin_tratar_denuncia', { p_id: d.id, p_status: 'resolvida', p_nota: st === 'aprovado' ? 'perfil reativado' : 'perfil ' + st });
          toast('Perfil ' + (st === 'aprovado' ? 'reativado' : st) + ' ✓'); carregarDenuncias();
        }); bt.appendChild(b); };
      if (d.post) {
        const ap = novoEl('button', 'nao', 'Apagar publicação'); ap.type = 'button';
        ap.addEventListener('click', async () => {
          if (!ap.dataset.ok) { ap.dataset.ok = '1'; toast('Toque de novo em "Apagar publicação" para confirmar.'); setTimeout(() => delete ap.dataset.ok, 5000); return; }
          const fotos = d.post_fotos || [];
          const { error: e } = await sb.from('posts').delete().eq('id', d.post);
          if (e) { toast('Erro: ' + e.message); return; }
          if (fotos.length) { await sb.from('fotos').delete().in('caminho', fotos); await sb.storage.from('fotos').remove(fotos); }
          await sb.rpc('admin_tratar_denuncia', { p_id: d.id, p_status: 'resolvida', p_nota: 'publicação apagada' });
          toast('Publicação apagada ✓'); carregarDenuncias();
        });
        bt.appendChild(ap);
      }
      if (d.status === 'aberta') tratar('em_analise', 'Estou analisando');
      if (d.status !== 'resolvida') tratar('resolvida', 'Procede', 'sim');
      if (d.status !== 'descartada') tratar('descartada', 'Descartar');
      if (d.alvo_status === 'aprovado') perfilSt('suspenso', 'Suspender perfil');
      if (d.alvo_status === 'suspenso') perfilSt('aprovado', 'Reativar perfil', 'sim');
      { const b = novoEl('button', 'nao', '🚫 Banir e apagar tudo'); b.type = 'button';
        b.addEventListener('click', async () => {
          if (!card.dataset.ok) { card.dataset.ok = '1'; toast(AVISO_BANIR); setTimeout(() => delete card.dataset.ok, 5000); return; }
          b.disabled = true;
          const erro = await excluirConta(d.alvo);
          if (erro) { toast('Erro: ' + erro); b.disabled = false; return; }
          toast('Perfil banido e tudo apagado ✓'); carregarDenuncias();
        }); bt.appendChild(b); }
      card.append(topo, mot, det, pub, info, bt); box.appendChild(card);
    });
  }

  // ---------- Suporte (Falar com a Administração) ----------
  let filtroS = 'pendentes';
  const quando = (d) => { const x = new Date(d); return x.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  async function pendentesSuporte() {
    const { data } = await sb.rpc('admin_suporte_pendentes');
    $('supPend').textContent = data ? data : '';
  }
  pendentesSuporte(); setInterval(() => { if (!document.hidden) pendentesSuporte(); }, 60000);
  document.querySelectorAll('#supFiltro .chip').forEach(c => c.addEventListener('click', () => {
    document.querySelectorAll('#supFiltro .chip').forEach(x => x.classList.toggle('sel', x === c));
    filtroS = c.dataset.f; carregarSuporte();
  }));
  const ROT_ST = { aberto: 'Aguardando resposta', respondido: 'Respondido', fechado: 'Encerrado' };
  async function carregarSuporte() {
    pendentesSuporte();
    const { data, error } = await sb.rpc('admin_chamados', { p_status: filtroS });
    const box = $('supLista'); box.innerHTML = '';
    if (error) { box.textContent = 'Erro: ' + error.message; return; }
    if (!data.length) { box.appendChild(novoEl('div', 'cartao suave', filtroS === 'pendentes' ? 'Nenhum recado esperando resposta. ✓' : 'Nada por aqui.')); return; }
    data.forEach(c => {
      const card = novoEl('div', 'cartao sup-card' + (c.lido_admin ? '' : ' novo'));
      const topo = novoEl('div', 'sup-topo');
      const quem = novoEl('a', null, c.apelido + ' · nº ' + c.numero + (c.uf ? ' · ' + c.uf : '')); quem.href = 'perfil.html?id=' + c.membro;
      topo.append(quem, novoEl('span', 'selo sup-' + c.status, ROT_ST[c.status] || c.status));
      const ass = novoEl('div', 'sup-assunto', c.assunto + ' · ' + quando(c.atualizado_em) + ' · ' + c.total + ' msg');
      const ult = novoEl('div', 'suave', c.ultima);
      const conv = novoEl('div', 'sup-conversa oculto');
      const bt = novoEl('div', 'botoes'); bt.style.marginTop = '8px';
      const abrir = novoEl('button', 'sim', 'Abrir e responder'); abrir.type = 'button';
      abrir.addEventListener('click', () => abrirConversa(c, conv, abrir, ult));
      bt.appendChild(abrir);
      card.append(topo, ass, ult, conv, bt); box.appendChild(card);
    });
  }
  async function abrirConversa(c, conv, botao, ult) {
    if (!conv.classList.contains('oculto')) { conv.classList.add('oculto'); ult.classList.remove('oculto'); botao.textContent = 'Abrir e responder'; return; }
    const { data, error } = await sb.rpc('mensagens_chamado', { p_chamado: c.id });
    if (error) { toast('Erro: ' + error.message); return; }
    conv.innerHTML = ''; ult.classList.add('oculto'); botao.textContent = 'Fechar conversa';
    window.SUPORTE_conversa(conv, data, quando);
    const txt = novoEl('textarea'); txt.rows = 3; txt.maxLength = 3000; txt.placeholder = 'Escreva a resposta da Administração…';
    const env = novoEl('button', 'btn', 'Enviar resposta'); env.type = 'button';
    const linha = novoEl('div', 'botoes'); linha.style.marginTop = '8px';
    env.addEventListener('click', async () => {
      if (!txt.value.trim()) { toast('Escreva a resposta.'); return; }
      env.disabled = true;
      const { error: e } = await sb.rpc('responder_chamado', { p_chamado: c.id, p_texto: txt.value });
      env.disabled = false;
      if (e) { toast('Erro: ' + e.message); return; }
      toast('Resposta enviada ✓'); carregarSuporte();
    });
    const fe = novoEl('button', '', c.status === 'fechado' ? 'Reabrir' : 'Encerrar atendimento'); fe.type = 'button';
    fe.addEventListener('click', async () => {
      const { error: e } = await sb.rpc('admin_fechar_chamado', { p_chamado: c.id, p_fechar: c.status !== 'fechado' });
      toast(e ? 'Erro: ' + e.message : (c.status === 'fechado' ? 'Reaberto ✓' : 'Atendimento encerrado ✓')); if (!e) carregarSuporte();
    });
    linha.append(fe);
    conv.append(txt, env, linha); conv.classList.remove('oculto');
    pendentesSuporte();
  }

  // ---------- Planos ----------
  // ---------- Lugares (casas) ----------
  let timerL;
  (window.BASE.UFS || []).forEach(u => $('lUf').appendChild(new Option(u, u)));
  async function carregarLugares() {
    const busca = $('lBusca').value.trim().replace(/[%_\\,()]/g, '');
    const [{ data, error }, { data: parc }] = await Promise.all([
      sb.rpc('admin_lugares', { p_busca: busca || null, p_uf: $('lUf').value || null }), sb.rpc('admin_parceiras')]);
    const PARC = new Set((parc || []).map(x => x.id));
    const box = $('lLista'); box.innerHTML = '';
    if (error) { box.textContent = 'Erro: ' + error.message; return; }
    if (!data.length) { box.appendChild(novoEl('p', 'suave', 'Nenhum lugar encontrado.')); return; }
    data.forEach(l => {
      const parceira = PARC.has(l.id);
      const linha = novoEl('div', 'mrow ' + (parceira ? 'st-parceira' : 'st-neutro')); linha.tabIndex = 0; linha.setAttribute('role', 'button');
      linha.setAttribute('aria-label', 'Abrir ficha de ' + l.nome);
      const esq = novoEl('div', 'mrow-esq');
      const nome = novoEl('div', 'mrow-nome'); nome.append(novoEl('b', null, l.nome), novoEl('span', 'mrow-num', 'nº ' + l.id));
      esq.append(nome, novoEl('div', 'mrow-sub', [[l.cidade, l.uf].filter(Boolean).join('/'), l.eventos + ' evento(s)',
        l.avaliacoes ? 'nota ' + l.media + ' (' + l.avaliacoes + ')' : 'sem avaliações'].filter(Boolean).join(' · ')));
      const dir = novoEl('div', 'mrow-dir');
      if (parceira) dir.appendChild(novoEl('div', 'mrow-acesso isento', 'Parceira'));
      if (l.responsavel_apelido) dir.appendChild(novoEl('div', 'mrow-acesso', 'Resp.: ' + l.responsavel_apelido));
      linha.append(esq, dir, novoEl('span', 'mrow-seta', '›'));
      const abre = () => abrirFicha();
      linha.addEventListener('click', abre);
      linha.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abre(); } });
      box.appendChild(linha);

      function abrirFicha() {
        const fechar = fichaAbrir(l.nome, 'nº ' + l.id + ' · ' + [l.cidade, l.uf].filter(Boolean).join('/') + (parceira ? ' · parceira' : ''));
        const corpo = $('fCorpo'); corpo.innerHTML = '';
        const dados = novoEl('dl', 'f-dados');
        [['Eventos', String(l.eventos)], ['Avaliações', l.avaliacoes ? l.avaliacoes + ', nota ' + l.media : 'nenhuma'], ['Responsável', l.responsavel_apelido ? l.responsavel_apelido + ' (nº ' + l.responsavel_numero + ')' : 'ninguém definido']]
          .forEach(([k, v]) => dados.append(novoEl('dt', null, k), novoEl('dd', null, v)));
        corpo.appendChild(dados);
        let aviso = '';
        const confirmar = (t) => { if (aviso === t) return true; aviso = t; toast(t); setTimeout(() => { aviso = ''; }, 5000); return false; };
        const secao = (t) => { const sec = novoEl('div', 'f-sec'); sec.appendChild(novoEl('h3', null, t)); corpo.appendChild(sec); return sec; };
        const link = (sec, t, d, href) => { const x = novoEl('a', 'f-item'); x.href = href; x.append(novoEl('span', 'f-t', t), novoEl('span', 'f-d', d)); sec.appendChild(x); };
        const item = (sec, t, d, acao) => {
          const b = novoEl('button', 'f-item'); b.type = 'button'; b.append(novoEl('span', 'f-t', t), novoEl('span', 'f-d', d));
          b.addEventListener('click', async () => { b.disabled = true; const r = await acao(); if (r === false) { b.disabled = false; return; } fechar(); carregarLugares(); });
          sec.appendChild(b);
        };
        const sCasa = secao('Casa');
        link(sCasa, 'Abrir / editar', 'Nome, endereço, foto, site e funcionamento', 'lugar.html?id=' + l.id);
        item(sCasa, parceira ? 'Tirar das parceiras' : 'Tornar parceira', parceira ? 'O brinde do check-in deixa de valer' : 'Libera o brinde do check-in (o painel da casa fica no app)', async () => {
          if (parceira && !confirmar('Toque de novo para tirar "' + l.nome + '" das parceiras (o brinde para de valer).')) return false;
          const { error: e } = await sb.rpc('admin_parceira', { p_lugar: l.id, p_sim: !parceira });
          toast(e ? 'Erro: ' + e.message : !parceira ? l.nome + ' agora é parceira ✓ Configure o brinde no painel da casa.' : l.nome + ' não é mais parceira.');
          return !e;
        });

        // responsável da casa (membro ou casal, pelo nº do membro)
        const sR = secao('Responsável da casa');
        sR.appendChild(novoEl('p', 'f-nota', (l.responsavel_apelido ? 'Hoje: ' + l.responsavel_apelido + ' (nº ' + l.responsavel_numero + '). ' : 'Hoje: ninguém. ') + 'Digite o nº do MEMBRO (casal ou pessoa) que cuida desta casa.'));
        const linhaR = novoEl('div', 'f-juntar');
        const nResp = novoEl('input'); nResp.type = 'text'; nResp.inputMode = 'numeric'; nResp.placeholder = 'nº do membro'; nResp.setAttribute('aria-label', 'Número do membro responsável');
        const bR = novoEl('button', 'f-sec-btn', 'Definir'); bR.type = 'button';
        bR.addEventListener('click', async () => {
          const n = parseInt(nResp.value.replace(/\D/g, ''), 10);
          if (!n) { toast('Digite o nº do membro responsável.'); return; }
          bR.disabled = true;
          const { data: nome, error: e } = await sb.rpc('admin_responsavel_lugar', { p_lugar: l.id, p_numero: n });
          bR.disabled = false;
          toast(e ? 'Erro: ' + e.message : (nome || 'Membro') + ' agora é o responsável ✓'); if (!e) { fechar(); carregarLugares(); }
        });
        linhaR.append(nResp, bR); sR.appendChild(linhaR);
        if (l.responsavel_apelido) item(sR, 'Tirar responsável', 'A casa fica sem responsável', async () => {
          const { error: e } = await sb.rpc('admin_responsavel_lugar', { p_lugar: l.id, p_numero: null });
          toast(e ? 'Erro: ' + e.message : 'Responsável removido ✓'); return !e;
        });

        // lugar repetido: juntar com o certo
        const sJ = secao('Lugar repetido? Juntar com outro lugar');
        sJ.appendChild(novoEl('p', 'f-nota', 'Digite o nº do LUGAR certo (não é o nº de membro). Eventos e avaliações de "' + l.nome + '" passam para ele e este lugar é apagado.'));
        const linhaJ = novoEl('div', 'f-juntar');
        const dest = novoEl('input'); dest.type = 'text'; dest.inputMode = 'numeric'; dest.placeholder = 'nº do lugar certo'; dest.setAttribute('aria-label', 'Número do lugar certo');
        const bj = novoEl('button', 'f-sec-btn', 'Juntar'); bj.type = 'button';
        bj.addEventListener('click', async () => {
          const d = parseInt(dest.value.replace(/\D/g, ''), 10);
          if (!d) { toast('Digite o nº do lugar certo (aparece ao lado do nome).'); return; }
          if (!confirmar('Toque em Juntar de novo: "' + l.nome + '" será apagado e tudo passa para o lugar nº ' + d + '.')) return;
          const { error: e } = await sb.rpc('admin_juntar_lugares', { p_origem: l.id, p_destino: d });
          toast(e ? 'Erro: ' + e.message : 'Lugares juntados ✓'); if (!e) { fechar(); carregarLugares(); }
        });
        linhaJ.append(dest, bj); sJ.appendChild(linhaJ);

        // excluir lugar
        const perigo = novoEl('div', 'f-sec f-perigo');
        perigo.append(novoEl('h3', null, 'Excluir lugar'),
          novoEl('p', null, 'Apaga "' + l.nome + '" do mapa e do check-in. Só dá para excluir um lugar sem eventos. Se ele tiver eventos, use "Juntar" acima.'));
        const bEx = novoEl('button', 'f-excluir', 'Excluir lugar'); bEx.type = 'button';
        const conf = novoEl('div', 'f-conf oculto');
        conf.appendChild(novoEl('p', null, 'Excluir "' + l.nome + '" (nº ' + l.id + ') de vez? Não dá para desfazer.'));
        const bNao = novoEl('button', 'f-cancelar', 'Cancelar'); bNao.type = 'button';
        const bSim = novoEl('button', 'f-excluir', 'Sim, excluir'); bSim.type = 'button';
        bEx.addEventListener('click', () => { conf.classList.remove('oculto'); bEx.classList.add('oculto'); bNao.focus(); });
        bNao.addEventListener('click', () => { conf.classList.add('oculto'); bEx.classList.remove('oculto'); bEx.focus(); });
        bSim.addEventListener('click', async () => {
          bSim.disabled = true; bNao.disabled = true;
          const { error: e } = await sb.rpc('admin_excluir_lugar', { p_id: l.id });
          if (e) {
            const m = /foreign key|violates/i.test(e.message) ? 'Esse lugar tem check-ins, avaliações ou outros registros ligados. Use "Juntar" com o lugar certo.' : e.message;
            toast('Não excluiu: ' + m); bSim.disabled = false; bNao.disabled = false; return;
          }
          toast('Lugar excluído ✓'); fechar(); carregarLugares();
        });
        const par = novoEl('div', 'f-par'); par.append(bNao, bSim); conf.appendChild(par);
        perigo.append(bEx, conf); corpo.appendChild(perigo);
      }
    });
  }
  $('lBusca').addEventListener('input', () => { clearTimeout(timerL); timerL = setTimeout(carregarLugares, 400); });
  $('lUf').addEventListener('change', carregarLugares);

  async function carregarPlanos() {
    const { data } = await sb.from('planos').select('*').order('ordem');
    $('pLista').innerHTML = '';
    (data || []).forEach(p => {
      const l = novoEl('div', 'plano-linha');
      const topo = novoEl('div', 'plano-topo');
      const tit = novoEl('b', null, p.nome); const ref = novoEl('span', 'suave', 'R$ ' + Number(p.valor).toFixed(2).replace('.', ',') + ' · ' + p.dias + ' dias' + (p.ativo ? '' : ' · desativado'));
      topo.append(tit, ref);
      const campo = (rot, el) => { const w = novoEl('label', 'plano-campo'); w.append(novoEl('span', null, rot), el); return w; };
      const nome = novoEl('input'); nome.type = 'text'; nome.value = p.nome; nome.maxLength = 40;
      const dias = novoEl('input'); dias.type = 'number'; dias.inputMode = 'numeric'; dias.min = '1'; dias.value = p.dias;
      const valor = novoEl('input'); valor.type = 'number'; valor.inputMode = 'decimal'; valor.step = '0.01'; valor.min = '0'; valor.value = p.valor;
      const at = novoEl('label', 'plano-ativo'); const cb = novoEl('input'); cb.type = 'checkbox'; cb.checked = p.ativo; at.append(cb, novoEl('span', null, 'Plano ativo (aparece para os membros)'));
      const salvar = novoEl('button', 'f-sec-btn', 'Salvar plano'); salvar.type = 'button';
      salvar.addEventListener('click', async () => {
        const d = parseInt(dias.value, 10), v = Number(valor.value);
        if (!nome.value.trim() || !(d > 0) || !(v >= 0)) { msg('pMsg', 'erro', 'Confira o nome, os dias e o valor.'); return; }
        salvar.disabled = true;
        const { error } = await sb.from('planos').update({ nome: nome.value.trim(), dias: d, valor: v, ativo: cb.checked }).eq('id', p.id);
        salvar.disabled = false;
        msg('pMsg', error ? 'erro' : 'ok', error ? 'Erro: ' + error.message : 'Plano salvo ✓');
        if (!error) carregarPlanos();
      });
      const grade = novoEl('div', 'plano-grade'); grade.append(campo('Nome', nome), campo('Dias de acesso', dias), campo('Valor de referência (R$)', valor));
      l.append(topo, grade, at, salvar); $('pLista').appendChild(l);
    });
  }



  // ---------- Eventos (moderação) ----------
  async function carregarEventos() {
    const { data } = await sb.from('eventos').select('id, titulo, tipo, inicio, ativo, destaque, lista, cidade, uf, capa').order('inicio', { ascending: false }).limit(150);
    $('evLista').innerHTML = '';
    (data || []).forEach(e => {
      const l = novoEl('div', 'pessoa');
      const t = novoEl('div');
      const a = novoEl('a', null, (e.destaque ? '⭐ ' : '') + e.titulo); a.href = 'eventos.html?id=' + e.id;
      t.append(a, novoEl('div', 'suave', e.tipo + ' · ' + new Date(e.inicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) +
        ' · ' + (e.cidade || '') + (e.uf ? '/' + e.uf : '') + ' · lista ' + e.lista + (e.ativo ? '' : ' · OCULTO')));
      const bt = novoEl('div', 'botoes');
      const botao = (txt, cls, fn) => { const b = novoEl('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); bt.appendChild(b); };
      if (e.tipo === 'evento') botao(e.destaque ? 'Tirar destaque' : '⭐ Destaque da semana', e.destaque ? '' : 'sim', async () => {
        if (!e.destaque) await sb.from('eventos').update({ destaque: false }).eq('destaque', true);
        const { error } = await sb.from('eventos').update({ destaque: !e.destaque }).eq('id', e.id);
        toast(error ? 'Erro: ' + error.message : 'Feito ✓'); carregarEventos();
      });
      botao('Editar', '', () => { location.href = 'eventos.html?editar=' + e.id; });
      botao(e.ativo ? 'Ocultar' : 'Mostrar', '', async () => { await sb.from('eventos').update({ ativo: !e.ativo }).eq('id', e.id); carregarEventos(); });
      botao('Apagar', 'nao', async () => {
        if (!l.dataset.ok) { l.dataset.ok = '1'; toast('Toque em Apagar de novo para confirmar.'); setTimeout(() => delete l.dataset.ok, 4000); return; }
        await sb.from('eventos').delete().eq('id', e.id);
        if (e.capa) await sb.storage.from('eventos').remove([e.capa]);
        carregarEventos();
      });
      l.append(t, bt); $('evLista').appendChild(l);
    });
  }

  // ---------- Destaques ----------
  async function carregarDestaques() {
    const { data } = await sb.from('destaques').select('*').order('ordem');
    $('dLista').innerHTML = '';
    (data || []).forEach(d => {
      const l = novoEl('div', 'pessoa');
      const t = novoEl('div'); t.append(novoEl('b', null, d.titulo), novoEl('div', 'suave', (d.subtitulo || '') + (d.link ? ' → ' + d.link : '')));
      const bt = novoEl('div', 'botoes');
      const tog = novoEl('button', d.ativo ? '' : 'sim', d.ativo ? 'Esconder' : 'Mostrar'); tog.type = 'button';
      tog.addEventListener('click', async () => { await sb.from('destaques').update({ ativo: !d.ativo }).eq('id', d.id); carregarDestaques(); });
      const del = novoEl('button', 'nao', 'Apagar'); del.type = 'button';
      del.addEventListener('click', async () => { await sb.from('destaques').delete().eq('id', d.id); carregarDestaques(); });
      bt.append(tog, del); l.append(t, bt); $('dLista').appendChild(l);
    });
  }
  $('dAdd').addEventListener('click', async () => {
    const titulo = $('dTitulo').value.trim(); if (!titulo) { msg('dMsg', 'erro', 'Escreva o título.'); return; }
    const link = $('dLink').value.trim() || null;
    if (link && !/^(https:\/\/|[a-z0-9-]+\.html)/.test(link)) { msg('dMsg', 'erro', 'O link precisa começar com https://'); return; }
    const { error } = await sb.from('destaques').insert({ titulo, subtitulo: $('dSub').value.trim() || null, link, ordem: Date.now() % 100000 });
    if (error) { msg('dMsg', 'erro', 'Erro: ' + error.message); return; }
    $('dTitulo').value = $('dSub').value = $('dLink').value = ''; msg('dMsg', 'ok', 'Faixa adicionada ✓'); carregarDestaques();
  });

  function resultado(card, tipo, texto) {
    const r = card.querySelector('.resultado');
    r.className = 'msg resultado ' + tipo; r.textContent = texto;
  }

  async function apagarFotos(fotos) {
    if (fotos && fotos.length) await sb.storage.from('verificacoes').remove(fotos);
  }

  async function carregar() {
    $('lista').innerHTML = '';
    $('vazio').classList.add('oculto');
    const { data, error } = await sb.from('verificacoes')
      .select('id, codigo, fotos, criado_em, perfil, perfis(apelido, tipo, sexo_1, sexo_2, nascimento_1, nascimento_2, cidade, uf)')
      .eq('status', 'enviada')
      .order('criado_em', { ascending: true });
    if (error) { $('lista').textContent = 'Erro ao carregar: ' + error.message; return; }

    $('qtd').textContent = data.length;
    if (!data.length) { $('vazio').classList.remove('oculto'); return; }

    for (const v of data) {
      const p = v.perfis || {};
      const card = $('modelo').content.firstElementChild.cloneNode(true);
      card.dataset.perfil = v.perfil;
      card.querySelector('.apelido').textContent = p.apelido || '(sem perfil)';
      card.querySelector('.tipo').textContent = formacao(p);
      card.querySelector('.codigoTxt').textContent = v.codigo;
      card.querySelector('.nasc1').textContent = dataBR(p.nascimento_1) + ' (' + idade(p.nascimento_1) + ' anos)';
      if (p.tipo === 'casal') {
        card.querySelector('.nasc2').textContent = dataBR(p.nascimento_2) + ' (' + idade(p.nascimento_2) + ' anos)';
      } else {
        card.querySelectorAll('.r2').forEach(e => e.remove());
      }
      card.querySelector('.cidade').textContent = (p.cidade || '') + ' / ' + (p.uf || '');
      card.querySelector('.enviado').textContent = new Date(v.criado_em).toLocaleString('pt-BR');

      // Fotos com link temporário (pasta privada)
      const grade = card.querySelector('.fotos');
      if (v.fotos && v.fotos.length) {
        const { data: links } = await sb.storage.from('verificacoes').createSignedUrls(v.fotos, 600);
        (links || []).forEach(l => {
          if (!l.signedUrl) return;
          const a = document.createElement('a');
          a.href = l.signedUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
          const img = document.createElement('img');
          img.src = l.signedUrl; img.alt = l.path.split('-').pop();
          a.appendChild(img); grade.appendChild(a);
        });
      }

      const botoes = card.querySelectorAll('button');
      const travar = (sim) => botoes.forEach(b => { b.disabled = sim; });

      card.querySelector('.aprovar').addEventListener('click', async () => {
        travar(true);
        const { error } = await sb.rpc('analisar_verificacao', { p_id: v.id, p_aprovar: true, p_motivo: null });
        if (error) { travar(false); resultado(card, 'erro', error.message); return; }
        await apagarFotos(v.fotos);
        resultado(card, 'ok', 'Aprovado ✓ — fotos de verificação apagadas. Enviando e-mail…');
        avisarPorEmail(v.id, card, 'Aprovado ✓ — fotos apagadas');
        card.querySelector('.acoes').remove(); card.querySelector('.caixaRecusa').remove();
        $('qtd').textContent = Math.max(0, Number($('qtd').textContent) - 1);
      });

      card.querySelector('.recusar').addEventListener('click', () => {
        card.querySelector('.caixaRecusa').classList.toggle('oculto');
      });

      card.querySelector('.confirmar').addEventListener('click', async () => {
        const valor = card.querySelector('.motivo').value;
        if (!valor) { resultado(card, 'erro', 'Escolha o motivo.'); return; }
        const banir = valor.startsWith('BANIR:');
        const motivo = banir ? valor.slice(6) : valor;
        travar(true);
        const { error } = await sb.rpc('analisar_verificacao', { p_id: v.id, p_aprovar: false, p_motivo: motivo });
        if (error) { travar(false); resultado(card, 'erro', error.message); return; }
        if (banir) {
          // Banir = apagar a conta inteira (fotos da verificação inclusive)
          const e2 = await excluirConta(v.perfil);
          resultado(card, e2 ? 'erro' : 'ok', e2 ? 'Recusado, mas não consegui banir: ' + e2
            : 'Recusado e BANIDO. A conta foi apagada por completo; o e-mail fica livre para um convite novo.');
        } else {
          await apagarFotos(v.fotos);
          resultado(card, 'ok', 'Recusado. O membro vai ver o motivo e pode tentar de novo. Enviando e-mail…');
          avisarPorEmail(v.id, card, 'Recusado (o membro pode tentar de novo)');
        }
        card.querySelector('.acoes').remove(); card.querySelector('.caixaRecusa').remove();
        $('qtd').textContent = Math.max(0, Number($('qtd').textContent) - 1);
      });

      $('lista').appendChild(card);
    }
  }

  $('bAtualizar').addEventListener('click', carregar);
  carregar();
})();
