// Manutencao nas paginas de conferencia (item, comodo, categoria, armamentos):
// - ao escolher EM MANUTENCAO aparecem "Onde esta?" e "Protocolo/OS" (vao junto no envio);
// - card de item que esta fora em manutencao mostra o aviso "Em manutencao desde ... - SAT",
//   mesmo depois de resetar a conferencia.
// A lista de pendentes vem junto da planilha (campo "manut" de cada item).
(function() {
  if (!window.API) return;
  var CHAVE_CACHE = 'cache_todos_itens_v1';
  var ONDES = [['Batalhao', 'Batalhão'], ['SAT', 'SAT'], ['CMI', 'CMI'], ['Oficina externa', 'Oficina externa'], ['Outro', 'Outro']];
  var PADRAO = ['Batalhao', 'SAT', 'CMI', 'Oficina externa'];
  var TAG = /^\s*\[MANUT:\s*([^\]]*)\]\s*/;
  var MANUT = {};

  function lerCache() {
    try { var c = JSON.parse(localStorage.getItem(CHAVE_CACHE) || 'null'); return c && Array.isArray(c.dados) ? c : null; } catch (e) { return null; }
  }
  function atualizarMapa() {
    var c = lerCache();
    MANUT = {};
    if (c) c.dados.forEach(function(i) { if (i.manut) MANUT[i.patrimonio] = i.manut; });
  }
  function lerTag(txt) {
    var m = String(txt || '').match(TAG);
    if (!m) return null;
    var r = { onde: '', os: '' };
    m[1].split('|').forEach(function(p) { p = p.trim(); if (/^OS\s/i.test(p)) r.os = p.replace(/^OS\s+/i, ''); else if (p) r.onde = p; });
    return r;
  }
  function soData(s) { var m = String(s || '').match(/\d{2}\/\d{2}\/\d{4}/); return m ? m[0] : ''; }
  function nomeOnde(o) { return o === 'Batalhao' ? 'Batalhão' : o; }

  var estilo = document.createElement('style');
  estilo.textContent =
    '.manut-box{display:none;gap:8px;margin:0 0 8px;flex-wrap:wrap}' +
    '.manut-box select,.manut-box input{flex:1 1 120px;min-width:0;width:auto!important;margin:0!important;padding:8px 12px;background:#0a2230!important;border:1px solid #38bdf8!important;border-radius:8px;color:#e0f2fe!important;font-size:13px;outline:none}' +
    '.manut-box .mout{flex-basis:100%}' +
    '.manut-rot{flex-basis:100%;font-size:11px;letter-spacing:1px;color:#38bdf8;text-transform:uppercase}' +
    '.manut-aviso{margin-top:6px;font-size:12px;font-weight:600;color:#7dd3fc;background:#0a2230;border:1px solid #0c5460;border-radius:6px;padding:4px 8px;display:inline-block}' +
    '#info .manut-aviso{display:block;margin:0 0 12px;padding:10px 12px;font-size:13px}' +
    // item que esta fora em manutencao: card sempre azul
    '.item.manut-fora{background:#0a2230!important;border-color:#38bdf8!important}';
  document.head.appendChild(estilo);

  function patDe(sel) {
    if (sel.id === 'sit') return window.PAT || '';
    return sel.id.replace(/^st-/, '');
  }
  function textoDe(sel, pat) { return document.getElementById(sel.id === 'sit' ? 'obs' : 'tx-' + pat); }

  function montar(sel) {
    var pat = patDe(sel);
    if (!pat) return;
    sel.setAttribute('data-manut', '1');
    var box = document.createElement('div');
    box.className = 'manut-box';
    box.id = 'mb-' + pat;
    var rot = document.createElement('div'); rot.className = 'manut-rot'; rot.textContent = 'Onde está? / Protocolo-OS';
    var onde = document.createElement('select'); onde.id = 'mo-' + pat;
    ONDES.forEach(function(o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; onde.appendChild(op); });
    var os = document.createElement('input'); os.type = 'text'; os.id = 'mos-' + pat; os.placeholder = 'Protocolo/OS (opcional)';
    os.addEventListener('input', function() { os.value = os.value.toUpperCase(); });
    var outro = document.createElement('input'); outro.type = 'text'; outro.id = 'mout-' + pat; outro.className = 'mout'; outro.placeholder = 'Qual lugar?';
    outro.addEventListener('input', function() { outro.value = outro.value.toUpperCase(); });
    box.appendChild(rot); box.appendChild(onde); box.appendChild(os); box.appendChild(outro);
    sel.parentNode.insertBefore(box, sel.nextSibling);
    onde.onchange = function() { outro.style.display = onde.value === 'Outro' ? 'block' : 'none'; };

    var antigo = sel.onchange;
    sel.onchange = function() { if (antigo) antigo.apply(this, arguments); mostrar(sel); };
    preencher(sel);
  }

  // tira a etiqueta [MANUT: ...] da observacao e coloca nos campos; mostra o aviso no card
  function preencher(sel) {
    var pat = patDe(sel);
    var tx = textoDe(sel, pat);
    var info = MANUT[pat] || null;
    var tag = tx ? lerTag(tx.value) : null;
    if (tag && tx) tx.value = tx.value.replace(TAG, '');
    var dados = tag || info;
    var onde = document.getElementById('mo-' + pat), os = document.getElementById('mos-' + pat), outro = document.getElementById('mout-' + pat);
    if (dados && onde) {
      var o = dados.onde || '';
      onde.value = PADRAO.indexOf(o) >= 0 ? o : (o ? 'Outro' : 'Batalhao');
      outro.value = PADRAO.indexOf(o) >= 0 || o === 'Outro' || o === 'Nao informado' ? '' : o;
      os.value = dados.os || '';
    }
    if (onde) onde.onchange();
    aviso(sel, pat, info);
    mostrar(sel);
  }

  function aviso(sel, pat, info) {
    var id = 'ma-' + pat;
    var velho = document.getElementById(id);
    if (velho) velho.parentNode.removeChild(velho);
    var c = document.getElementById('i-' + pat);
    if (c) c.classList.remove('manut-fora');
    if (!info) return;
    var a = document.createElement('div');
    a.className = 'manut-aviso'; a.id = id;
    a.textContent = '🔧 Em manutenção desde ' + soData(info.desde) + ' · ' + nomeOnde(info.onde || 'local não informado') + (info.os ? ' · OS ' + info.os : '');
    if (sel.id === 'sit') {
      var lab = sel.previousElementSibling;
      sel.parentNode.insertBefore(a, lab && lab.tagName === 'LABEL' ? lab : sel);
    } else {
      var card = document.getElementById('i-' + pat);
      var alvo = card && card.querySelector('.iinfo');
      if (alvo) alvo.appendChild(a);
      if (card) card.classList.add('manut-fora');
    }
  }

  function mostrar(sel) {
    var box = document.getElementById('mb-' + patDe(sel));
    if (box) box.style.display = sel.value === 'EM MANUTENCAO' ? 'flex' : 'none';
  }

  function varrer() {
    var novos = document.querySelectorAll('select[id^="st-"]:not([data-manut]), select#sit:not([data-manut])');
    novos.forEach(montar);
    // recontagem do rodape (a observacao pode ter mudado ao tirar a etiqueta)
    if (novos.length && typeof window.prog === 'function') { try { window.prog(); } catch (e) {} }
  }

  atualizarMapa();
  varrer();
  if (window.MutationObserver) {
    new MutationObserver(function() { atualizarMapa(); varrer(); }).observe(document.body, { childList: true, subtree: true });
  }

  // listas: monta os campos logo apos redesenhar, antes de restaurar o que o usuario digitou
  var preservarOriginal = API.preservar;
  API.preservar = function(render) {
    return preservarOriginal(function() { render(); atualizarMapa(); varrer(); });
  };

  // pagina de item (index): dados chegam por "info"
  if (typeof window.preencher === 'function' && document.getElementById('sit')) {
    var preencherPagina = window.preencher;
    window.preencher = function(d) {
      preencherPagina.apply(this, arguments);
      if (d && 'manut' in d) { if (d.manut) MANUT[window.PAT] = d.manut; else delete MANUT[window.PAT]; }
      var s = document.getElementById('sit');
      if (s && s.getAttribute('data-manut')) preencher(s); else varrer();
    };
  }

  // envio: junta "onde" e "OS" de cada item EM MANUTENCAO
  function ondeDe(pat) {
    var o = document.getElementById('mo-' + pat);
    if (!o) return null;
    var v = o.value;
    if (v === 'Outro') v = (document.getElementById('mout-' + pat).value || '').trim() || 'Outro';
    return { onde: v, os: (document.getElementById('mos-' + pat).value || '').trim() };
  }
  // categoria.html: item ja conferido so e reenviado se o local/OS mudou
  window.manutMudou = function(pat) {
    var c = ondeDe(pat);
    if (!c) return false;
    var m = MANUT[pat];
    return !m || c.onde !== m.onde || c.os !== (m.os || '');
  };

  var enviarOriginal = API.enviar;
  API.enviar = function(corpo) {
    var itens = corpo.itens || [corpo];
    itens.forEach(function(i) {
      if (i.situacao !== 'EM MANUTENCAO' || i.onde) return;
      var c = ondeDe(i.patrimonio);
      if (c) { i.onde = c.onde; i.os = c.os; }
    });
    return enviarOriginal(corpo).then(function(d) {
      if (d && d.sucesso) guardarManut(itens, corpo.operador, d.dataHora);
      return d;
    });
  };

  // copia local: quem entrou/saiu da manutencao (a planilha confirma na proxima leitura)
  function guardarManut(itens, op, dataHora) {
    var c = lerCache();
    if (!c) return;
    var mapa = {};
    itens.forEach(function(i) { mapa[i.patrimonio] = i; });
    c.dados.forEach(function(x) {
      var i = mapa[x.patrimonio];
      if (!i) return;
      if (i.situacao === 'EM MANUTENCAO') {
        var a = x.manut || {};
        var tag = lerTag(i.obs) || {};
        x.manut = { onde: i.onde || tag.onde || a.onde || 'Nao informado', os: i.os || tag.os || a.os || '', obs: String(i.obs || '').replace(TAG, ''),
          desde: a.desde || (/^\d{2}\//.test(dataHora || '') ? dataHora : ''), por: a.por || op };
      } else {
        x.manut = null;
      }
    });
    try { localStorage.setItem(CHAVE_CACHE, JSON.stringify(c)); } catch (e) {}
    atualizarMapa();
  }
})();
