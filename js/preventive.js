/* MaintenX v0.2.0 — preventive.js
 * Planos preventivos: cadastro com periodicidade (dias ou horas),
 * calendário (vencidas/próximas), geração de OS com prevenção de duplicidade. */
window.MX = window.MX || {};

MX.Preventive = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid, UI = MX.UI;

  /* Data do próximo vencimento */
  function nextDue(p) {
    if (p.nextDue) return p.nextDue;
    if (p.frequencyType === 'dias') return U.addDaysISO(p.lastDone, Number(p.frequencyValue));
    /* baseado em horas: usa média de horas/dia do equipamento (contador) — sem leituras, sem previsão */
    return null;
  }

  function dueInfo(p) {
    var due = nextDue(p);
    if (!due) return { due: null, days: null, state: 'horas' };
    var days = U.diffDays(U.todayISO(), due);
    if (days < 0) return { due: due, days: -days, state: 'vencida' };
    if (days <= 7) return { due: due, days: days, state: 'proxima' };
    return { due: due, days: days, state: 'ok' };
  }

  /* Existe OS preventiva em aberto para este plano? */
  function hasOpenOrder(db, planId) {
    return db.orders.some(function (o) {
      return o.planId === planId && ['aberta', 'planejada', 'execucao', 'aguardando'].indexOf(o.status) !== -1;
    });
  }

  function generateOrder(db, p, refresh) {
    if (hasOpenOrder(db, p.id)) {
      UI.toast('Já existe uma OS preventiva em aberto para este plano.', 'erro');
      return;
    }
    var r = MX.Store.tx(function (dbx) {
      var id = U.nextId(dbx, 'OS');
      var eq = dbx.equipment.filter(function (e) { return e.id === p.equipmentId; })[0];
      dbx.orders.push({
        id: id, demo: false,
        title: 'Preventiva: ' + p.task,
        description: 'Gerada a partir do plano preventivo ' + p.id + '. Checklist: ' + (p.checklist || []).join('; '),
        equipmentId: p.equipmentId,
        technicianId: '',
        openedAt: U.todayISO(),
        dueDate: U.addDaysISO(U.todayISO(), 7),
        completedAt: '',
        type: 'preventiva', priority: 'media', status: 'planejada',
        costEstimate: 0, costActual: 0, durationHours: 0, laborHours: 0,
        observations: '', planId: p.id,
        history: [{ at: U.nowISO(), text: 'OS gerada automaticamente pelo plano ' + p.id + '.' }]
      });
      return { entity: 'orders', result: id };
    });
    if (!r.ok) { UI.toast(r.error, 'erro'); return; }
    UI.toast('OS ' + r.result + ' gerada a partir do plano.');
    refresh('ordens');
  }

  function form(db, existing, onDone) {
    if (!db.equipment.length) {
      UI.toast('Cadastre um equipamento antes de criar planos preventivos.', 'erro');
      return;
    }
    var m = UI.openModal({
      title: existing ? 'Editar plano ' + existing.id : 'Novo plano preventivo',
      intro: 'Defina a tarefa, a periodicidade e o checklist de execução.'
    });
    var eqOpts = db.equipment.map(function (e) { return { value: e.id, label: e.code + ' · ' + e.name }; });
    var fEq = UI.field('Equipamento *', UI.select('equipmentId', eqOpts, existing && existing.equipmentId));
    var fTask = UI.field('Tarefa *', UI.inputText('task', existing && existing.task, { required: true, placeholder: 'Ex.: Inspeção visual e térmica do motor' }));
    var fType = UI.field('Periodicidade por *', UI.select('frequencyType', [
      { value: 'dias', label: 'Dias corridos' },
      { value: 'horas', label: 'Horas de operação' }
    ], existing ? existing.frequencyType : 'dias'));
    var fValue = UI.field('Intervalo *', UI.inputText('frequencyValue', existing ? existing.frequencyValue : 30, { type: 'number', min: 1, step: '1', required: true }));
    var fLast = UI.field('Última execução', UI.inputText('lastDone', existing ? existing.lastDone : U.todayISO(), { type: 'date' }));
    var fCheck = UI.field('Checklist (um item por linha) *', UI.inputArea('checklist', existing ? (existing.checklist || []).join('\n') : ''));
    [fEq, fTask, fType, fValue, fLast, fCheck].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions(existing ? 'Salvar alterações' : 'Criar plano', function () { MX.UI.closeModal(); }, function () {
      var d = {
        equipmentId: fEq.querySelector('select').value,
        task: U.sanitizeText(fTask.querySelector('input').value, 140),
        frequencyType: fType.querySelector('select').value,
        frequencyValue: fValue.querySelector('input').value,
        lastDone: fLast.querySelector('input').value || U.todayISO(),
        checklist: fCheck.querySelector('textarea').value.split('\n').map(function (s) { return U.sanitizeText(s, 120); }).filter(Boolean)
      };
      var v = V.validatePlan(d);
      if (!v.ok) {
        UI.setError(fEq, v.errors.equipmentId);
        UI.setError(fTask, v.errors.task);
        UI.setError(fType, v.errors.frequencyType);
        UI.setError(fValue, v.errors.frequencyValue);
        UI.setError(fCheck, v.errors.checklist);
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      d.frequencyValue = V.num(d.frequencyValue);
      var r;
      if (existing) {
        r = MX.Store.tx(function (dbx) {
          var p = dbx.plans.filter(function (x) { return x.id === existing.id; })[0];
          if (!p) throw new Error('Plano não encontrado.');
          Object.keys(d).forEach(function (k) { p[k] = d[k]; });
          p.nextDue = p.frequencyType === 'dias' ? U.addDaysISO(p.lastDone, p.frequencyValue) : null;
          return { entity: 'plans' };
        });
      } else {
        r = MX.Store.tx(function (dbx) {
          var id = U.nextId(dbx, 'PLAN');
          dbx.plans.push({
            id: id, demo: false,
            equipmentId: d.equipmentId, task: d.task,
            frequencyType: d.frequencyType, frequencyValue: d.frequencyValue,
            lastDone: d.lastDone,
            nextDue: d.frequencyType === 'dias' ? U.addDaysISO(d.lastDone, d.frequencyValue) : null,
            active: true, checklist: d.checklist, history: []
          });
          return { entity: 'plans' };
        });
      }
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast(existing ? 'Plano atualizado.' : 'Plano preventivo criado.');
      if (onDone) onDone();
    }));
  }

  /* Execução do plano com checklist → marca execução e gera registro */
  function run(db, p, refresh) {
    var m = UI.openModal({ title: 'Executar: ' + p.task, intro: 'Marque os itens do checklist e confirme a execução.' });
    var checks = [];
    (p.checklist || []).forEach(function (item) {
      var lab = document.createElement('label');
      lab.className = 'mx-check';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      var sp = document.createElement('span');
      sp.textContent = item;
      lab.appendChild(cb); lab.appendChild(sp);
      m.body.appendChild(lab);
      checks.push({ cb: cb, item: item });
    });
    var all = document.createElement('p');
    all.className = 'mx-muted';
    m.body.appendChild(all);
    function updateAll() {
      var done = checks.filter(function (c) { return c.cb.checked; }).length;
      all.textContent = done + ' de ' + checks.length + ' itens verificados.';
    }
    checks.forEach(function (c) { c.cb.addEventListener('change', updateAll); });
    updateAll();
    m.body.appendChild(UI.actions('Registrar execução', function () { MX.UI.closeModal(); }, function () {
      var done = checks.filter(function (c) { return c.cb.checked; }).length;
      if (done < checks.length) {
        UI.toast('O checklist precisa estar completo para registrar a execução.', 'erro');
        return;
      }
      var r = MX.Store.tx(function (dbx) {
        var px = dbx.plans.filter(function (x) { return x.id === p.id; })[0];
        if (!px) throw new Error('Plano não encontrado.');
        px.lastDone = U.todayISO();
        px.nextDue = px.frequencyType === 'dias' ? U.addDaysISO(px.lastDone, px.frequencyValue) : null;
        px.history = px.history || [];
        px.history.push({ at: U.nowISO(), text: 'Checklist executado integralmente (' + checks.length + ' itens).' });
        return { entity: 'plans' };
      });
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      var prev = p.frequencyType === 'dias' ? U.addDaysISO(U.todayISO(), Number(p.frequencyValue)) : null;
      UI.toast('Execução registrada.' + (prev ? ' Próxima prevista: ' + U.fmtDate(prev) + '.' : ''));
      refresh('preventivas');
    }));
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Manutenção preventiva';
    head.appendChild(h2);
    var btns = document.createElement('div');
    btns.className = 'mx-module-actions';
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Novo plano';
    novo.addEventListener('click', function () { form(db, null, function () { refresh('preventivas'); }); });
    btns.appendChild(novo);
    head.appendChild(btns);
    container.appendChild(head);

    var plans = db.plans.slice();
    if (!plans.length) {
      container.appendChild(UI.emptyState('Nenhum plano preventivo', 'Crie planos com periodicidade e checklist para o sistema gerar ordens.',
        db.equipment.length ? { label: '+ Novo plano', onClick: function () { form(db, null, function () { refresh('preventivas'); }); } }
          : { label: 'Cadastrar equipamento', onClick: function () { MX.Router.go('equipamentos'); } }));
      return;
    }

    /* painel de situação */
    var stats = { vencida: 0, proxima: 0, ok: 0, horas: 0 };
    plans.forEach(function (p) { stats[dueInfo(p).state]++; });
    var bar = document.createElement('div');
    bar.className = 'mx-statbar';
    [['Vencidas', stats.vencida, 'sev-alta'], ['Próximas de vencer (≤ 7 dias)', stats.proxima, 'sev-media'], ['Em dia', stats.ok, 'sev-baixa'], ['Por horas de operação', stats.horas, 'sev-info']].forEach(function (s) {
      var b = document.createElement('div');
      b.className = 'mx-statbox ' + s[2];
      var n = document.createElement('strong'); n.textContent = s[1];
      var l = document.createElement('span'); l.textContent = s[0];
      b.appendChild(n); b.appendChild(l);
      bar.appendChild(b);
    });
    container.appendChild(bar);

    var t = UI.table(['Plano', 'Equipamento', 'Periodicidade', 'Última execução', 'Situação', 'Ações']);
    plans.forEach(function (p) {
      var eq = db.equipment.filter(function (e) { return e.id === p.equipmentId; })[0];
      var info = dueInfo(p);
      var st;
      if (info.state === 'vencida') st = UI.chip('Vencida há ' + info.days + ' d', 'sev-alta');
      else if (info.state === 'proxima') st = UI.chip('Vence em ' + info.days + ' d', 'sev-media');
      else if (info.state === 'horas') st = UI.chip('Por horas de operação', 'sev-info');
      else st = UI.chip('Em dia', 'sev-baixa');
      var acts = document.createElement('div');
      acts.className = 'mx-row-actions';
      var run = UI.link('Executar', function () { run(db, p, refresh); });
      var gen = UI.link('Gerar OS', function () { generateOrder(db, p, refresh); });
      var edit = UI.link('Editar', function () { form(db, p, function () { refresh('preventivas'); }); });
      acts.appendChild(run); acts.appendChild(gen); acts.appendChild(edit);
      t.tbody.appendChild(UI.row([
        p.task,
        eq ? eq.code + ' · ' + eq.name : '—',
        p.frequencyType === 'dias' ? 'A cada ' + p.frequencyValue + ' dias' : 'A cada ' + p.frequencyValue + ' h de operação',
        U.fmtDate(p.lastDone),
        st,
        acts
      ]));
    });
    container.appendChild(t.wrap);
  }

  return { render: render, form: form, generateOrder: generateOrder, nextDue: nextDue, dueInfo: dueInfo, hasOpenOrder: hasOpenOrder };
})();
