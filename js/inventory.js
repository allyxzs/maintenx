/* MaintenX v0.3.0 — inventory.js
 * Estoque de peças: CRUD, entradas/saídas/ajustes com validação transacional,
 * consumo por OS, histórico e exportação CSV. Estoque negativo é impossível. */
window.MX = window.MX || {};

MX.Inventory = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid, UI = MX.UI;

  var state = { search: '', only: 'todas' };

  function filtered(db) {
    var q = U.norm(state.search);
    return db.parts.slice().sort(function (a, b) { return a.code.localeCompare(b.code); }).filter(function (p) {
      if (state.only === 'baixo' && !(Number(p.qty) <= Number(p.min))) return false;
      if (state.only === 'zerado' && Number(p.qty) !== 0) return false;
      if (q && U.norm([p.code, p.name, p.location].join(' ')).indexOf(q) === -1) return false;
      return true;
    });
  }

  /* Regra pura do saldo: devolve {before, after} ou lança erro.
     Ajuste define o saldo absoluto; saída nunca deixa negativo. */
  function applyMovement(part, type, qty) {
    var before = Number(part.qty);
    var after = before;
    if (type === 'entrada') after = before + qty;
    else if (type === 'saida') {
      if (qty > before) throw new Error('Saldo insuficiente: há apenas ' + before + ' ' + part.unit + ' em estoque.');
      after = before - qty;
    } else if (type === 'ajuste') after = qty;
    else throw new Error('Tipo de movimentação inválido.');
    if (!(after >= 0) || !isFinite(after)) throw new Error('A movimentação deixaria o estoque negativo.');
    return { before: before, after: after };
  }

  function form(db, existing, onDone) {
    var m = UI.openModal({
      title: existing ? 'Editar peça ' + existing.code : 'Nova peça',
      intro: existing ? 'Altere os dados cadastrais.' : 'Cadastre a peça com unidade, mínimo e preço.'
    });
    var fCode = UI.field('Código *', UI.inputText('code', existing && existing.code, { required: true, placeholder: 'Ex.: ROL-6205' }));
    var fName = UI.field('Nome *', UI.inputText('name', existing && existing.name, { required: true }));
    var fUnit = UI.field('Unidade *', UI.inputText('unit', existing ? existing.unit : 'un', { required: true, placeholder: 'un, m, kg, lt…' }));
    var fMin = UI.field('Estoque mínimo *', UI.inputText('min', existing ? existing.min : 0, { type: 'number', min: 0, step: '1', required: true }));
    var fQty = UI.field('Quantidade inicial *', UI.inputText('qty', existing ? existing.qty : 0, { type: 'number', min: 0, step: '1', required: true }));
    var fPrice = UI.field('Preço unitário *', UI.inputText('unitPrice', existing ? existing.unitPrice : 0, { type: 'number', min: 0, step: '0.01', required: true }));
    var fLoc = UI.field('Localização no almoxarifado', UI.inputText('location', existing && existing.location, { placeholder: 'Ex.: A1-03' }));
    [fCode, fName, fUnit, fMin, fQty, fPrice, fLoc].forEach(function (f) { m.body.appendChild(f); });
    m.body.appendChild(UI.actions(existing ? 'Salvar alterações' : 'Cadastrar', function () { MX.UI.closeModal(); }, function () {
      var d = {
        code: U.sanitizeText(fCode.querySelector('input').value, 40).toUpperCase(),
        name: U.sanitizeText(fName.querySelector('input').value, 120),
        unit: U.sanitizeText(fUnit.querySelector('input').value, 10),
        min: fMin.querySelector('input').value,
        qty: fQty.querySelector('input').value,
        unitPrice: fPrice.querySelector('input').value,
        location: U.sanitizeText(fLoc.querySelector('input').value, 40)
      };
      var v = V.validatePart(d);
      if (!v.ok) {
        ['code', 'name', 'unit', 'min', 'qty', 'unitPrice'].forEach(function (k) { UI.setError({ code: fCode, name: fName, unit: fUnit, min: fMin, qty: fQty, unitPrice: fPrice }[k], v.errors[k]); });
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      var dup = db.parts.some(function (p) { return p.code === d.code && (!existing || p.id !== existing.id); });
      if (dup) { UI.setError(fCode, 'Já existe uma peça com este código.'); return; }
      d.min = V.num(d.min); d.unitPrice = V.num(d.unitPrice);
      if (existing) {
        var newQty = V.num(d.qty);
        var diff = newQty - Number(existing.qty);
        var r = MX.Store.tx(function (dbx) {
          var p = dbx.parts.filter(function (x) { return x.id === existing.id; })[0];
          if (!p) throw new Error('Peça não encontrada.');
          if (newQty < 0) throw new Error('Quantidade não pode ser negativa.');
          Object.keys(d).forEach(function (k) {
            if (k !== 'qty') p[k] = d[k];
          });
          p.qty = newQty;
          if (diff !== 0) {
            dbx.movements.push({
              id: U.nextId(dbx, 'MOV'), demo: false,
              partId: p.id, type: 'ajuste', qty: Math.abs(diff),
              reason: 'Ajuste manual na edição da peça', orderId: '',
              date: U.todayISO(), unitPrice: p.unitPrice,
              totalCost: Math.round(Math.abs(diff) * p.unitPrice * 100) / 100,
              user: 'edição'
            });
          }
          return { entity: 'parts' };
        });
        if (!r.ok) { UI.toast(r.error, 'erro'); return; }
        MX.UI.closeModal();
        UI.toast('Peça atualizada.');
      } else {
        d.qty = V.num(d.qty);
        r = MX.Store.tx(function (dbx) {
          var id = U.nextId(dbx, 'PEC');
          dbx.parts.push(Object.assign({ id: id, demo: false, maker: '', notes: '' }, d));
          if (d.qty > 0) {
            dbx.movements.push({
              id: U.nextId(dbx, 'MOV'), demo: false,
              partId: id, type: 'entrada', qty: d.qty,
              reason: 'Cadastro inicial', orderId: '',
              date: U.todayISO(), unitPrice: d.unitPrice,
              totalCost: Math.round(d.qty * d.unitPrice * 100) / 100,
              user: 'cadastro'
            });
          }
          return { entity: 'parts' };
        });
        if (!r.ok) { UI.toast(r.error, 'erro'); return; }
        MX.UI.closeModal();
        UI.toast('Peça ' + d.code + ' cadastrada.');
      }
      if (onDone) onDone();
    }));
  }

  /* Entrada / saída / ajuste */
  function movementForm(db, part, onDone) {
    var m = UI.openModal({ title: 'Movimentar: ' + part.name, intro: 'Entradas aumentam o saldo; saídas diminuem. O saldo nunca fica negativo.' });
    var fType = UI.field('Tipo *', UI.select('type', [
      { value: 'entrada', label: 'Entrada' },
      { value: 'saida', label: 'Saída' },
      { value: 'ajuste', label: 'Ajuste (define o saldo)' }
    ], 'saida'));
    var fQty = UI.field('Quantidade *', UI.inputText('qty', '', { type: 'number', min: 0.01, step: '0.01', required: true }));
    var fReason = UI.field('Motivo *', UI.inputText('reason', '', { required: true, placeholder: 'Ex.: Consumo na OS-0003 / Compra' }));
    var orderOpts = [{ value: '', label: 'Sem vínculo' }].concat(
      db.orders.filter(function (o) { return ['aberta', 'planejada', 'execucao', 'aguardando'].indexOf(o.status) !== -1; })
        .map(function (o) { return { value: o.id, label: o.id + ' — ' + o.title }; })
    );
    var fOrder = UI.field('Vincular à ordem de serviço', UI.select('orderId', orderOpts, ''));
    [fType, fQty, fReason, fOrder].forEach(function (f) { m.body.appendChild(f); });
    var saldo = document.createElement('p');
    saldo.className = 'mx-muted';
    saldo.textContent = 'Saldo atual: ' + part.qty + ' ' + part.unit + '.';
    m.body.appendChild(saldo);
    m.body.appendChild(UI.actions('Registrar movimentação', function () { MX.UI.closeModal(); }, function () {
      var d = {
        partId: part.id,
        type: fType.querySelector('select').value,
        qty: fQty.querySelector('input').value,
        reason: U.sanitizeText(fReason.querySelector('input').value, 160),
        orderId: fOrder.querySelector('select').value
      };
      var v = V.validateMovement(d);
      if (!v.ok) {
        UI.setError(fType, v.errors.type);
        UI.setError(fQty, v.errors.qty);
        UI.setError(fReason, v.errors.reason);
        UI.toast('Verifique os campos destacados.', 'erro');
        return;
      }
      var qty = V.num(d.qty);
      var r = MX.Store.tx(function (dbx) {
        var p = dbx.parts.filter(function (x) { return x.id === part.id; })[0];
        if (!p) throw new Error('Peça não encontrada.');
        var mv = applyMovement(p, d.type, qty);
        var before = mv.before, after = mv.after;
        p.qty = after;
        var unitPrice = Number(p.unitPrice) || 0;
        var absQty = Math.abs(after - before);
        dbx.movements.push({
          id: U.nextId(dbx, 'MOV'), demo: false,
          partId: p.id, type: d.type,
          qty: d.type === 'ajuste' ? absQty : qty,
          reason: d.reason, orderId: d.orderId,
          date: U.todayISO(), unitPrice: unitPrice,
          totalCost: Math.round(Math.abs(d.type === 'ajuste' ? (after - before) : qty) * unitPrice * 100) / 100,
          user: 'estoque'
        });
        return { entity: 'movements' };
      });
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast('Movimentação registrada.');
      if (onDone) onDone();
    }));
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Estoque de peças';
    head.appendChild(h2);
    var btns = document.createElement('div');
    btns.className = 'mx-module-actions';
    var csv = document.createElement('button');
    csv.className = 'mx-btn mx-btn-ghost';
    csv.textContent = 'Exportar CSV';
    csv.addEventListener('click', function () {
      var items = filtered(db);
      var headers = ['Código', 'Nome', 'Unidade', 'Saldo', 'Mínimo', 'Preço unitário', 'Localização'];
      var rows = items.map(function (p) { return [p.code, p.name, p.unit, p.qty, p.min, p.unitPrice, p.location || '']; });
      var ok = U.download('maintenx-estoque.csv', U.toCSV(headers, rows), 'text/csv');
      UI.toast(ok ? 'CSV exportado.' : 'Não foi possível exportar.', ok ? 'ok' : 'erro');
    });
    btns.appendChild(csv);
    var imp = document.createElement('button');
    imp.className = 'mx-btn mx-btn-ghost';
    imp.textContent = 'Importar CSV';
    imp.addEventListener('click', function () { MX.Importer.dialog('pecas', refresh); });
    btns.appendChild(imp);
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Nova peça';
    novo.addEventListener('click', function () { form(db, null, function () { refresh('estoque'); }); });
    btns.appendChild(novo);
    head.appendChild(btns);
    container.appendChild(head);

    var filters = document.createElement('div');
    filters.className = 'mx-filters';
    var search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Pesquisar peça, código, local…';
    search.value = state.search;
    search.className = 'mx-search';
    search.setAttribute('aria-label', 'Pesquisar peças');
    search.addEventListener('input', U.debounce(function () { state.search = search.value; refresh('estoque'); }, 250));
    filters.appendChild(search);
    var lab = document.createElement('label');
    lab.className = 'mx-filter';
    var sp = document.createElement('span'); sp.textContent = 'Situação';
    var sel = document.createElement('select');
    [['todas', 'Todas'], ['baixo', 'Abaixo do mínimo'], ['zerado', 'Zeradas']].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (state.only === o[0]) op.selected = true;
      sel.appendChild(op);
    });
    sel.addEventListener('change', function () { state.only = sel.value; refresh('estoque'); });
    lab.appendChild(sp); lab.appendChild(sel);
    filters.appendChild(lab);
    container.appendChild(filters);

    var items = filtered(db);
    if (!items.length) {
      container.appendChild(UI.emptyState('Nenhuma peça encontrada', 'Cadastre peças para controlar entradas, saídas e consumo por OS.', null));
      return;
    }

    var t = UI.table(['Código', 'Peça', 'Saldo', 'Mínimo', 'Preço', 'Local', 'Ações']);
    items.forEach(function (p) {
      var low = Number(p.qty) <= Number(p.min);
      var saldo = document.createElement('span');
      saldo.textContent = U.fmtNum(p.qty, 2) + ' ' + p.unit + (low ? ' ⚠' : '');
      if (low) UI.tip(saldo, 'Estoque no mínimo ou abaixo');
      var acts = document.createElement('div');
      acts.className = 'mx-row-actions';
      var mov = UI.link('Movimentar', function () { movementForm(db, p, function () { refresh('estoque'); }); });
      var edit = UI.link('Editar', function () { form(db, p, function () { refresh('estoque'); }); });
      var hist = UI.link('Histórico', function () { history(db, p); });
      var del = UI.link('Excluir', function () {
        var used = (db.movements || []).some(function (m) { return m.partId === p.id; });
        if (used) { UI.toast('Exclusão bloqueada: existem movimentações registradas para esta peça.', 'erro'); return; }
        UI.confirm({
          title: 'Excluir ' + p.code + '?',
          message: 'A peça não tem movimentações e será removida permanentemente.',
          confirmLabel: 'Excluir', danger: true,
          onConfirm: function () {
            var r = MX.Store.tx(function (dbx) {
              dbx.parts = dbx.parts.filter(function (x) { return x.id !== p.id; });
              return { entity: 'parts' };
            });
            if (!r.ok) { UI.toast(r.error, 'erro'); return; }
            UI.toast('Peça excluída.');
            refresh('estoque');
          }
        });
      });
      acts.appendChild(mov); acts.appendChild(edit); acts.appendChild(hist); acts.appendChild(del);
      t.tbody.appendChild(UI.row([p.code, p.name, saldo, U.fmtNum(p.min, 0) + ' ' + p.unit, U.fmtMoney(p.unitPrice), p.location || '—', acts]));
    });
    container.appendChild(t.wrap);
  }

  function history(db, p) {
    var movs = (db.movements || []).filter(function (m) { return m.partId === p.id; }).slice(-30).reverse();
    var m = UI.openModal({ title: 'Histórico: ' + p.name });
    if (!movs.length) {
      var e = document.createElement('p');
      e.className = 'mx-muted';
      e.textContent = 'Nenhuma movimentação registrada.';
      m.body.appendChild(e);
      return;
    }
    var t = UI.table(['Data', 'Tipo', 'Qtd', 'Motivo', 'OS', 'Custo']);
    movs.forEach(function (mv) {
      t.tbody.appendChild(UI.row([
        U.fmtDate(mv.date),
        mv.type,
        U.fmtNum(mv.qty, 2) + ' ' + p.unit,
        mv.reason,
        mv.orderId || '—',
        U.fmtMoney(mv.totalCost || 0)
      ]));
    });
    m.body.appendChild(t.wrap);
  }

  return { render: render, form: form, movementForm: movementForm, filtered: filtered, applyMovement: applyMovement };
})();
