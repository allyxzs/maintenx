/* MaintenX v0.3.0 — equipment.js
 * Gestão de ativos: CRUD controlado, ficha técnica, histórico,
 * leituras de horas (contadores) e proteção de relacionamentos. */
window.MX = window.MX || {};

MX.Equipment = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid, UI = MX.UI;

  var state = { search: '', crit: 'todas', state: 'todas' };

  function filtered(db) {
    var q = U.norm(state.search);
    return db.equipment.slice().sort(function (a, b) { return a.code.localeCompare(b.code); }).filter(function (e) {
      if (state.crit !== 'todas' && e.criticality !== state.crit) return false;
      if (state.state !== 'todas' && e.state !== state.state) return false;
      if (q && U.norm([e.code, e.name, e.category, e.sector, e.maker].join(' ')).indexOf(q) === -1) return false;
      return true;
    });
  }

  function counts(db, eqId) {
    return {
      orders: db.orders.filter(function (o) { return o.equipmentId === eqId; }).length,
      plans: db.plans.filter(function (p) { return p.equipmentId === eqId; }).length,
      counters: (db.counters[eqId] || []).length
    };
  }

  function form(db, existing, onDone) {
    var m = UI.openModal({
      title: existing ? 'Editar ' + existing.code : 'Novo equipamento',
      intro: existing ? 'Altere os dados cadastrais do ativo.' : 'Cadastre o ativo industrial com seus dados técnicos.'
    });
    var fCode = UI.field('Código patrimonial *', UI.inputText('code', existing && existing.code, { required: true, placeholder: 'Ex.: MT-014' }));
    var fName = UI.field('Nome *', UI.inputText('name', existing && existing.name, { required: true }));
    var fCat = UI.field('Categoria *', UI.inputText('category', existing && existing.category, { required: true, placeholder: 'Ex.: Motor elétrico' }));
    var fMaker = UI.field('Fabricante', UI.inputText('maker', existing && existing.maker));
    var fModel = UI.field('Modelo', UI.inputText('model', existing && existing.model));
    var fSerial = UI.field('Número de série', UI.inputText('serial', existing && existing.serial));
    var fLoc = UI.field('Localização', UI.inputText('location', existing && existing.location, { placeholder: 'Ex.: Galpão Produção' }));
    var fSector = UI.field('Setor', UI.inputText('sector', existing && existing.sector));
    var fDate = UI.field('Data de instalação *', UI.inputText('installDate', existing ? existing.installDate : U.todayISO(), { type: 'date', required: true }));
    var fHours = UI.field('Horas de operação acumuladas *', UI.inputText('hours', existing ? existing.hours : 0, { type: 'number', min: 0, step: '1', required: true }));
    var fState = UI.field('Estado operacional *', UI.select('state', Object.keys(U.EQ_STATE).map(function (k) { return { value: k, label: U.EQ_STATE[k].label }; }), existing ? existing.state : 'operacional'));
    var fCrit = UI.field('Criticidade *', UI.select('criticality', Object.keys(U.CRIT).map(function (k) { return { value: k, label: U.CRIT[k] }; }), existing ? existing.criticality : 'media'));
    [fCode, fName, fCat, fMaker, fModel, fSerial, fLoc, fSector, fDate, fHours, fState, fCrit].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions(existing ? 'Salvar alterações' : 'Cadastrar', function () { MX.UI.closeModal(); }, function () {
      var d = {
        code: U.sanitizeText(fCode.querySelector('input').value, 40).toUpperCase(),
        name: U.sanitizeText(fName.querySelector('input').value, 120),
        category: U.sanitizeText(fCat.querySelector('input').value, 60),
        maker: U.sanitizeText(fMaker.querySelector('input').value, 60),
        model: U.sanitizeText(fModel.querySelector('input').value, 60),
        serial: U.sanitizeText(fSerial.querySelector('input').value, 60),
        location: U.sanitizeText(fLoc.querySelector('input').value, 80),
        sector: U.sanitizeText(fSector.querySelector('input').value, 60),
        installDate: fDate.querySelector('input').value,
        hours: fHours.querySelector('input').value,
        state: fState.querySelector('select').value,
        criticality: fCrit.querySelector('select').value
      };
      var v = V.validateEquipment(d);
      if (!v.ok) {
        ['code', 'name', 'category', 'installDate', 'hours', 'state', 'criticality'].forEach(function (k) { UI.setError({ code: fCode, name: fName, category: fCat, installDate: fDate, hours: fHours, state: fState, criticality: fCrit }[k], v.errors[k]); });
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      /* unicidade de código */
      var dup = db.equipment.some(function (e) {
        return e.code.toUpperCase() === d.code && (!existing || e.id !== existing.id);
      });
      if (dup) { UI.setError(fCode, 'Já existe um equipamento com este código.'); return; }
      d.hours = V.num(d.hours);
      var r;
      if (existing) {
        r = MX.Store.tx(function (dbx) {
          var e = dbx.equipment.filter(function (x) { return x.id === existing.id; })[0];
          if (!e) throw new Error('Equipamento não encontrado.');
          Object.keys(d).forEach(function (k) { e[k] = d[k]; });
          e.updatedAt = U.nowISO();
          return { entity: 'equipment' };
        });
      } else {
        r = MX.Store.tx(function (dbx) {
          var id = U.nextId(dbx, 'EQ');
          dbx.equipment.push(Object.assign({ id: id, demo: false, notes: '', updatedAt: U.nowISO() }, d));
          return { entity: 'equipment' };
        });
      }
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast(existing ? 'Equipamento atualizado.' : 'Equipamento ' + d.code + ' cadastrado.');
      if (onDone) onDone();
    }));
  }

  /* Ficha técnica com histórico e leituras */
  function detail(db, id, refresh) {
    var e = db.equipment.filter(function (x) { return x.id === id; })[0];
    if (!e) { UI.toast('Equipamento não encontrado.', 'erro'); return; }
    var m = UI.openModal({ title: e.code + ' · ' + e.name });
    var grid = document.createElement('div');
    grid.className = 'mx-detail-grid';
    function kv(k, v) {
      var d1 = document.createElement('div'); d1.className = 'mx-kv';
      var b = document.createElement('b'); b.textContent = k;
      var s = document.createElement('span'); s.textContent = v;
      d1.appendChild(b); d1.appendChild(s);
      return d1;
    }
    grid.appendChild(kv('Categoria', e.category));
    grid.appendChild(kv('Fabricante', e.maker || '—'));
    grid.appendChild(kv('Modelo', e.model || '—'));
    grid.appendChild(kv('Nº de série', e.serial || '—'));
    grid.appendChild(kv('Localização', e.location || '—'));
    grid.appendChild(kv('Setor', e.sector || '—'));
    grid.appendChild(kv('Instalação', U.fmtDate(e.installDate)));
    grid.appendChild(kv('Horas acumuladas', U.fmtNum(e.hours, 0) + ' h'));
    grid.appendChild(kv('Estado', U.EQ_STATE[e.state] ? U.EQ_STATE[e.state].label : e.state));
    grid.appendChild(kv('Criticidade', U.CRIT[e.criticality] || e.criticality));
    m.body.appendChild(grid);

    /* histórico de ordens */
    var orders = db.orders.filter(function (o) { return o.equipmentId === e.id; });
    var h = document.createElement('h3');
    h.textContent = 'Histórico de ordens (' + orders.length + ')';
    m.body.appendChild(h);
    if (orders.length) {
      var t = UI.table(['OS', 'Título', 'Tipo', 'Status', 'Abertura']);
      orders.slice(0, 20).forEach(function (o) {
        t.tbody.appendChild(UI.row([o.id, o.title, U.TYPE[o.type] || o.type,
          U.STATUS[o.status] ? U.STATUS[o.status].label : o.status, U.fmtDate(o.openedAt)]));
      });
      m.body.appendChild(t.wrap);
    } else {
      var p0 = document.createElement('p');
      p0.className = 'mx-muted';
      p0.textContent = 'Nenhuma ordem vinculada a este equipamento.';
      m.body.appendChild(p0);
    }

    /* leituras de horas de operação */
    var reads = db.counters[e.id] || [];
    var h2 = document.createElement('h3');
    h2.textContent = 'Horas de operação (leituras)';
    m.body.appendChild(h2);
    var addRead = UI.link('+ Registrar leitura', function () {
      MX.UI.closeModal();
      readForm(db, e, function () { refresh('equipamentos'); });
    });
    m.body.appendChild(addRead);
    if (reads.length) {
      var t2 = UI.table(['Data', 'Horas no período', 'Observação']);
      reads.slice(-12).forEach(function (r) {
        t2.tbody.appendChild(UI.row([U.fmtDate(r.date), U.fmtNum(r.hours, 0) + ' h', r.note || '']));
      });
      m.body.appendChild(t2.wrap);
    } else {
      var p2 = document.createElement('p');
      p2.className = 'mx-muted';
      p2.textContent = 'Sem leituras. MTBF precisa de horas de operação registradas por período.';
      m.body.appendChild(p2);
    }

    var foot = document.createElement('div');
    foot.className = 'mx-modal-actions';
    var edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'mx-btn mx-btn-ghost'; edit.textContent = 'Editar';
    edit.addEventListener('click', function () { MX.UI.closeModal(); form(db, e, refresh); });
    foot.appendChild(edit);
    var del = document.createElement('button');
    del.type = 'button'; del.className = 'mx-btn mx-btn-danger'; del.textContent = 'Excluir';
    del.addEventListener('click', function () {
      var c = counts(db, e.id);
      if (c.orders || c.plans) {
        MX.UI.closeModal();
        UI.toast('Exclusão bloqueada: este equipamento tem ' + c.orders + ' ordem(ns) e ' + c.plans + ' plano(s) vinculados. Desative-o em vez de excluir.', 'erro');
        return;
      }
      MX.UI.closeModal();
      UI.confirm({
        title: 'Excluir ' + e.code + '?',
        message: 'O equipamento não tem registros vinculados e será removido permanentemente.',
        confirmLabel: 'Excluir', danger: true,
        onConfirm: function () {
          var r = MX.Store.tx(function (dbx) {
            dbx.equipment = dbx.equipment.filter(function (x) { return x.id !== e.id; });
            delete dbx.counters[e.id];
            return { entity: 'equipment' };
          });
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          UI.toast('Equipamento excluído.');
          refresh('equipamentos');
        }
      });
    });
    foot.appendChild(del);
    m.body.appendChild(foot);
  }

  /* Leitura de horas de operação (alimenta MTBF) */
  function readForm(db, eq, onDone) {
    var m = UI.openModal({
      title: 'Leitura de horas — ' + eq.code,
      intro: 'Informe as horas de operação acumuladas desde a última leitura (ou do período).'
    });
    var last = (db.counters[eq.id] || []).slice(-1)[0];
    var fDate = UI.field('Data da leitura *', UI.inputText('date', U.todayISO(), { type: 'date', required: true }));
    var fHours = UI.field('Horas de operação no período *', UI.inputText('hours', '', { type: 'number', min: 0.1, step: '0.1', required: true }));
    var fNote = UI.field('Observação', UI.inputText('note', ''));
    if (last) {
      var info = document.createElement('p');
      info.className = 'mx-muted';
      info.textContent = 'Última leitura: ' + U.fmtDate(last.date) + ' · ' + U.fmtNum(last.hours, 1) + ' h.';
      m.body.appendChild(info);
    }
    [fDate, fHours, fNote].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions('Registrar', function () { MX.UI.closeModal(); }, function () {
      var date = fDate.querySelector('input').value;
      var hours = V.num(fHours.querySelector('input').value);
      var note = U.sanitizeText(fNote.querySelector('input').value, 120);
      if (!V.isISODate(date)) { UI.setError(fDate, 'Data inválida.'); return; }
      if (!isFinite(hours) || hours <= 0) { UI.setError(fHours, 'Informe horas maiores que zero.'); return; }
      var r = MX.Store.tx(function (dbx) {
        dbx.counters[eq.id] = dbx.counters[eq.id] || [];
        dbx.counters[eq.id].push({ demo: false, date: date, hours: hours, note: note });
        var e = dbx.equipment.filter(function (x) { return x.id === eq.id; })[0];
        if (e) e.hours = Number(e.hours || 0) + hours;
        return { entity: 'counters' };
      });
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast('Leitura registrada.');
      if (onDone) onDone();
    }));
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Equipamentos';
    head.appendChild(h2);
    var btns = document.createElement('div');
    btns.className = 'mx-module-actions';
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Novo equipamento';
    novo.addEventListener('click', function () { form(db, null, function () { refresh('equipamentos'); }); });
    var imp = document.createElement('button');
    imp.className = 'mx-btn mx-btn-ghost';
    imp.textContent = 'Importar CSV';
    imp.addEventListener('click', function () { MX.Importer.dialog('equipamentos', refresh); });
    btns.appendChild(imp);
    btns.appendChild(novo);
    head.appendChild(btns);
    container.appendChild(head);

    var filters = document.createElement('div');
    filters.className = 'mx-filters';
    var search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Pesquisar por código, nome, setor…';
    search.value = state.search;
    search.className = 'mx-search';
    search.setAttribute('aria-label', 'Pesquisar equipamentos');
    search.addEventListener('input', U.debounce(function () { state.search = search.value; refresh('equipamentos'); }, 250));
    filters.appendChild(search);
    function mkSelect(key, options) {
      var lab = document.createElement('label');
      lab.className = 'mx-filter';
      var sp = document.createElement('span'); sp.textContent = key === 'crit' ? 'Criticidade' : 'Estado';
      var s = document.createElement('select');
      options.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o[0]; op.textContent = o[1];
        if (state[key] === o[0]) op.selected = true;
        s.appendChild(op);
      });
      s.addEventListener('change', function () { state[key] = s.value; refresh('equipamentos'); });
      lab.appendChild(sp); lab.appendChild(s);
      return lab;
    }
    filters.appendChild(mkSelect('crit', [['todas', 'Todas']].concat(Object.keys(U.CRIT).map(function (k) { return [k, U.CRIT[k]]; }))));
    filters.appendChild(mkSelect('state', [['todas', 'Todos']].concat(Object.keys(U.EQ_STATE).map(function (k) { return [k, U.EQ_STATE[k].label]; }))));
    container.appendChild(filters);

    var items = filtered(db);
    if (!items.length) {
      container.appendChild(UI.emptyState(db.equipment.length ? 'Nenhum equipamento encontrado' : 'Nenhum equipamento cadastrado',
        db.equipment.length ? 'Ajuste a pesquisa ou os filtros.' : 'Cadastre o primeiro ativo industrial.',
        db.equipment.length ? null : { label: '+ Novo equipamento', onClick: function () { form(db, null, function () { refresh('equipamentos'); }); } }));
      return;
    }

    var t = UI.table(['Código', 'Nome', 'Categoria', 'Setor', 'Criticidade', 'Estado', 'OS', '']);
    items.forEach(function (e) {
      var c = counts(db, e.id);
      var openBtn = UI.link('Ficha', function () { detail(db, e.id, refresh); });
      t.tbody.appendChild(UI.row([
        e.code, e.name, e.category, e.sector || '—',
        UI.chip(U.CRIT[e.criticality] || '', 'crit-' + e.criticality),
        UI.chip(U.EQ_STATE[e.state] ? U.EQ_STATE[e.state].label : e.state, U.EQ_STATE[e.state] ? U.EQ_STATE[e.state].cls : ''),
        c.orders, openBtn
      ]));
    });
    container.appendChild(t.wrap);
  }

  return { render: render, form: form, detail: detail, filtered: filtered, counts: counts, readForm: readForm };
})();
