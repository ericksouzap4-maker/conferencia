// Identificacao do conferente: nome sempre em MAIUSCULA e matricula no formato XXX.XXX-X
// (pontos e traco entram sozinhos enquanto digita).
// Nas paginas de conferencia, o campo antigo #op vira um campo escondido com "NOME 000.000-0",
// entao o restante do codigo de cada pagina continua funcionando igual.
(function() {
  function so7Digitos(v) { return String(v || '').replace(/\D/g, '').slice(0, 7); }

  function formatarMatricula(v) {
    var d = so7Digitos(v);
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + '.' + d.slice(3);
    return d.slice(0, 3) + '.' + d.slice(3, 6) + '-' + d.slice(6);
  }

  function maiusculo(input) {
    input.style.textTransform = 'uppercase';
    input.setAttribute('autocapitalize', 'characters');
    input.addEventListener('input', function() {
      var p = input.selectionStart;
      input.value = input.value.toUpperCase();
      try { input.setSelectionRange(p, p); } catch (e) {}
    });
  }

  function mascaraMatricula(input) {
    input.setAttribute('inputmode', 'numeric');
    input.setAttribute('maxlength', '9');
    input.placeholder = '000.000-0';
    input.addEventListener('input', function() { input.value = formatarMatricula(input.value); });
    if (input.value) input.value = formatarMatricula(input.value);
  }

  window.formatarMatricula = formatarMatricula;

  // ---- Relatorio: campos separados ja existem ----
  var nr = document.getElementById('nome-resp');
  var mt = document.getElementById('matricula');
  if (nr) maiusculo(nr);
  if (mt) mascaraMatricula(mt);

  // ---- Paginas de conferencia: campo unico #op ----
  var op = document.getElementById('op');
  if (!op) return;

  var box = document.createElement('div');
  box.style.cssText = 'flex:1;display:flex;gap:8px;min-width:0;flex-wrap:wrap';
  var nome = document.createElement('input');
  nome.type = 'text'; nome.id = 'op-nome'; nome.placeholder = 'POSTO/GRAD E NOME';
  nome.style.cssText = 'flex:2 1 150px;min-width:0';
  var mat = document.createElement('input');
  mat.type = 'text'; mat.id = 'op-mat';
  mat.style.cssText = 'flex:1 1 110px;min-width:0;font-family:monospace;letter-spacing:1px';
  box.appendChild(nome); box.appendChild(mat);
  op.parentNode.insertBefore(box, op);
  op.type = 'hidden';
  maiusculo(nome);
  mascaraMatricula(mat);

  // so preenche #op quando nome e matricula completa (7 digitos) estiverem ok;
  // vazio faz a pagina mostrar o aviso de "Digite seu nome ou matricula".
  function atualizar() {
    var n = nome.value.trim().replace(/\s+/g, ' ').toUpperCase();
    var ok = n && so7Digitos(mat.value).length === 7;
    op.value = ok ? n + ' ' + formatarMatricula(mat.value) : '';
    mat.style.borderColor = (mat.value && so7Digitos(mat.value).length < 7) ? '#ef4444' : '';
  }
  nome.addEventListener('input', atualizar);
  mat.addEventListener('input', atualizar);

  // recupera o conferente salvo (aceita formato antigo "ERICK SOUZA 1813161")
  function carregar(salvo) {
    var m = String(salvo || '').trim().match(/^(.*?)\s*(\d{3}\.?\d{3}-?\d)$/);
    if (m) { nome.value = m[1].toUpperCase(); mat.value = formatarMatricula(m[2]); }
    else if (salvo) { nome.value = String(salvo).toUpperCase(); }
    atualizar();
  }
  carregar(localStorage.getItem('operador_nome'));

  // a pagina pode reescrever #op depois de carregar (ex.: comodo.html); mantem sincronizado
  var orig = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(op, 'value', {
    get: function() { return orig.get.call(op); },
    set: function(v) {
      orig.set.call(op, v);
      if (v && document.activeElement !== nome && document.activeElement !== mat) {
        var m = String(v).match(/^(.*?)\s*(\d{3}\.?\d{3}-?\d)$/);
        if (m) { nome.value = m[1].toUpperCase(); mat.value = formatarMatricula(m[2]); }
      }
    }
  });

  // botao Trocar limpa os dois campos
  window.trocar = function() {
    localStorage.removeItem('operador_nome');
    nome.value = ''; mat.value = ''; orig.set.call(op, '');
    var av = document.getElementById('aviso-op');
    if (av) av.style.display = 'none';
    nome.focus();
  };

  // mensagem mais clara quando falta algo
  var alertaOrig = window.alert;
  window.alert = function(msg) {
    if (/nome ou matricula/i.test(String(msg))) {
      msg = !nome.value.trim() ? 'Digite seu posto/graduacao e nome.' : 'Digite a matricula completa (000.000-0).';
      (nome.value.trim() ? mat : nome).focus();
    }
    return alertaOrig.call(window, msg);
  };
})();
