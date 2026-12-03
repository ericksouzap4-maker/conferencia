// Comunicacao com o Apps Script, compartilhada por todas as paginas.
// - URL do Web App em um lugar so
// - tempo limite + novas tentativas (Safari as vezes "pendura" a requisicao)
// - copia local da planilha: a pagina abre na hora e atualiza em seguida
// - envio que falhou e conferido na planilha antes de dizer que deu erro
var API = (function() {
  var WEB_APP = 'https://script.google.com/macros/s/AKfycbz7LQwsrslCW-DegkBmHC7QSWW43-DwSPHq7FfHvPVJEzYiFD5KLGuDTeHTToDh4jrYow/exec';
  var CHAVE_CACHE = 'cache_todos_itens_v1';

  function esperar(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }

  function comTempoLimite(url, opcoes, ms) {
    opcoes = opcoes || {};
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) opcoes.signal = ctl.signal;
    var t;
    var limite = new Promise(function(_, rej) {
      t = setTimeout(function() { if (ctl) ctl.abort(); rej(new Error('tempo esgotado')); }, ms);
    });
    return Promise.race([fetch(url, opcoes), limite]).then(function(r) {
      clearTimeout(t);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }, function(e) { clearTimeout(t); throw e; });
  }

  // GET com ate 3 tentativas (20s cada)
  function get(query, tentativas) {
    tentativas = tentativas || 3;
    var url = WEB_APP + '?' + query;
    function tentar(n) {
      return comTempoLimite(url, { cache: 'no-store' }, 20000).catch(function(e) {
        if (n <= 1) throw e;
        return esperar(n === tentativas ? 800 : 2500).then(function() { return tentar(n - 1); });
      });
    }
    return tentar(tentativas);
  }

  function lerCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CHAVE_CACHE) || 'null');
      return c && Array.isArray(c.dados) ? c : null;
    } catch (e) { return null; }
  }
  function salvarCache(dados) {
    try { localStorage.setItem(CHAVE_CACHE, JSON.stringify({ quando: Date.now(), dados: dados })); } catch (e) {}
  }

  // Busca a planilha atualizada (sempre da rede) e guarda a copia local
  function todosItens() {
    return get('acao=todos_itens').then(function(d) {
      if (!Array.isArray(d)) throw new Error('resposta invalida');
      salvarCache(d);
      return d;
    });
  }

  // Abre com a copia local (se houver) e depois entrega a versao da rede.
  // aoReceber(dados, ehCopiaLocal) pode ser chamado 2 vezes.
  function todosItensRapido(aoReceber) {
    var c = lerCache();
    if (c) {
      aoReceber(c.dados, true);
      aviso('Atualizando dados da planilha...', 'info');
    }
    return todosItens().then(function(d) {
      aoReceber(d, false);
      aviso('');
      return d;
    }, function(e) {
      if (c) aviso('Sem conexao com a planilha. Mostrando dados salvos de ' + hora(c.quando) + '.', 'erro', true);
      throw e;
    });
  }

  function hora(ms) {
    var d = new Date(ms);
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // Marca na copia local o que acabou de ser conferido (evita mostrar dado velho)
  function atualizarCache(itens, operador, dataHora) {
    var c = lerCache();
    if (!c) return;
    var mapa = {};
    itens.forEach(function(i) { mapa[i.patrimonio] = i; });
    c.dados.forEach(function(d) {
      var i = mapa[d.patrimonio];
      if (!i) return;
      d.status = 'CONFERIDO'; d.confPor = operador; d.confData = dataHora || d.confData;
      d.situacao = i.situacao || 'EM USO'; d.obs = i.obs || '';
    });
    salvarCache(c.dados);
  }

  // Confere na planilha se os itens enviados ficaram gravados
  function foiGravado(itens, operador) {
    return todosItens().then(function(d) {
      var mapa = {};
      d.forEach(function(x) { mapa[x.patrimonio] = x; });
      return itens.every(function(i) {
        var x = mapa[i.patrimonio];
        return x && x.status === 'CONFERIDO' && String(x.confPor).trim() === String(operador).trim() &&
          (x.situacao || 'EM USO') === (i.situacao || 'EM USO');
      });
    });
  }

  // POST de conferencia (sem repetir sozinho, para nao duplicar historico).
  // Se a resposta se perder, verifica na planilha antes de acusar erro.
  function enviar(corpo) {
    var itens = corpo.itens || [{ patrimonio: corpo.patrimonio, obs: corpo.obs, situacao: corpo.situacao }];
    return comTempoLimite(WEB_APP, { method: 'POST', body: JSON.stringify(corpo) }, 60000)
      .then(function(d) {
        if (d && d.sucesso) atualizarCache(itens, corpo.operador, d.dataHora);
        return d;
      })
      .catch(function(e) {
        aviso('Resposta nao chegou. Verificando se a conferencia foi gravada...', 'info');
        return esperar(1500).then(function() { return foiGravado(itens, corpo.operador); }).then(function(ok) {
          aviso('');
          if (!ok) throw e;
          atualizarCache(itens, corpo.operador, '');
          return { sucesso: true, confirmados: itens.length, dataHora: 'agora (confirmado na planilha)', verificado: true };
        }, function() { aviso(''); throw e; });
      });
  }

  // Faixa de aviso no topo da tela
  var barra;
  function aviso(msg, tipo, fixo) {
    if (!barra) {
      barra = document.createElement('div');
      barra.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:999;padding:8px 12px;font:12px Segoe UI,sans-serif;text-align:center;display:none';
      document.body.appendChild(barra);
    }
    if (!msg) { barra.style.display = 'none'; return; }
    barra.textContent = msg;
    barra.style.background = tipo === 'erro' ? '#7f1d1d' : '#1e3a5f';
    barra.style.color = tipo === 'erro' ? '#fecaca' : '#bfdbfe';
    barra.style.display = 'block';
    if (fixo) barra.onclick = function() { location.reload(); };
  }

  // Redesenha a lista sem perder o que o usuario ja marcou/digitou
  // (quando a versao da rede chega depois da copia local).
  document.addEventListener('input', marcarMexeu, true);
  document.addEventListener('change', marcarMexeu, true);
  function marcarMexeu(e) {
    var l = document.getElementById('lista');
    if (l && e.target && l.contains(e.target)) l.setAttribute('data-mexeu', '1');
  }
  function preservar(render) {
    var lista = document.getElementById('lista');
    if (!lista || !lista.getAttribute('data-mexeu')) { render(); return; }
    var est = {};
    lista.querySelectorAll('input,select,textarea').forEach(function(e) {
      if (e.id) est[e.id] = e.type === 'checkbox' ? e.checked : e.value;
    });
    render();
    Object.keys(est).forEach(function(id) {
      var e = document.getElementById(id);
      if (!e) return;
      if (e.type === 'checkbox') {
        if (est[id] && !e.checked) { e.checked = true; if (e.onchange) e.onchange(); }
      } else if (e.value !== est[id]) {
        e.value = est[id];
        if (e.onchange) e.onchange();
      }
    });
    if (typeof window.prog === 'function') window.prog();
  }

  // Erro de carregamento com botao para tentar de novo
  function erroCarregar(el) {
    el.innerHTML = '';
    el.appendChild(document.createTextNode('Nao foi possivel carregar os dados (internet lenta ou instavel).'));
    var b = document.createElement('button');
    b.textContent = 'TENTAR DE NOVO';
    b.style.cssText = 'display:block;margin:16px auto 0;padding:12px 24px;border:none;border-radius:10px;background:#1d6ef5;color:#fff;font-weight:700;font-size:15px';
    b.onclick = function() { location.reload(); };
    el.appendChild(b);
    el.style.display = 'block';
  }

  // Safari: ao voltar para uma pagina guardada em memoria, recarrega para nao mostrar dado velho
  window.addEventListener('pageshow', function(e) { if (e.persisted) location.reload(); });

  return { WEB_APP: WEB_APP, get: get, todosItens: todosItens, todosItensRapido: todosItensRapido, enviar: enviar, aviso: aviso, preservar: preservar, erroCarregar: erroCarregar };
})();
