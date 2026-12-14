/* MaintenX v0.3.0 — orders.js
 * Módulo de ordens de serviço: CRUD, tabela e kanban, filtros, histórico,
 * custos, tempo de execução e exportação CSV. */
window.MX = window.MX || {};

MX.Orders = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid, UI = MX.UI;

  var state = { view: 'tabela', search: '', status: 'todas', priority: 'todas', type: 'todas' };

  function list(db) {
    return db.orders.slice().sort(function (a, b) {
      return String(b.openedAt).localeCompare(String(a.openedAt));
    });
  }

  function filtered(db) {
    var q = U.norm(state.search);
    var today = U.todayISO();
    return list(db).filter(function (o) {
      if (state.status !== 'todas' && o.status !== state.status) return false;
      if (state.priority !== 'todas' && o.priority !== state.priority) return false;
      if (state.type !== 'todas' && o.type !== state.type) return false;
      if (q) {
        var eq = db.equipment.filter(function (e) { return e.id === o.equipmentId; })[0];
        var hay = U.norm([o.id, o.title, o.description, eq ? eq.code + ' ' + eq.name : ''].join(' '));
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function isLate(o, today) {
    if (['concluida', 'cancelada'].indexOf(o.status) !== -1) return false;
    if (o.dueDate) return U.diffDays(o.dueDate, today) > 0;
    return U.diffDays(o.openedAt, today) > 7;
  }

  /* ---------- Diálogo de criação/edição ---------- */
  function form(db, existing, onDone) {
    var m = UI.openModal({
      title: existing ? 'Editar ' + existing.id : 'Nova ordem de serviço',
      intro: existing ? 'Altere os dados e salve. O histórico registra a mudança.' : 'Registre a intervenção e associe a um equipamento.'
    });
    var eqOpts = [{ value: '', label: 'Selecione…' }].concat(db.equipment.map(function (e) {
      return { value: e.id, label: e.code + ' · ' + e.name };
    }));
    var tecOpts = [{ value: '', label: 'Sem atribuição' }].concat(db.technicians.map(function (t) {
      return { value: t.id, label: t.name + ' (' + t.specialty + ')' };
    }));
    /* edição respeita o mesmo fluxo do Kanban: status atual + transições permitidas */
    var statusKeys = existing ? [existing.status].concat(U.FLOW[existing.status] || []) : ['aberta', 'planejada'];
    var fEq = UI.field('Equipamento *', UI.select('equipmentId', eqOpts, existing && existing.equipmentId));
    var fTitle = UI.field('Título *', UI.inputText('title', existing && existing.title, { required: true, placeholder: 'Ex.: Vazamento de óleo na caixa de engrenagens' }));
    var fDesc = UI.field('Descrição', UI.inputArea('description', existing && existing.description));
    var fType = UI.field('Tipo *', UI.select('type', Object.keys(U.TYPE).map(function (k) { return { value: k, label: U.TYPE[k] }; }), existing ? existing.type : 'corretiva'));
    var fPri = UI.field('Prioridade *', UI.select('priority', Object.keys(U.PRIORITY).map(function (k) { return { value: k, label: U.PRIORITY[k] }; }), existing ? existing.priority : 'media'));
    var fSt = UI.field('Status *', UI.select('status', statusKeys.map(function (k) { return { value: k, label: U.STATUS[k].label }; }), existing ? existing.status : 'aberta'));
    var fTec = UI.field('Técnico responsável', UI.select('technicianId', tecOpts, existing && existing.technicianId));
    var fOpen = UI.field('Data de abertura *', UI.inputText('openedAt', existing ? existing.openedAt : U.todayISO(), { type: 'date', required: true }));
    var fDue = UI.field('Prazo', UI.inputText('dueDate', existing && existing.dueDate, { type: 'date' }));
    var fEst = UI.field('Custo estimado', UI.inputText('costEstimate', existing ? existing.costEstimate : '', { type: 'number', min: 0, step: '0.01' }));
    var fAct = UI.field('Custo real', UI.inputText('costActual', existing ? existing.costActual : '', { type: 'number', min: 0, step: '0.01' }));
    var fDur = UI.field('Horas de execução', UI.inputText('durationHours', existing && existing.durationHours, { type: 'number', min: 0, step: '0.1', placeholder: 'Ex.: 3.5' }));
    var fObs = UI.field('Observações', UI.inputArea('observations', existing && existing.observations));

    [fEq, fTitle, fDesc, fType, fPri, fSt, fTec, fOpen, fDue, fEst, fAct, fDur, fObs].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions(existing ? 'Salvar alterações' : 'Criar ordem', function () { MX.UI.closeModal(); }, function () {
      var d = {
        equipmentId: fEq.querySelector('select').value,
        title: U.sanitizeText(fTitle.querySelector('input').value, 140),
        description: U.sanitizeText(fDesc.querySelector('textarea').value, 2000),
        type: fType.querySelector('select').value,
        priority: fPri.querySelector('select').value,
        status: fSt.querySelector('select').value,
        technicianId: fTec.querySelector('select').value,
        openedAt: fOpen.querySelector('input').value,
        dueDate: fDue.querySelector('input').value,
        costEstimate: fEst.querySelector('input').value,
        costActual: fAct.querySelector('input').value,
        durationHours: fDur.querySelector('input').value,
        observations: U.sanitizeText(fObs.querySelector('textarea').value, 2000)
      };
      d.completedAt = d.status === 'concluida'
        ? ((existing && existing.completedAt) || U.todayISO()) : '';
      var v = V.validateOrder(d);
      if (!v.ok) {
        UI.setError(fTitle, v.errors.title);
        UI.setError(fEq, v.errors.equipmentId);
        UI.setError(fType, v.errors.type);
        UI.setError(fPri, v.errors.priority);
        UI.setError(fSt, v.errors.status);
        UI.setError(fOpen, v.errors.openedAt);
        UI.setError(fDue, v.errors.dueDate);
        UI.setError(fEst, v.errors.costEstimate);
        UI.setError(fAct, v.errors.costActual);
        UI.setError(fDur, v.errors.durationHours);
        if (v.errors.completedAt) UI.setError(fOpen, v.errors.completedAt);
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      d.costEstimate = d.costEstimate === '' ? 0 : V.num(d.costEstimate);
      d.costActual = d.costActual === '' ? 0 : V.num(d.costActual);
      d.durationHours = d.durationHours === '' ? 0 : V.num(d.durationHours);
      var r;
      if (existing) {
        r = MX.Store.tx(function (dbx) {
          var o = dbx.orders.filter(function (x) { return x.id === existing.id; })[0];
          if (!o) throw new Error('Ordem não encontrada.');
          ['title', 'description', 'equipmentId', 'type', 'priority', 'status', 'technicianId', 'openedAt', 'dueDate', 'observations'].forEach(function (k) { o[k] = d[k]; });
          o.costEstimate = d.costEstimate; o.costActual = d.costActual; o.durationHours = d.durationHours; o.laborHours = d.durationHours;
          if (d.status === 'concluida' && !o.completedAt) o.completedAt = U.todayISO();
          if (d.status !== 'concluida') o.completedAt = '';
          o.history = o.history || [];
          o.history.push({ at: U.nowISO(), text: 'Ordem editada; status ' + U.STATUS[d.status].label + '.' });
          return { entity: 'orders' };
        });
      } else {
        r = MX.Store.tx(function (dbx) {
          var id = U.nextId(dbx, 'OS');
          dbx.orders.push({
            id: id, title: d.title, description: d.description,
            equipmentId: d.equipmentId, technicianId: d.technicianId,
            openedAt: d.openedAt, dueDate: d.dueDate, completedAt: d.status === 'concluida' ? U.todayISO() : '',
            type: d.type, priority: d.priority, status: d.status,
            costEstimate: d.costEstimate, costActual: d.costActual,
            durationHours: d.durationHours, laborHours: d.durationHours,
            observations: d.observations, demo: false,
            history: [{ at: U.nowISO(), text: 'Ordem criada.' }]
          });
          return { entity: 'orders', result: id };
        });
      }
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast(existing ? 'Ordem atualizada.' : 'Ordem ' + (r.result || '').toUpperCase() + ' criada.');
      if (onDone) onDone();
    }));
  }

  /* ---------- Detalhes ---------- */
  function detail(db, id, refresh) {
    var o = db.orders.filter(function (x) { return x.id === id; })[0];
    if (!o) { UI.toast('Ordem não encontrada.', 'erro'); return; }
    var eq = db.equipment.filter(function (e) { return e.id === o.equipmentId; })[0];
    var tec = db.technicians.filter(function (t) { return t.id === o.technicianId; })[0];
    var m = UI.openModal({ title: o.id + ' — ' + o.title });
    var grid = document.createElement('div');
    grid.className = 'mx-detail-grid';
    function kv(k, v) {
      var d1 = document.createElement('div'); d1.className = 'mx-kv';
      var b = document.createElement('b'); b.textContent = k;
      var s = document.createElement('span'); s.textContent = v;
      d1.appendChild(b); d1.appendChild(s);
      return d1;
    }
    grid.appendChild(kv('Equipamento', eq ? eq.code + ' · ' + eq.name : '—'));
    grid.appendChild(kv('Tipo', U.TYPE[o.type] || o.type));
    grid.appendChild(kv('Prioridade', U.PRIORITY[o.priority] || o.priority));
    grid.appendChild(kv('Status', U.STATUS[o.status] ? U.STATUS[o.status].label : o.status));
    grid.appendChild(kv('Técnico', tec ? tec.name : 'Sem atribuição'));
    grid.appendChild(kv('Abertura', U.fmtDate(o.openedAt)));
    grid.appendChild(kv('Prazo', o.dueDate ? U.fmtDate(o.dueDate) : 'Sem prazo'));
    grid.appendChild(kv('Conclusão', o.completedAt ? U.fmtDate(o.completedAt) : '—'));
    grid.appendChild(kv('Horas de execução', o.durationHours ? U.fmtHours(o.durationHours) : '—'));
    grid.appendChild(kv('Custo estimado', U.fmtMoney(o.costEstimate || 0)));
    grid.appendChild(kv('Custo real', U.fmtMoney(o.costActual || 0)));
    m.body.appendChild(grid);
    if (o.description) {
      var pd = document.createElement('p');
      pd.className = 'mx-detail-desc';
      pd.textContent = o.description;
      m.body.appendChild(pd);
    }
    /* histórico */
    var hist = document.createElement('div');
    hist.className = 'mx-history';
    var h4 = document.createElement('h3');
    h4.textContent = 'Histórico';
    hist.appendChild(h4);
    (o.history || []).forEach(function (h) {
      var p = document.createElement('p');
      var b = document.createElement('b');
      b.textContent = U.fmtDateTime(h.at) + ' — ';
      p.appendChild(b);
      p.appendChild(document.createTextNode(h.text));
      hist.appendChild(p);
    });
    m.body.appendChild(hist);

    /* transições de status permitidas */
    var nexts = U.FLOW[o.status] || [];
    if (nexts.length) {
      var row = document.createElement('div');
      row.className = 'mx-modal-actions';
      row.style.justifyContent = 'flex-start';
      nexts.forEach(function (st) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'mx-btn mx-btn-ghost';
        b.textContent = '→ ' + U.STATUS[st].label;
        b.addEventListener('click', function () {
          var r = MX.Store.tx(function (dbx) {
            var ox = dbx.orders.filter(function (x) { return x.id === o.id; })[0];
            if (!ox) throw new Error('Ordem não encontrada.');
            ox.status = st;
            if (st === 'concluida') ox.completedAt = U.todayISO();
            ox.history = ox.history || [];
            ox.history.push({ at: U.nowISO(), text: 'Status alterado para ' + U.STATUS[st].label + '.' });
            return { entity: 'orders' };
          });
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          MX.UI.closeModal();
          UI.toast('Status alterado para ' + U.STATUS[st].label + '.');
          refresh();
        });
        row.appendChild(b);
      });
      m.body.appendChild(row);
    }
    var foot = document.createElement('div');
    foot.className = 'mx-modal-actions';
    var edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'mx-btn mx-btn-ghost'; edit.textContent = 'Editar';
    edit.addEventListener('click', function () { MX.UI.closeModal(); form(db, o, refresh); });
    foot.appendChild(edit);
    var del = document.createElement('button');
    del.type = 'button'; del.className = 'mx-btn mx-btn-danger'; del.textContent = 'Excluir';
    del.addEventListener('click', function () {
      MX.UI.closeModal();
      UI.confirm({
        title: 'Excluir ' + o.id + '?',
        message: 'A ordem e seu histórico serão removidos permanentemente. Se houver movimentações de estoque vinculadas, a exclusão será bloqueada.',
        confirmLabel: 'Excluir', danger: true,
        onConfirm: function () {
          var linked = (db.movements || []).some(function (mv) { return mv.orderId === o.id; });
          if (linked) { UI.toast('Exclusão bloqueada: existem movimentações de estoque vinculadas a esta ordem.', 'erro'); return; }
          var r = MX.Store.tx(function (dbx) {
            dbx.orders = dbx.orders.filter(function (x) { return x.id !== o.id; });
            return { entity: 'orders' };
          });
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          UI.toast('Ordem excluída.');
          refresh();
        }
      });
    });
    foot.appendChild(del);
    m.body.appendChild(foot);
  }

  /* ---------- Kanban ---------- */
  function kanban(container, db, refresh) {
    var board = document.createElement('div');
    board.className = 'mx-kanban';
    var cols = ['aberta', 'planejada', 'execucao', 'aguardando', 'concluida', 'cancelada'];
    var items = filtered(db);
    cols.forEach(function (st) {
      var col = document.createElement('div');
      col.className = 'mx-kanban-col';
      col.setAttribute('data-status', st);
      var head = document.createElement('div');
      head.className = 'mx-kanban-head';
      var h = document.createElement('h3');
      h.textContent = U.STATUS[st].label;
      var n = document.createElement('span');
      n.textContent = items.filter(function (o) { return o.status === st; }).length;
      head.appendChild(h); head.appendChild(n);
      col.appendChild(head);
      var body = document.createElement('div');
      body.className = 'mx-kanban-cards';
      items.filter(function (o) { return o.status === st; }).slice(0, 30).forEach(function (o) {
        var card = document.createElement('div');
        card.className = 'mx-kanban-card' + (isLate(o, U.todayISO()) ? ' late' : '');
        card.setAttribute('draggable', 'true');
        card.setAttribute('tabindex', '0');
        card.setAttribute('data-id', o.id);
        var t = document.createElement('b');
        t.textContent = o.id;
        var p = document.createElement('p');
        p.textContent = o.title;
        var f = document.createElement('div');
        f.className = 'mx-kanban-foot';
        var pr = UI.chip(U.PRIORITY[o.priority] || '', 'pri-' + o.priority);
        f.appendChild(pr);
        var nexts = U.FLOW[o.status] || [];
        if (nexts.length) {
          var mv = UI.link('Mover →', function () { moveTo(o, nexts[0], refresh); });
          f.appendChild(mv);
        }
        card.appendChild(t); card.appendChild(p); card.appendChild(f);
        card.addEventListener('click', function (e) {
          if (e.target.closest('.mx-link')) return;
          detail(db, o.id, refresh);
        });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detail(db, o.id, refresh); }
        });
        /* arrastar e soltar (opcional) */
        card.addEventListener('dragstart', function (e) {
          e.dataTransfer.setData('text/plain', o.id);
        });
        body.appendChild(card);
      });
      col.appendChild(body);
      col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', function () { col.classList.remove('over'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault();
        col.classList.remove('over');
        var id = e.dataTransfer.getData('text/plain');
        if (!id) return;
        var o = db.orders.filter(function (x) { return x.id === id; })[0];
        if (!o || o.status === st) return;
        moveTo(o, st, refresh);
      });
      board.appendChild(col);
    });
    container.appendChild(board);
  }

  /* Movimentação de status com validação de fluxo */
  function moveTo(o, target, refresh) {
    var allowed = U.FLOW[o.status] || [];
    if (allowed.indexOf(target) === -1) {
      UI.toast('Transição não permitida: de "' + U.STATUS[o.status].label + '" para "' + U.STATUS[target].label + '".', 'erro');
      return;
    }
    var r = MX.Store.tx(function (dbx) {
      var ox = dbx.orders.filter(function (x) { return x.id === o.id; })[0];
      if (!ox) throw new Error('Ordem não encontrada.');
      ox.status = target;
      if (target === 'concluida') ox.completedAt = U.todayISO();
      ox.history = ox.history || [];
      ox.history.push({ at: U.nowISO(), text: 'Status alterado para ' + U.STATUS[target].label + '.' });
      return { entity: 'orders' };
    });
    if (!r.ok) { UI.toast(r.error, 'erro'); return; }
    UI.toast(o.id + ' → ' + U.STATUS[target].label + '.');
    refresh();
  }

  /* ---------- Render principal ---------- */
  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Ordens de serviço';
    head.appendChild(h2);
    var btns = document.createElement('div');
    btns.className = 'mx-module-actions';
    var csv = document.createElement('button');
    csv.className = 'mx-btn mx-btn-ghost';
    csv.textContent = 'Exportar CSV';
    csv.addEventListener('click', function () { exportCSV(db); });
    btns.appendChild(csv);
    var toggle = document.createElement('button');
    toggle.className = 'mx-btn mx-btn-ghost';
    toggle.textContent = state.view === 'tabela' ? 'Ver Kanban' : 'Ver Tabela';
    toggle.addEventListener('click', function () {
      state.view = state.view === 'tabela' ? 'kanban' : 'tabela';
      refresh('ordens');
    });
    btns.appendChild(toggle);
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Nova ordem';
    novo.addEventListener('click', function () { form(db, null, function () { refresh('ordens'); }); });
    btns.appendChild(novo);
    head.appendChild(btns);
    container.appendChild(head);

    if (!db.equipment.length) {
      container.appendChild(UI.emptyState('Cadastre um equipamento primeiro',
        'Ordens de serviço precisam estar associadas a um equipamento.',
        { label: 'Ir para Equipamentos', onClick: function () { MX.Router.go('equipamentos'); } }));
      return;
    }

    /* filtros */
    var filters = document.createElement('div');
    filters.className = 'mx-filters';
    function mkSelect(label, key, options) {
      var lab = document.createElement('label');
      lab.className = 'mx-filter';
      var sp = document.createElement('span');
      sp.textContent = label;
      var s = document.createElement('select');
      options.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o[0]; op.textContent = o[1];
        if (state[key] === o[0]) op.selected = true;
        s.appendChild(op);
      });
      s.addEventListener('change', function () { state[key] = s.value; refresh('ordens'); });
      lab.appendChild(sp); lab.appendChild(s);
      return lab;
    }
    var search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Pesquisar por OS, título, equipamento…';
    search.value = state.search;
    search.className = 'mx-search';
    search.setAttribute('aria-label', 'Pesquisar ordens');
    search.addEventListener('input', U.debounce(function () {
      state.search = search.value;
      refresh('ordens');
    }, 250));
    filters.appendChild(search);
    filters.appendChild(mkSelect('Status', 'status', [['todas', 'Todos os status']].concat(Object.keys(U.STATUS).map(function (k) { return [k, U.STATUS[k].label]; }))));
    filters.appendChild(mkSelect('Prioridade', 'priority', [['todas', 'Todas']].concat(Object.keys(U.PRIORITY).map(function (k) { return [k, U.PRIORITY[k]]; }))));
    filters.appendChild(mkSelect('Tipo', 'type', [['todas', 'Todos']].concat(Object.keys(U.TYPE).map(function (k) { return [k, U.TYPE[k]]; }))));
    container.appendChild(filters);

    var items = filtered(db);
    if (!items.length) {
      container.appendChild(UI.emptyState(state.search || state.status !== 'todas' ? 'Nenhuma ordem encontrada' : 'Nenhuma ordem registrada',
        state.search || state.status !== 'todas' ? 'Ajuste a pesquisa ou os filtros.' : 'Crie a primeira ordem de serviço.',
        { label: '+ Nova ordem', onClick: function () { form(db, null, function () { refresh('ordens'); }); } }));
      return;
    }

    var body = document.createElement('div');
    if (state.view === 'kanban') {
      kanban(body, db, refresh);
    } else {
      var t = UI.table(['OS', 'Título', 'Equipamento', 'Tipo', 'Prioridade', 'Status', 'Prazo', '']);
      items.forEach(function (o) {
        var eq = db.equipment.filter(function (e) { return e.id === o.equipmentId; })[0];
        var today = U.todayISO();
        var stChip = UI.chip(U.STATUS[o.status] ? U.STATUS[o.status].label : o.status, U.STATUS[o.status] ? U.STATUS[o.status].cls : '');
        if (isLate(o, today)) {
          var lateMark = document.createElement('span');
          lateMark.className = 'mx-late-mark';
          lateMark.textContent = ' ⚠ atrasada';
          lateMark.title = 'Prazo vencido';
          stChip.appendChild(lateMark);
        }
        var openBtn = UI.link('Abrir', function () { detail(db, o.id, refresh); });
        var r = UI.row([
          o.id,
          o.title,
          eq ? eq.code : '—',
          U.TYPE[o.type] || o.type,
          UI.chip(U.PRIORITY[o.priority] || '', 'pri-' + o.priority),
          stChip,
          o.dueDate ? U.fmtDate(o.dueDate) : '—',
          openBtn
        ]);
        t.tbody.appendChild(r);
      });
      body.appendChild(t.wrap);
    }
    container.appendChild(body);
  }

  function exportCSV(db) {
    var items = filtered(db);
    var headers = ['ID', 'Título', 'Descrição', 'Equipamento', 'Técnico', 'Tipo', 'Prioridade', 'Status', 'Abertura', 'Prazo', 'Conclusão', 'Custo estimado', 'Custo real', 'Horas execução'];
    var eqName = function (id) { var e = db.equipment.filter(function (x) { return x.id === id; })[0]; return e ? e.code : ''; };
    var tecName = function (id) { var t = db.technicians.filter(function (x) { return x.id === id; })[0]; return t ? t.name : ''; };
    var rows = items.map(function (o) {
      return [o.id, o.title, o.description, eqName(o.equipmentId), tecName(o.technicianId),
        U.TYPE[o.type] || o.type, U.PRIORITY[o.priority] || o.priority,
        U.STATUS[o.status] ? U.STATUS[o.status].label : o.status,
        o.openedAt, o.dueDate || '', o.completedAt || '',
        o.costEstimate || 0, o.costActual || 0, o.durationHours || 0];
    });
    var ok = U.download('maintenx-ordens.csv', U.toCSV(headers, rows), 'text/csv');
    UI.toast(ok ? 'CSV exportado.' : 'Não foi possível exportar.', ok ? 'ok' : 'erro');
  }

  return { render: render, form: form, detail: detail, list: list, filtered: filtered, isLate: isLate, moveTo: moveTo };
})();
