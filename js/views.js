/* MaintenX v0.2.0 — views.js
 * Páginas da Menya (painel + assistente) e da Central de alertas. */
window.MX = window.MX || {};

MX.Views = (function () {
  'use strict';
  var U = MX.U, UI = MX.UI;

  /* ---------- Menya Intelligence ---------- */
  var menyaState = { filter: 'todas' };

  function recCard(r, refresh) {
    var c = document.createElement('article');
    c.className = 'mx-rec sev-border-' + r.severity;
    var top = document.createElement('div');
    top.className = 'mx-rec-top';
    var tag = document.createElement('span');
    tag.className = 'mx-chip sev-' + r.severity;
    tag.textContent = ({ alta: 'Prioridade alta', media: 'Atenção', baixa: 'Informativa', info: 'Informativa' })[r.severity] || 'Análise';
    top.appendChild(tag);
    if (r.equipmentName) {
      var eq = document.createElement('span');
      eq.className = 'mx-rec-eq';
      eq.textContent = r.equipmentName;
      top.appendChild(eq);
    }
    c.appendChild(top);
    var h3 = document.createElement('h3');
    h3.textContent = r.title;
    c.appendChild(h3);
    var p = document.createElement('p');
    p.textContent = r.description;
    c.appendChild(p);
    var evTitle = document.createElement('b');
    evTitle.textContent = 'Evidências (' + r.period + ')';
    c.appendChild(evTitle);
    var ul = document.createElement('ul');
    (r.evidence || []).forEach(function (e) {
      var li = document.createElement('li');
      li.textContent = e;
      ul.appendChild(li);
    });
    c.appendChild(ul);
    function block(label, text) {
      var b = document.createElement('p');
      var s = document.createElement('b');
      s.textContent = label + ': ';
      b.appendChild(s);
      b.appendChild(document.createTextNode(text));
      c.appendChild(b);
    }
    block('Regra acionada', r.rule);
    block('Recomendação', r.recommendation);
    block('Limitações', r.limitation);
    return c;
  }

  function menyaPanel(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var id = document.createElement('div');
    id.className = 'mx-menya-id';
    var img = document.createElement('img');
    img.src = 'assets/menya-mark.svg';
    img.alt = '';
    img.width = 34; img.height = 34;
    var t = document.createElement('div');
    var h2 = document.createElement('h2');
    h2.textContent = 'Menya Intelligence';
    var p = document.createElement('p');
    p.textContent = 'Assistente operacional baseado em regras — análise descritiva do histórico, sem previsão de falhas.';
    t.appendChild(h2); t.appendChild(p);
    id.appendChild(img); id.appendChild(t);
    head.appendChild(id);
    container.appendChild(head);

    var sel = document.createElement('div');
    sel.className = 'mx-filters';
    var lab = document.createElement('label');
    lab.className = 'mx-filter';
    var sp = document.createElement('span'); sp.textContent = 'Filtrar por severidade';
    var s = document.createElement('select');
    [['todas', 'Todas'], ['alta', 'Prioridade alta'], ['media', 'Atenção'], ['baixa', 'Informativas']].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (menyaState.filter === o[0]) op.selected = true;
      s.appendChild(op);
    });
    s.addEventListener('change', function () { menyaState.filter = s.value; refresh('menya'); });
    lab.appendChild(sp); lab.appendChild(s);
    sel.appendChild(lab);
    container.appendChild(sel);

    var recs = MX.Menya.generate(db);
    if (menyaState.filter !== 'todas') {
      recs = recs.filter(function (r) { return r.severity === menyaState.filter; });
    }
    if (!recs.length) {
      container.appendChild(UI.emptyState('Nenhuma recomendação no momento',
        'As regras da Menya analisam falhas, custos, atrasos, estoque e planos. Cadastre dados ou carregue a demonstração para ver as análises em ação.',
        MX.Seed.hasDemo(db) ? null : { label: 'Ir para Configurações', onClick: function () { MX.Router.go('config'); } }));
    } else {
      var grid = document.createElement('div');
      grid.className = 'mx-rec-grid';
      recs.forEach(function (r) { grid.appendChild(recCard(r, refresh)); });
      container.appendChild(grid);
    }

    /* disclaimer */
    var note = document.createElement('p');
    note.className = 'mx-footnote';
    note.textContent = 'A Menya executa regras configuráveis e estatística descritiva localmente no navegador. Ela não é um modelo de linguagem, não diagnostica equipamentos e não substitui validação técnica de engenharia. Os limites das regras podem ser ajustados em Configurações.';
    container.appendChild(note);
  }

  /* ---------- Assistente Menya ---------- */
  function chatPanel(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var id = document.createElement('div');
    id.className = 'mx-menya-id';
    var img = document.createElement('img');
    img.src = 'assets/menya-mark.svg';
    img.alt = '';
    img.width = 34; img.height = 34;
    var t = document.createElement('div');
    var h2 = document.createElement('h2');
    h2.textContent = 'Assistente Menya';
    var p = document.createElement('p');
    p.textContent = 'Consultas calculadas sobre seus dados locais. Não é IA generativa.';
    t.appendChild(h2); t.appendChild(p);
    id.appendChild(img); id.appendChild(t);
    head.appendChild(id);
    container.appendChild(head);

    var log = document.createElement('div');
    log.className = 'mx-chat';
    log.setAttribute('aria-live', 'polite');
    log.setAttribute('role', 'log');
    container.appendChild(log);

    function bubble(text, who, suggestions) {
      var b = document.createElement('div');
      b.className = 'mx-bubble ' + who;
      text.split('\n').forEach(function (line, i) {
        var l = document.createElement('p');
        l.textContent = line;
        b.appendChild(l);
      });
      if (suggestions && suggestions.length) {
        var wrap = document.createElement('div');
        wrap.className = 'mx-suggestions';
        suggestions.forEach(function (s) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mx-btn mx-btn-ghost mx-suggestion';
          btn.textContent = s;
          btn.addEventListener('click', function () {
            send(s);
          });
          wrap.appendChild(btn);
        });
        b.appendChild(wrap);
      }
      log.appendChild(b);
      log.scrollTop = log.scrollHeight;
    }

    function send(text) {
      if (!text.trim()) return;
      bubble(text, 'user');
      var dbx = MX.Store.get();
      var res = MX.Menya.ask(dbx, text);
      setTimeout(function () { bubble(res.text, 'menya', res.suggestions); }, 150);
    }

    /* abertura */
    bubble('Olá. Sou a Menya, assistente operacional do MaintenX. Consulto ordens, equipamentos, custos, estoque e indicadores registrados aqui no seu navegador. Experimente uma das perguntas abaixo.', 'menya', MX.Menya.suggestions().slice(0, 4));

    var bar = document.createElement('div');
    bar.className = 'mx-chat-bar';
    var input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Pergunte sobre ordens, falhas, custos, estoque…';
    input.setAttribute('aria-label', 'Pergunta para a Menya');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mx-btn mx-btn-primary';
    btn.textContent = 'Perguntar';
    function submit() { send(input.value); input.value = ''; input.focus(); }
    btn.addEventListener('click', submit);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    bar.appendChild(input);
    bar.appendChild(btn);
    container.appendChild(bar);
  }

  /* ---------- Central de alertas ---------- */
  var alertState = { cat: 'todas', showRead: false };

  function alertsPanel(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Central de alertas';
    head.appendChild(h2);
    var actions = document.createElement('div');
    actions.className = 'mx-module-actions';
    var all = document.createElement('button');
    all.className = 'mx-btn mx-btn-ghost';
    all.textContent = 'Marcar todos como lidos';
    all.addEventListener('click', function () {
      var computed = MX.Alerts.compute(db);
      var r = MX.Alerts.markAllRead(computed);
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      UI.toast('Alertas marcados como lidos.');
      refresh('alertas');
    });
    actions.appendChild(all);
    head.appendChild(actions);
    container.appendChild(head);

    var computed = MX.Alerts.compute(db);
    var split = MX.Alerts.split(db, computed);

    var bar = document.createElement('div');
    bar.className = 'mx-filters';
    var lab = document.createElement('label');
    lab.className = 'mx-filter';
    var sp = document.createElement('span'); sp.textContent = 'Categoria';
    var s = document.createElement('select');
    [['todas', 'Todas']].concat(Object.keys(MX.Alerts.CATEGORIES).map(function (k) {
      return [k, MX.Alerts.CATEGORIES[k].label];
    })).forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (alertState.cat === o[0]) op.selected = true;
      s.appendChild(op);
    });
    s.addEventListener('change', function () { alertState.cat = s.value; refresh('alertas'); });
    lab.appendChild(sp); lab.appendChild(s);
    bar.appendChild(lab);
    var lab2 = document.createElement('label');
    lab2.className = 'mx-filter mx-check-inline';
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = alertState.showRead;
    cb.addEventListener('change', function () { alertState.showRead = cb.checked; refresh('alertas'); });
    var sp2 = document.createElement('span'); sp2.textContent = 'Incluir alertas lidos';
    lab2.appendChild(cb); lab2.appendChild(sp2);
    bar.appendChild(lab2);
    container.appendChild(bar);

    var count = document.createElement('p');
    count.className = 'mx-muted';
    count.textContent = split.active.length + ' alerta(s) ativo(s) · ' + split.history.length + ' no histórico.';
    container.appendChild(count);

    var list = alertState.showRead ? computed : split.active;
    if (alertState.cat !== 'todas') {
      list = list.filter(function (a) { return a.cat === alertState.cat; });
    }
    if (!list.length) {
      container.appendChild(UI.emptyState('Nenhum alerta nesta visão',
        'Alertas são gerados automaticamente a partir de ordens atrasadas, estoque baixo, planos vencidos, equipamentos indisponíveis e recomendações da Menya.', null));
      return;
    }

    var wrap = document.createElement('div');
    wrap.className = 'mx-alert-list';
    list.forEach(function (a) {
      var item = document.createElement('div');
      item.className = 'mx-alert-item sev-border-' + a.severity + (split.active.indexOf(a) === -1 ? ' read' : '');
      var icon = document.createElement('span');
      icon.className = 'mx-alert-icon ' + U.sevCls(a.severity);
      icon.textContent = (MX.Alerts.CATEGORIES[a.cat] || {}).icon || '!';
      icon.setAttribute('aria-hidden', 'true');
      var body = document.createElement('div');
      body.className = 'mx-alert-body';
      var cat = document.createElement('small');
      cat.textContent = (MX.Alerts.CATEGORIES[a.cat] || {}).label || a.cat;
      var t = document.createElement('b');
      t.textContent = a.title;
      var p = document.createElement('p');
      p.textContent = a.text;
      body.appendChild(cat); body.appendChild(t); body.appendChild(p);
      var acts = document.createElement('div');
      acts.className = 'mx-row-actions';
      var go = UI.link('Abrir registro', function () {
        if (MX.Router.routes().indexOf(a.link) !== -1) MX.Router.go(a.link);
      });
      acts.appendChild(go);
      if (split.active.indexOf(a) !== -1) {
        var read = UI.link('Marcar como lido', function () {
          var r = MX.Alerts.markRead(a.id);
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          refresh('alertas');
        });
        acts.appendChild(read);
      } else {
        var unread = UI.link('Marcar como não lido', function () {
          var r = MX.Alerts.markUnread(a.id);
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          refresh('alertas');
        });
        acts.appendChild(unread);
      }
      item.appendChild(icon); item.appendChild(body); item.appendChild(acts);
      wrap.appendChild(item);
    });
    container.appendChild(wrap);
  }

  return { menyaPanel: menyaPanel, chatPanel: chatPanel, alertsPanel: alertsPanel };
})();
