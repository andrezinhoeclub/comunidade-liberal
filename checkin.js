// checkin.js — v2.1 — check-in no modelo do CRS: um campo de busca + "Mais próximos" e "Mais ativos agora"
(async function () {
  'use strict';
  const { sb, $, msg, moldura, exigirMembro } = window.BASE;
  // Última localização que o celular já sabe: começa já, enquanto o login ainda é conferido
  const rapida = () => new Promise(ok => {
    try { navigator.geolocation.getCurrentPosition(p => ok(p.coords), () => ok(null), { enableHighAccuracy: false, maximumAge: 10 * 60000, timeout: 2500 }); }
    catch (e) { ok(null); }
  });
  const rapidaP = rapida();
  rapidaP.then(p => { if (p && window.LUGARES) window.LUGARES.aquecer(p); });   // já busca os lugares do mapa em paralelo
  const { perfil: eu, assinatura } = await exigirMembro();
  moldura(eu, assinatura, '');
  $('carregando').classList.add('oculto');
  $('tela').classList.remove('oculto');

  const busca = window.LUGARES.montar($('listaPerto'), {});
  // Última posição guardada neste aparelho (vale 30 min): mostra a lista na hora, mas só libera o check-in depois do GPS confirmar
  const LS = 'cl_ultima_pos';
  const salva = () => { try { const j = JSON.parse(localStorage.getItem(LS) || 'null');
    if (j && Date.now() - j.t < 30 * 60000) return { latitude: j.la, longitude: j.lo, accuracy: j.ac }; } catch (e) {} return null; };
  const guarda = (p) => { try { localStorage.setItem(LS, JSON.stringify({ la: p.latitude, lo: p.longitude, ac: p.accuracy, t: Date.now() })); } catch (e) {} };
  const distM = (a, b) => { const R = 6371000, r = Math.PI / 180, dLa = (b.latitude - a.latitude) * r, dLo = (b.longitude - a.longitude) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

  async function localizar(primeira) {
    $('bProcurar').disabled = true;
    let mostrado = null, prov = false;
    if (primeira) {
      const s = salva();
      if (s) { mostrado = s; prov = true; busca.perto(s, true); }          // instantâneo; check-in ainda travado
      const q = await rapidaP;
      if (q) { guarda(q); mostrado = q; prov = false; busca.perto(q); }      // posição do celular: libera o check-in
    }
    if (!mostrado) busca.vazio();
    msg('mPerto', 'info', mostrado ? '📡 Confirmando a sua localização pelo GPS…' : '📡 Pegando a sua localização pelo GPS…');
    let fina;
    try { fina = await window.BASE.posicao(); }
    catch (e) { $('bProcurar').disabled = false; if (!mostrado) { msg('mPerto', 'erro', e.message); return; } fina = mostrado; }
    $('bProcurar').disabled = false;
    guarda(fina);
    if (fina.accuracy > 300) msg('mPerto', 'info', '⚠️ O GPS está impreciso (' + Math.round(fina.accuracy) + ' m). Se o lugar não aparecer, vá para perto da entrada e toque em 🔄.');
    else msg('mPerto');
    // só refaz a lista se a localização boa for diferente da mostrada (mais de 150 m) ou se a mostrada era só a guardada
    if (!mostrado || prov || mostrado === fina || distM(mostrado, fina) > 150) await busca.perto(fina); else busca.definirPosicao(fina);
  }
  $('bProcurar').addEventListener('click', () => localizar(false));

  const qsB = new URLSearchParams(location.search);
  if (qsB.get('busca')) busca.buscar(qsB.get('busca'));
  localizar(true);   // abriu o Check-in: já procura os lugares perto, sem precisar tocar
})();
