// lugares-mapa.js — v2.2 — Check-in no modelo do CRS: UM campo de busca + "Mais próximos" e "Mais ativos agora".
// Primeiro os lugares da Comunidade (na hora), depois os do mapa gratuito (OpenStreetMap), no mundo todo.
// window.LUGARES.montar(caixa, { aoFazer }) — check-in sempre público
(function () {
  'use strict';
  const { sb, flyer, toast } = window.BASE;
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };
  const dist = (m) => m == null ? '' : m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : m + ' m';
  const OPC = { referrerPolicy: 'strict-origin-when-cross-origin', headers: { 'Accept-Language': 'pt-BR' } };
  const TIPOS = { nightclub: 'Balada', bar: 'Bar', pub: 'Bar', stripclub: 'Casa noturna', swingerclub: 'Casa de swing', love_hotel: 'Motel',
                  motel: 'Motel', biergarten: 'Bar', events_venue: 'Espaço de eventos', restaurant: 'Restaurante', hotel: 'Hotel',
                  cafe: 'Café', club: 'Clube', theatre: 'Teatro', casino: 'Cassino', guest_house: 'Pousada', hostel: 'Hostel' };
  const ESTADOS = { 'Acre': 'AC', 'Alagoas': 'AL', 'Amapá': 'AP', 'Amazonas': 'AM', 'Bahia': 'BA', 'Ceará': 'CE', 'Distrito Federal': 'DF',
    'Espírito Santo': 'ES', 'Goiás': 'GO', 'Maranhão': 'MA', 'Mato Grosso': 'MT', 'Mato Grosso do Sul': 'MS', 'Minas Gerais': 'MG', 'Pará': 'PA',
    'Paraíba': 'PB', 'Paraná': 'PR', 'Pernambuco': 'PE', 'Piauí': 'PI', 'Rio de Janeiro': 'RJ', 'Rio Grande do Norte': 'RN',
    'Rio Grande do Sul': 'RS', 'Rondônia': 'RO', 'Roraima': 'RR', 'Santa Catarina': 'SC', 'São Paulo': 'SP', 'Sergipe': 'SE', 'Tocantins': 'TO' };
  function distM(lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180, a = Math.sin((lat2 - lat1) * r / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng2 - lng1) * r / 2) ** 2;
    return Math.round(2 * 6371000 * Math.asin(Math.sqrt(a)));
  }
  const UF = (iso) => { const u = (iso || '').replace('BR-', ''); return /^[A-Z]{2}$/.test(u) ? u : ''; };
  // espera no máximo "ms" milissegundos
  const comLimite = (ms, fn) => { const ctl = window.AbortController ? new AbortController() : null;
    const t = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, ms);
    return fn(ctl ? ctl.signal : undefined).finally(() => clearTimeout(t)); };

  // Casas noturnas, bares, swing e motéis perto de você (OpenStreetMap). Pergunta a 3 servidores ao mesmo tempo
  // e usa o primeiro que responder (o servidor principal vive lotado e era o motivo da demora).
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  // Guarda no aparelho a última lista do mapa: ao reabrir no mesmo lugar ela aparece na hora (vale 3 h e 150 m)
  const CACHE = 'cl_mapa_perto';
  function lerCache(pos) {
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && Date.now() - c.t < 3 * 3600e3 && distM(c.la, c.lo, pos.latitude, pos.longitude) < 150) return c.d; } catch (e) {}
    return null;
  }
  function gravarCache(pos, d) { try { localStorage.setItem(CACHE, JSON.stringify({ la: pos.latitude, lo: pos.longitude, t: Date.now(), d })); } catch (e) {} }
  async function mapaPerto(pos, raio) {
    const c = lerCache(pos); if (c) return c;
    const q = '[out:json][timeout:6];(' +
      'nwr(around:' + raio + ',' + pos.latitude + ',' + pos.longitude + ')["amenity"~"^(nightclub|bar|pub|stripclub|swingerclub|love_hotel|biergarten|events_venue|restaurant|cafe|casino|theatre)$"]["name"];' +
      'nwr(around:' + raio + ',' + pos.latitude + ',' + pos.longitude + ')["tourism"~"^(motel|hotel|guest_house|hostel)$"]["name"];' +
      ');out center 80;';
    const um = (url) => comLimite(6000, (signal) => fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, referrerPolicy: 'strict-origin-when-cross-origin', signal })
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }));
    const j = await Promise.any(OVERPASS.map(um));
    const itens = (j.elements || []).map(e => {
      const lat = e.lat != null ? e.lat : e.center && e.center.lat, lng = e.lon != null ? e.lon : e.center && e.center.lon, t = e.tags || {};
      return { mapa: true, nome: t.name, lat, lng, tipo: TIPOS[t.amenity] || TIPOS[t.tourism] || '',
               endereco: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', '), cidade: t['addr:city'] || '', uf: '' };
    }).filter(x => x.nome && x.lat != null);
    gravarCache(pos, itens);
    return itens;
  }
  // Busca pelo nome no mapa do MUNDO TODO (Photon / OpenStreetMap), começando por perto de você
  async function mapaNome(texto, pos) {
    let url = 'https://photon.komoot.io/api/?limit=10&q=' + encodeURIComponent(texto);
    if (pos) url += '&lat=' + pos.latitude + '&lon=' + pos.longitude + '&location_bias_scale=0.4';
    const j = await comLimite(7000, (signal) => fetch(url, { referrerPolicy: 'strict-origin-when-cross-origin', signal }).then(r => r.json()));
    return ((j && j.features) || []).map(f => {
      const p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
      const br = (p.countrycode || '').toUpperCase() === 'BR';
      return { mapa: true, nome: p.name, lat: Number(c[1]), lng: Number(c[0]), tipo: TIPOS[p.osm_value] || '',
               endereco: [p.street, p.housenumber].filter(Boolean).join(', ') + (p.district ? ' - ' + p.district : ''),
               cidade: (p.city || p.town || p.village || p.county || '') + (!br && p.country ? ' (' + p.country + ')' : ''),
               uf: br ? (ESTADOS[p.state] || '') : '' };
    }).filter(x => x.nome && !isNaN(x.lat));
  }
  // Cidade/UF de um ponto (para cadastrar um lugar do mapa ou o lugar onde estou)
  async function ondeFica(lat, lng) {
    try {
      const j = await comLimite(6000, (signal) => fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=' + lat + '&lon=' + lng, Object.assign({ signal }, OPC)).then(r => r.json()));
      const ad = j.address || {};
      const br = (ad.country_code || '').toLowerCase() === 'br';
      return { cidade: (ad.city || ad.town || ad.village || ad.municipality || '') + (!br && ad.country ? ' (' + ad.country + ')' : ''),
               uf: br ? UF(ad['ISO3166-2-lvl4']) : '',
               endereco: [ad.road, ad.house_number].filter(Boolean).join(', ') + (ad.suburb ? ' - ' + ad.suburb : '') };
    } catch (e) { return {}; }
  }

  function montar(caixa, opcoes) {
    const o = opcoes || {};
    caixa.innerHTML = '';
    // ---- o campo de busca (um só, como no CRS) ----
    const busca = el('div', 'lp-busca');
    const inp = el('input'); inp.type = 'search'; inp.placeholder = '🔎 Buscar lugar pelo nome…'; inp.maxLength = 60; inp.autocomplete = 'off';
    busca.appendChild(inp);
    // ---- abas das listas ----
    const abas = el('div', 'lp-abas');
    const aPerto = el('button', 'sel', '📍 Mais próximos'); aPerto.type = 'button';
    const aAtivos = el('button', null, '🔥 Mais ativos agora'); aAtivos.type = 'button';
    abas.append(aPerto, aAtivos);
    const aviso = el('div', 'msg');
    const lista = el('div');
    const rod = el('p', 'suave', 'Lugares do mapa: © OpenStreetMap'); rod.style.cssText = 'font-size:.72rem;text-align:center;margin:8px 0 0';
    caixa.append(busca, abas, aviso, lista, rod);
    let pos = null, modo = 'perto', vez = 0;
    const msgx = (tipo, t) => { aviso.className = 'msg ' + (tipo || ''); aviso.textContent = t || ''; };

    function linha(l) {
      const d = el('div', 'lp');
      const th = el('span', 'th'); const im = el('img'); im.alt = '';
      im.src = l.foto ? flyer(l.foto) : 'logo-ouro.png'; if (!l.foto) im.className = 'sem'; th.appendChild(im);
      const tx = el('div', 'tx');
      const a = el(l.mapa ? 'b' : 'a', null, l.nome); if (!l.mapa) a.href = 'lugar.html?id=' + l.id; else a.style.cssText = 'display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      const raio = l.raio_m || 150;
      const dentro = pos && !pos.provisoria && l.distancia_m != null && l.distancia_m <= raio + Math.min(pos.accuracy || 0, 100);
      const partes = [];
      if (l.mapa) partes.push('🗺️ ' + (l.tipo || 'No mapa'));
      partes.push(dentro ? '📍 Você está aqui' : l.distancia_m != null ? dist(l.distancia_m) + ' de distância' : (l.mapa ? '' : 'sem localização marcada'));
      if (l.media) partes.push('★ ' + String(l.media).replace('.', ','));
      tx.append(a, el('small', null, partes.filter(Boolean).join(' · ')));
      const end = [l.endereco, l.cidade && (l.cidade + (l.uf ? ' - ' + l.uf : ''))].filter(Boolean).join(', ');
      if (end) tx.appendChild(el('small', null, end));
      if (l.checkins_12h) { const s = el('small', 'lp-agora', '🔥 ' + l.checkins_12h + (l.checkins_12h == 1 ? ' pessoa' : ' pessoas') + ' aqui agora'); tx.appendChild(s); }
      if (l.evento_titulo) tx.appendChild(el('small', 'lp-evento', '🎉 Hoje: ' + l.evento_titulo + (l.confirmados ? ' · ' + l.confirmados + ' confirmado' + (l.confirmados == 1 ? '' : 's') : '')));
      if (l.estiveram) tx.appendChild(el('small', null, l.eu_estive ? (l.estiveram > 1 ? '👣 Você e mais ' + (l.estiveram - 1) + ' já estiveram aqui' : '👣 Você já esteve aqui') : '👣 ' + l.estiveram + (l.estiveram == 1 ? ' membro já esteve aqui' : ' membros já estiveram aqui')));
      const b = el('button', null, pos && pos.provisoria ? 'Aguarde…' : dentro ? 'Check-in' : 'Longe'); b.type = 'button'; b.disabled = !dentro;
      if (l.meu_ultimo && Date.now() - new Date(l.meu_ultimo).getTime() < 6 * 3600e3) { b.textContent = '✓ Feito'; b.classList.add('feito'); b.disabled = true; }
      b.addEventListener('click', async () => {
        b.disabled = true;
        let id = l.id;
        if (l.mapa) {     // lugar do mapa: entra na Comunidade já com a localização
          const w = (l.cidade && (l.uf || /\(/.test(l.cidade))) ? l : Object.assign({}, l, await ondeFica(l.lat, l.lng));
          const { data, error } = await sb.rpc('criar_lugar_aqui', { p_nome: l.nome, p_lat: l.lat, p_lng: l.lng,
            p_cidade: w.cidade || null, p_uf: w.uf || null, p_endereco: w.endereco || null });
          if (error) { b.disabled = false; toast(error.message); return; }
          id = data;
        }
        const ok = await fazerCheckin(id, b);
        if (ok && o.aoFazer) o.aoFazer(id);
      });
      d.append(th, tx, b);
      return d;
    }
    async function fazerCheckin(id, b) {
      if (!pos || pos.provisoria) { b.disabled = false; toast('Aguarde o GPS confirmar onde você está.'); return false; }
      const { data: r0, error: e } = await sb.rpc('fazer_checkin', { p_lugar: id, p_lat: pos.latitude, p_lng: pos.longitude,
        p_precisao: Math.round(pos.accuracy || 0), p_visivel: 'feed', p_evento: null });
      const r = r0 && r0[0];
      if (e || !r || !r.ok) { b.disabled = false; toast((r && r.mensagem) || (e && e.message) || 'Não foi possível.'); return false; }
      b.textContent = '✓ Feito'; b.classList.add('feito');
      try { navigator.vibrate && navigator.vibrate(80); } catch (x) {}
      toast(r.mensagem);
      if (window.BRINDE) window.BRINDE.depoisDoCheckin(id);   // casa parceira: abre o brinde
      return true;
    }
    // Última linha da busca: cadastrar o lugar onde estou (substitui o 2º campo antigo)
    function linhaCadastrar(nome) {
      const d = el('div', 'lp lp-novo');
      const th = el('span', 'th', '➕'); th.style.fontSize = '1.4rem';
      const tx = el('div', 'tx');
      tx.append(el('b', null, 'Cadastrar “' + nome + '”'), el('small', null, pos ? 'no lugar onde você está agora, e já faz o check-in' : 'ligue a localização para cadastrar'));
      const b = el('button', null, 'Cadastrar'); b.type = 'button'; b.disabled = !pos;
      b.addEventListener('click', async () => {
        if (!pos) return;
        if ((pos.accuracy || 9999) > 150) { toast('O GPS está impreciso (' + Math.round(pos.accuracy) + ' m). Vá para a porta do lugar e toque em 🔄 antes de cadastrar.'); return; }
        b.disabled = true; b.textContent = '…';
        const w = await ondeFica(pos.latitude, pos.longitude);
        const { data: id, error } = await sb.rpc('criar_lugar_aqui', { p_nome: nome, p_lat: pos.latitude, p_lng: pos.longitude,
          p_cidade: w.cidade || null, p_uf: w.uf || null, p_endereco: w.endereco || null });
        if (error) { b.disabled = false; b.textContent = 'Cadastrar'; toast(error.message); return; }
        const ok = await fazerCheckin(id, b);
        toast(ok ? 'Lugar cadastrado e check-in feito ✓' : 'Lugar cadastrado.');
        setTimeout(() => { location.href = 'lugar.html?id=' + id; }, 1400);
      });
      d.append(th, tx, b);
      return d;
    }
    // junta Comunidade + mapa, sem repetir (mesmo nome, ou a menos de 60 m)
    function juntar(nossos, mapa) {
      const fora = mapa.filter(m => !nossos.some(n => n.nome.toLowerCase() === m.nome.toLowerCase() ||
        (n.lat != null && distM(n.lat, n.lng, m.lat, m.lng) < 60)));
      if (pos) fora.forEach(m => { m.distancia_m = distM(pos.latitude, pos.longitude, m.lat, m.lng); });
      return nossos.concat(fora.sort((a, b) => (a.distancia_m || 0) - (b.distancia_m || 0)));
    }
    const ordenar = (a) => a.slice().sort((x, y) => (x.distancia_m == null) - (y.distancia_m == null) || (x.distancia_m || 0) - (y.distancia_m || 0));
    function pintar(itens, vazio, extra) {
      lista.innerHTML = '';
      if (!itens.length && vazio) lista.appendChild(el('p', 'suave', vazio));
      itens.forEach(l => lista.appendChild(linha(l)));
      if (extra) lista.appendChild(extra);
    }
    async function daComunidade(p, m) {
      let r = await sb.rpc('lugares_lista', { p_lat: p.latitude, p_lng: p.longitude, p_modo: m, p_km: m === 'ativos' ? 300 : 30, p_limite: 30 });
      if (r.error && m === 'perto') r = await sb.rpc('lugares_perto', { p_lat: p.latitude, p_lng: p.longitude, p_km: 3 });   // SQL 54 ainda não rodado
      return r.data || [];
    }

    // ---- Lista "Mais próximos" / "Mais ativos agora" ----
    async function carregarLista() {
      if (inp.value.trim().length >= 2) return;
      abas.classList.remove('oculto');
      if (!pos) { pintar([], 'Ligue a localização para ver os lugares perto de você, ou busque pelo nome.'); return; }
      const meu = pos, v = ++vez;
      if (modo === 'ativos') {
        msgx('info', '🔥 Procurando onde tem gente agora…');
        const nossos = await daComunidade(meu, 'ativos');
        if (v !== vez) return;
        msgx();
        pintar(nossos, 'Ninguém fez check-in perto de você nas últimas horas. Seja o primeiro! 😉');
        return;
      }
      // Mais próximos: Comunidade + mapa (500 m, comércios e casas), cada um aparece assim que chega
      let nossos = null, mapa = lerCache(meu);        // se já buscou aqui há pouco, a lista sai na hora
      const redesenhar = () => { if (v !== vez) return;
        pintar(ordenar(juntar(nossos || [], mapa || [])), nossos && mapa ? 'Nenhum lugar encontrado perto de você. Busque pelo nome acima ou cadastre o lugar onde você está.' : null); };
      msgx('info', mapa ? '🔄 Atualizando os lugares perto de você…' : '🔎 Procurando lugares perto de você…');
      if (mapa) redesenhar();
      const pN = daComunidade(meu, 'perto').then(r => { nossos = r; redesenhar(); }).catch(() => { nossos = []; redesenhar(); });
      const pM = mapaPerto(meu, 700).then(r => { mapa = r; redesenhar(); }).catch(() => { mapa = mapa || []; });
      await Promise.all([pN, pM]);
      if (v !== vez) return;
      msgx(); redesenhar();
    }
    aPerto.addEventListener('click', () => { modo = 'perto'; aPerto.classList.add('sel'); aAtivos.classList.remove('sel'); carregarLista(); });
    aAtivos.addEventListener('click', () => { modo = 'ativos'; aAtivos.classList.add('sel'); aPerto.classList.remove('sel'); carregarLista(); });

    // ---- Busca enquanto digita: Comunidade na hora + mapa do mundo todo ----
    let timer = null;
    async function porNome() {
      const t = inp.value.trim();
      if (t.length < 2) { carregarLista(); return; }
      abas.classList.add('oculto');
      const v = ++vez;
      msgx('info', '🔎 Procurando "' + t + '"…');
      const mapaP = mapaNome(t, pos).catch(() => []);
      const { data } = await sb.rpc('buscar_lugares', { p_busca: t, p_lat: pos ? pos.latitude : null, p_lng: pos ? pos.longitude : null });
      if (v !== vez) return;
      const nossos = (data || []).slice(0, 5);
      if (nossos.length) pintar(nossos, null, linhaCadastrar(t));
      const mapa = await mapaP;
      if (v !== vez) return;
      msgx();
      pintar(juntar(nossos, mapa), 'Nenhum lugar com esse nome. Se você está nele agora, cadastre:', linhaCadastrar(t));
    }
    inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(porNome, 350); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); porNome(); } });

    return {
      perto: (p, prov) => { if (p) pos = prov ? { latitude: p.latitude, longitude: p.longitude, accuracy: p.accuracy || 0, provisoria: true } : p; return inp.value.trim().length >= 2 ? porNome() : carregarLista(); },
      definirPosicao: (p) => { pos = p; },
      buscar: (t) => { inp.value = t; return porNome(); },
      vazio: () => carregarLista()
    };
  }

  window.LUGARES = { montar, mapaPerto, mapaNome, ondeFica, aquecer: (p) => mapaPerto(p, 700).catch(() => {}) };
})();
