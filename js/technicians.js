/* MaintenX v0.2.0 — technicians.js
 * Equipe técnica: cadastro, disponibilidade, carga de trabalho e
 * indicadores individuais calculados a partir das ordens. */
window.MX = window.MX || {};

MX.Technicians = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid, UI = MX.UI;

  var state = { search: '' };

  function filtered(db) {
    var q = U.norm(state.search);
    return db.technicians.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).filter(function (t) {
      if (q && U.norm([t.name, t.specialty].join(' ')).indexOf(q) === -1) return false;
      return true;
    });
  }

  function stats(db, tecId) {
    var mine = db.orders.filter(function (o) { return o.technicianId === tecId; });
    var open = mine.filter(function (o) { return ['aberta', 'planejada', 'execucao', 'aguardando'].indexOf(o.status) !== -1; });
    var done = mine.filter(function (o) { return o.status === 'concluida'; });
    var hours = 0, anyDur = false;
    done.forEach(function (o) {
      var d = Number(o.durationHours || 0);
      if (d > 0) { hours += d; anyDur = true; }
    });
    var avg = null;
    if (done.length && anyDur) {
      var withDur = done.filter(function (o) { return Number(o.durationHours || 0) > 0; });
      avg = hours / withDur.length;
    }
    return { assigned: mine.length, open: open.length, done: done.length, hours: hours, avgRepair: avg };
  }

  function form(db, existing, onDone) {
    var m = UI.openModal({
      title: existing ? 'Editar técnico' : 'Novo técnico',
      intro: existing ? 'Altere os dados do profissional.' : 'O técnico é um perfil local de gestão de tarefas — não é uma conta com senha.'
    });
    var fName = UI.field('Nome *', UI.inputText('name', existing && existing.name, { required: true }));
    var fSpec = UI.field('Especialidade *', UI.inputText('specialty', existing && existing.specialty, { required: true, placeholder: 'Ex.: Mecânica industrial' }));
    var fAvail = UI.field('Disponibilidade *', UI.select('availability', Object.keys(U.AVAIL).map(function (k) { return { value: k, label: U.AVAIL[k] }; }), existing ? existing.availability : 'disponivel'));
    var fPhone = UI.field('Contato (opcional)', UI.inputText('phone', existing && existing.phone));
    [fName, fSpec, fAvail, fPhone].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions(existing ? 'Salvar alterações' : 'Cadastrar', function () { MX.UI.closeModal(); }, function () {
      var d = {
        name: U.sanitizeText(fName.querySelector('input').value, 120),
        specialty: U.sanitizeText(fSpec.querySelector('input').value, 80),
        availability: fAvail.querySelector('select').value,
        phone: U.sanitizeText(fPhone.querySelector('input').value, 40)
      };
      var v = V.validateTechnician(d);
      if (!v.ok) {
        UI.setError(fName, v.errors.name);
        UI.setError(fSpec, v.errors.specialty);
        UI.setError(fAvail, v.errors.availability);
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      var r;
      if (existing) {
        r = MX.Store.tx(function (dbx) {
          var t = dbx.technicians.filter(function (x) { return x.id === existing.id; })[0];
          if (!t) throw new Error('Técnico não encontrado.');
          Object.keys(d).forEach(function (k) { t[k] = d[k]; });
          return { entity: 'technicians' };
        });
      } else {
        r = MX.Store.tx(function (dbx) {
          var id = U.nextId(dbx, 'TEC');
          dbx.technicians.push(Object.assign({ id: id, demo: false, notes: '' }, d));
          return { entity: 'technicians' };
        });
      }
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast(existing ? 'Técnico atualizado.' : 'Técnico cadastrado.');
      if (onDone) onDone();
    }));
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Equipe técnica';
    head.appendChild(h2);
    var btns = document.createElement('div');
    btns.className = 'mx-module-actions';
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Novo técnico';
    novo.addEventListener('click', function () { form(db, null, function () { refresh('equipe'); }); });
    btns.appendChild(novo);
    head.appendChild(btns);
    container.appendChild(head);

    if (!db.technicians.length) {
      container.appendChild(UI.emptyState('Nenhum técnico cadastrado',
        'Cadastre a equipe para atribuir ordens e acompanhar carga de trabalho.',
        { label: '+ Novo técnico', onClick: function () { form(db, null, function () { refresh('equipe'); }); } }));
      return;
    }

    var t = UI.table(['Técnico', 'Especialidade', 'Disponibilidade', 'Atribuídas', 'Em aberto', 'Concluídas', 'Horas totais', 'MTTR próprio', 'Ações']);
    filtered(db).forEach(function (tc) {
      var s = stats(db, tc.id);
      var acts = document.createElement('div');
      acts.className = 'mx-row-actions';
      var edit = UI.link('Editar', function () { form(db, tc, function () { refresh('equipe'); }); });
      var del = UI.link('Excluir', function () {
        if (db.orders.some(function (o) { return o.technicianId === tc.id; })) {
          UI.toast('Exclusão bloqueada: existem ordens atribuídas a este técnico. Remova a atribuição nas ordens primeiro.', 'erro');
          return;
        }
        UI.confirm({
          title: 'Excluir ' + tc.name + '?',
          message: 'O técnico não tem ordens vinculadas e será removido permanentemente.',
          confirmLabel: 'Excluir', danger: true,
          onConfirm: function () {
            var r = MX.Store.tx(function (dbx) {
              dbx.technicians = dbx.technicians.filter(function (x) { return x.id !== tc.id; });
              return { entity: 'technicians' };
            });
            if (!r.ok) { UI.toast(r.error, 'erro'); return; }
            UI.toast('Técnico excluído.');
            refresh('equipe');
          }
        });
      });
      acts.appendChild(edit); acts.appendChild(del);
      t.tbody.appendChild(UI.row([
        tc.name, tc.specialty,
        UI.chip(U.AVAIL[tc.availability] || tc.availability, 'av-' + tc.availability),
        s.assigned, s.open, s.done,
        s.hours ? U.fmtHours(s.hours) : '—',
        s.avgRepair == null ? 'Dados insuficientes' : U.fmtHours(s.avgRepair),
        acts
      ]));
    });
    container.appendChild(t.wrap);

    var note = document.createElement('p');
    note.className = 'mx-footnote';
    note.textContent = '“MTTR próprio” é a média de duração das ordens concluídas do técnico com duração registrada — um indicador descritivo, não uma avaliação de desempenho individual.';
    container.appendChild(note);
  }

  return { render: render, form: form, filtered: filtered, stats: stats };
})();
