/* MaintenX v0.3.0 — reports.js
 * Relatórios: ordens, equipamentos, custos, falhas, preventiva, estoque,
 * produtividade e recomendações. Filtros, CSV, JSON e impressão/PDF nativos. */
window.MX = window.MX || {};

MX.Reports = (function () {
  'use strict';
  var U = MX.U;

  var KINDS = [
    ['ordens', 'Ordens de serviço'],
    ['equipamentos', 'Equipamentos'],
    ['custos', 'Custos'],
    ['falhas', 'Falhas'],
    ['preventiva', 'Manutenção preventiva'],
    ['estoque', 'Estoque'],
    ['produtividade', 'Produtividade da equipe'],
    ['menya', 'Recomendações da Menya']
  ];

  var state = { kind: 'ordens', from: '', to: '', eq: 'todas' };

  function eqName(db, id) {
    var e = db.equipment.filter(function (x) { return x.id === id; })[0];
    return e ? e.code + ' · ' + e.name : (id || '—');
  }

  function inRange(iso) {
    if (!iso) return false;
    var d = U.dateOnly(String(iso).slice(0, 10));
    if (!d) return false;
    if (state.from && U.dateOnly(state.from) && d < U.dateOnly(state.from)) return false;
    if (state.to && U.dateOnly(state.to) && d > U.dateOnly(state.to)) return false;
    return true;
  }

  /* Cada gerador devolve {title, headers, rows} */
  function build(db) {
    var from = state.from ? U.fmtDate(state.from) : 'início';
    var to = state.to ? U.fmtDate(state.to) : 'hoje';
    var period = 'Período: ' + from + ' a ' + to;
    var M = MX.Metrics;

    if (state.kind === 'ordens') {
      var rows = db.orders.filter(function (o) { return inRange(o.openedAt); })
        .filter(function (o) { return state.eq === 'todas' || o.equipmentId === state.eq; })
        .map(function (o) {
          var tec = db.technicians.filter(function (t) { return t.id === o.technicianId; })[0];
          return [o.id, o.title, eqName(db, o.equipmentId), U.TYPE[o.type] || o.type,
            U.PRIORITY[o.priority] || o.priority, U.STATUS[o.status] ? U.STATUS[o.status].label : o.status,
            tec ? tec.name : '', o.openedAt, o.dueDate || '', o.completedAt || '',
            o.costActual || 0, o.durationHours || 0];
        });
      return { title: 'Relatório de ordens de serviço', period: period, headers: ['OS', 'Título', 'Equipamento', 'Tipo', 'Prioridade', 'Status', 'Técnico', 'Abertura', 'Prazo', 'Conclusão', 'Custo real', 'Horas'], rows: rows };
    }
    if (state.kind === 'equipamentos') {
      var rows2 = db.equipment.map(function (e) {
        var cnt = MX.Equipment.counts(db, e.id);
        return [e.code, e.name, e.category, e.sector || '', U.CRIT[e.criticality] || e.criticality,
          U.EQ_STATE[e.state] ? U.EQ_STATE[e.state].label : e.state, e.hours, cnt.orders, cnt.plans];
      });
      return { title: 'Relatório de equipamentos', period: 'Cadastro atual', headers: ['Código', 'Nome', 'Categoria', 'Setor', 'Criticidade', 'Estado', 'Horas acumuladas', 'Ordens', 'Planos'], rows: rows2 };
    }
    if (state.kind === 'custos') {
      var rows3 = db.orders.filter(function (o) { return o.status !== 'cancelada'; })
        .filter(function (o) { return inRange(o.completedAt || o.openedAt); })
        .map(function (o) {
          var cost = Number(o.costActual || 0) || Number(o.costEstimate || 0);
          return [o.id, eqName(db, o.equipmentId), U.TYPE[o.type] || o.type, U.STATUS[o.status] ? U.STATUS[o.status].label : o.status, cost];
        });
      var total = rows3.reduce(function (a, r) { return a + r[4]; }, 0);
      return { title: 'Relatório de custos', period: period, headers: ['OS', 'Equipamento', 'Tipo', 'Status', 'Custo'], rows: rows3.concat([['', '', '', 'TOTAL', total]]) };
    }
    if (state.kind === 'falhas') {
      var rows4 = M.failures(db, state.from || null, state.to || null).map(function (o) {
        return [o.id, eqName(db, o.equipmentId), o.title, o.completedAt ? o.completedAt.slice(0, 10) : o.openedAt, o.durationHours || 0, o.costActual || 0];
      });
      return { title: 'Relatório de falhas (corretivas concluídas)', period: period, headers: ['OS', 'Equipamento', 'Título', 'Data', 'Duração (h)', 'Custo'], rows: rows4 };
    }
    if (state.kind === 'preventiva') {
      var rows5 = db.plans.map(function (p) {
        var info = MX.Preventive.dueInfo(db, p);
        var due = info.due ? U.fmtDate(info.due) : MX.Preventive.dueLabel(info, p);
        return [p.id, p.task, eqName(db, p.equipmentId), p.frequencyType === 'dias' ? p.frequencyValue + ' dias' : p.frequencyValue + ' h', U.fmtDate(p.lastDone), due, info.state];
      });
      return { title: 'Relatório de manutenção preventiva', period: 'Situação atual', headers: ['Plano', 'Tarefa', 'Equipamento', 'Periodicidade', 'Última execução', 'Próximo vencimento', 'Situação'], rows: rows5 };
    }
    if (state.kind === 'estoque') {
      var rows6 = db.parts.map(function (p) {
        return [p.code, p.name, p.unit, p.qty, p.min, p.unitPrice, Math.round(p.qty * p.unitPrice * 100) / 100, p.location || ''];
      });
      var valor = rows6.reduce(function (a, r) { return a + r[6]; }, 0);
      return { title: 'Relatório de estoque', period: 'Saldo atual', headers: ['Código', 'Peça', 'Unidade', 'Saldo', 'Mínimo', 'Preço unit.', 'Valor em estoque', 'Local'], rows: rows6.concat([['', '', '', '', '', 'TOTAL', valor, '']]) };
    }
    if (state.kind === 'produtividade') {
      var rows7 = db.technicians.map(function (t) {
        var s = MX.Technicians.stats(db, t.id);
        return [t.name, t.specialty, U.AVAIL[t.availability] || t.availability, s.assigned, s.open, s.done, s.hours, s.avgRepair == null ? 'Dados insuficientes' : Math.round(s.avgRepair * 10) / 10];
      });
      return { title: 'Relatório de produtividade da equipe', period: 'Histórico completo', headers: ['Técnico', 'Especialidade', 'Disponibilidade', 'Atribuídas', 'Em aberto', 'Concluídas', 'Horas totais', 'Duração média (h)'], rows: rows7 };
    }
    /* menya */
    var recs = MX.Menya.generate(db);
    var rows8 = recs.map(function (r) {
      return [r.severity.toUpperCase(), r.title, r.description, r.equipmentName || '—', r.rule, r.recommendation, r.limitation];
    });
    return { title: 'Relatório de recomendações da Menya', period: 'Gerado em ' + U.fmtDateTime(U.nowISO()), headers: ['Severidade', 'Título', 'Descrição', 'Equipamento', 'Regra', 'Recomendação', 'Limitação'], rows: rows8 };
  }

  function exportCSV(data) {
    var ok = U.download('maintenx-relatorio-' + state.kind + '.csv', U.toCSV(data.headers, data.rows), 'text/csv');
    MX.UI.toast(ok ? 'CSV exportado.' : 'Não foi possível exportar.', ok ? 'ok' : 'erro');
  }

  function exportJSON(data) {
    var payload = { app: 'MaintenX', kind: 'report', report: state.kind, generatedAt: U.nowISO(), period: data.period, headers: data.headers, rows: data.rows };
    var ok = U.download('maintenx-relatorio-' + state.kind + '.json', JSON.stringify(payload, null, 2), 'application/json');
    MX.UI.toast(ok ? 'JSON exportado.' : 'Não foi possível exportar.', ok ? 'ok' : 'erro');
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Relatórios';
    head.appendChild(h2);
    var actions = document.createElement('div');
    actions.className = 'mx-module-actions';
    var printBtn = document.createElement('button');
    printBtn.className = 'mx-btn mx-btn-ghost';
    printBtn.textContent = 'Imprimir / PDF';
    printBtn.addEventListener('click', function () { window.print(); });
    actions.appendChild(printBtn);
    head.appendChild(actions);
    container.appendChild(head);

    /* seletores */
    var bar = document.createElement('div');
    bar.className = 'mx-filters';
    var labK = document.createElement('label');
    labK.className = 'mx-filter';
    var s1 = document.createElement('span'); s1.textContent = 'Relatório';
    var selK = document.createElement('select');
    KINDS.forEach(function (k) {
      var op = document.createElement('option');
      op.value = k[0]; op.textContent = k[1];
      if (state.kind === k[0]) op.selected = true;
      selK.appendChild(op);
    });
    selK.addEventListener('change', function () { state.kind = selK.value; refresh('relatorios'); });
    labK.appendChild(s1); labK.appendChild(selK);
    bar.appendChild(labK);

    function dateFilter(key, label) {
      var lab = document.createElement('label');
      lab.className = 'mx-filter';
      var sp = document.createElement('span'); sp.textContent = label;
      var inp = document.createElement('input');
      inp.type = 'date';
      inp.value = state[key];
      inp.addEventListener('change', function () { state[key] = inp.value; refresh('relatorios'); });
      lab.appendChild(sp); lab.appendChild(inp);
      return lab;
    }
    bar.appendChild(dateFilter('from', 'De'));
    bar.appendChild(dateFilter('to', 'Até'));

    if (state.kind === 'ordens') {
      var labE = document.createElement('label');
      labE.className = 'mx-filter';
      var s2 = document.createElement('span'); s2.textContent = 'Equipamento';
      var selE = document.createElement('select');
      var opAll = document.createElement('option');
      opAll.value = 'todas'; opAll.textContent = 'Todos';
      selE.appendChild(opAll);
      db.equipment.forEach(function (e) {
        var op = document.createElement('option');
        op.value = e.id; op.textContent = e.code + ' · ' + e.name;
        if (state.eq === e.id) op.selected = true;
        selE.appendChild(op);
      });
      selE.addEventListener('change', function () { state.eq = selE.value; refresh('relatorios'); });
      labE.appendChild(s2); labE.appendChild(selE);
      bar.appendChild(labE);
    }
    container.appendChild(bar);

    var data = build(db);
    var doc = document.createElement('article');
    doc.className = 'mx-report';
    var rt = document.createElement('h3');
    rt.textContent = data.title;
    doc.appendChild(rt);
    var rp = document.createElement('p');
    rp.className = 'mx-muted';
    rp.textContent = data.period + ' · ' + data.rows.length + ' registro(s) · gerado em ' + U.fmtDateTime(U.nowISO());
    doc.appendChild(rp);
    var btns = document.createElement('div');
    btns.className = 'mx-report-actions';
    var b1 = document.createElement('button');
    b1.className = 'mx-btn mx-btn-ghost'; b1.textContent = 'Exportar CSV';
    b1.addEventListener('click', function () { exportCSV(data); });
    var b2 = document.createElement('button');
    b2.className = 'mx-btn mx-btn-ghost'; b2.textContent = 'Exportar JSON';
    b2.addEventListener('click', function () { exportJSON(data); });
    btns.appendChild(b1); btns.appendChild(b2);
    doc.appendChild(btns);
    if (!data.rows.length) {
      doc.appendChild(MX.UI.emptyState('Sem registros no período', 'Ajuste os filtros ou cadastre dados.', null));
    } else {
      var t = MX.UI.table(data.headers);
      data.rows.forEach(function (r) { t.tbody.appendChild(MX.UI.row(r)); });
      doc.appendChild(t.wrap);
    }
    container.appendChild(doc);
  }

  return { render: render, build: build };
})();
