/* MaintenX v0.3.0 — validation.js
 * Validação de entradas e das entidades de domínio. Puro: sem DOM, sem Store. */
window.MX = window.MX || {};

MX.Valid = (function () {
  'use strict';

  var U = MX.U;

  function fail(errors, field, msg) {
    errors[field] = errors[field] || msg;
  }

  function req(v) { return v != null && String(v).trim() !== ''; }

  function isISODate(v) {
    if (!req(v)) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    return U.dateOnly(v) !== null;
  }

  function isNumber(v) { return typeof v === 'number' && isFinite(v); }

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v !== 'string') return NaN;
    var s = v.replace(/\s/g, '');
    if (!s) return NaN;
    /* pt-BR: 1.500,50 e 1.500 (milhar) e 2,5; também aceita 2.5 do input number.
       Hexadecimal, expoente e texto colado são rejeitados. */
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    else if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function oneOf(v, list) { return list.indexOf(v) !== -1; }

  /* Cada validador devolve {ok, errors:{campo: mensagem}} */
  function validateEquipment(d) {
    var e = {};
    if (!req(d.code)) fail(e, 'code', 'Informe o código patrimonial.');
    else if (String(d.code).length > 40) fail(e, 'code', 'Código com no máximo 40 caracteres.');
    if (!req(d.name)) fail(e, 'name', 'Informe o nome do equipamento.');
    else if (String(d.name).length > 120) fail(e, 'name', 'Nome com no máximo 120 caracteres.');
    if (!req(d.category)) fail(e, 'category', 'Informe a categoria.');
    if (!isISODate(d.installDate || '')) fail(e, 'installDate', 'Informe uma data de instalação válida.');
    var h = num(d.hours);
    if (!isFinite(h) || h < 0) fail(e, 'hours', 'Horas de operação devem ser um número maior ou igual a zero.');
    if (!oneOf(d.state, ['operacional', 'manutencao', 'indisponivel', 'observacao', 'desativado']))
      fail(e, 'state', 'Selecione um estado operacional válido.');
    if (!oneOf(d.criticality, ['baixa', 'media', 'alta', 'critica']))
      fail(e, 'criticality', 'Selecione uma criticidade válida.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  function validateTechnician(d) {
    var e = {};
    if (!req(d.name)) fail(e, 'name', 'Informe o nome do técnico.');
    else if (String(d.name).length > 120) fail(e, 'name', 'Nome com no máximo 120 caracteres.');
    if (!req(d.specialty)) fail(e, 'specialty', 'Informe a especialidade.');
    if (!oneOf(d.availability, ['disponivel', 'em_tarefa', 'ferias', 'afastado']))
      fail(e, 'availability', 'Selecione uma disponibilidade válida.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  function validateOrder(d) {
    var e = {};
    if (!req(d.title)) fail(e, 'title', 'Informe o título da ordem.');
    else if (String(d.title).length > 140) fail(e, 'title', 'Título com no máximo 140 caracteres.');
    if (!req(d.equipmentId)) fail(e, 'equipmentId', 'Associe a ordem a um equipamento.');
    if (!oneOf(d.type, ['corretiva', 'preventiva', 'inspecao', 'melhoria']))
      fail(e, 'type', 'Selecione um tipo de manutenção válido.');
    if (!oneOf(d.priority, ['baixa', 'media', 'alta', 'urgente']))
      fail(e, 'priority', 'Selecione uma prioridade válida.');
    if (!oneOf(d.status, ['aberta', 'planejada', 'execucao', 'aguardando', 'concluida', 'cancelada']))
      fail(e, 'status', 'Selecione um status válido.');
    if (!isISODate(d.openedAt || '')) fail(e, 'openedAt', 'Informe uma data de abertura válida.');
    if (req(d.dueDate) && !isISODate(d.dueDate)) fail(e, 'dueDate', 'Prazo inválido.');
    if (req(d.dueDate) && isISODate(d.openedAt) && U.diffDays(d.openedAt, d.dueDate) < 0)
      fail(e, 'dueDate', 'O prazo não pode ser anterior à abertura.');
    var ce = num(d.costEstimate), cr = num(d.costActual);
    if (d.costEstimate !== '' && d.costEstimate != null && (!isFinite(ce) || ce < 0))
      fail(e, 'costEstimate', 'Custo estimado deve ser um valor maior ou igual a zero.');
    if (d.costActual !== '' && d.costActual != null && (!isFinite(cr) || cr < 0))
      fail(e, 'costActual', 'Custo real deve ser um valor maior ou igual a zero.');
    var dur = d.durationHours != null && d.durationHours !== '' ? d.durationHours : d.laborHours;
    if (req(dur) && (!isFinite(num(dur)) || num(dur) < 0))
      fail(e, 'durationHours', 'Horas de execução devem ser um número maior ou igual a zero.');
    if (req(d.completedAt) && !isISODate(String(d.completedAt).slice(0, 10)))
      fail(e, 'completedAt', 'Data de conclusão inválida.');
    if (req(d.completedAt) && isISODate(d.openedAt) && U.diffDays(d.openedAt, String(d.completedAt).slice(0, 10)) < 0)
      fail(e, 'completedAt', 'A conclusão não pode ser anterior à abertura.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  function validatePart(d) {
    var e = {};
    if (!req(d.code)) fail(e, 'code', 'Informe o código da peça.');
    if (!req(d.name)) fail(e, 'name', 'Informe o nome da peça.');
    if (!req(d.unit)) fail(e, 'unit', 'Informe a unidade (un, m, kg…).');
    var q = num(d.qty), mn = num(d.min), p = num(d.unitPrice);
    if (!isFinite(q) || q < 0) fail(e, 'qty', 'Quantidade deve ser um número maior ou igual a zero.');
    if (!isFinite(mn) || mn < 0) fail(e, 'min', 'Estoque mínimo deve ser um número maior ou igual a zero.');
    if (!isFinite(p) || p < 0) fail(e, 'unitPrice', 'Preço unitário deve ser um valor maior ou igual a zero.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  function validatePlan(d) {
    var e = {};
    if (!req(d.equipmentId)) fail(e, 'equipmentId', 'Associe o plano a um equipamento.');
    if (!req(d.task)) fail(e, 'task', 'Informe a tarefa do plano.');
    if (!oneOf(d.frequencyType, ['dias', 'horas']))
      fail(e, 'frequencyType', 'Periodicidade deve ser em dias ou horas de operação.');
    var fv = num(d.frequencyValue);
    if (!isFinite(fv) || fv <= 0) fail(e, 'frequencyValue', 'Informe um intervalo maior que zero.');
    if (d.frequencyType === 'dias' && fv > 3650) fail(e, 'frequencyValue', 'Intervalo máximo de 3.650 dias.');
    if (d.frequencyType === 'horas' && fv > 1000000) fail(e, 'frequencyValue', 'Intervalo máximo de 1.000.000 de horas.');
    if (req(d.lastDone) && !isISODate(d.lastDone)) fail(e, 'lastDone', 'Data da última execução inválida.');
    if (!Array.isArray(d.checklist) || d.checklist.length === 0)
      fail(e, 'checklist', 'Inclua ao menos um item de checklist.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  function validateMovement(d) {
    var e = {};
    if (!req(d.partId)) fail(e, 'partId', 'Selecione a peça.');
    if (!oneOf(d.type, ['entrada', 'saida', 'ajuste'])) fail(e, 'type', 'Tipo de movimentação inválido.');
    var q = num(d.qty);
    if (!isFinite(q) || q <= 0) fail(e, 'qty', 'A quantidade deve ser maior que zero.');
    if (!req(d.reason)) fail(e, 'reason', 'Informe o motivo da movimentação.');
    return { ok: Object.keys(e).length === 0, errors: e };
  }

  /* Validação profunda do backup: registros, enums, números, datas e vínculos.
     Um backup adulterado não pode quebrar a interface nem inventar saldos. */
  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'Arquivo não é um JSON válido.' };
    if (parsed.app !== 'MaintenX' || parsed.kind !== 'backup')
      return { ok: false, error: 'Este arquivo não é um backup do MaintenX.' };
    if (parsed.schema !== 1 && parsed.schema !== 2)
      return { ok: false, error: 'Versão de backup incompatível (esperado esquema 1 ou 2).' };
    var d = parsed.data;
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'Backup sem bloco de dados.' };
    var arrays = ['equipment', 'technicians', 'orders', 'plans', 'parts', 'movements'];
    for (var i = 0; i < arrays.length; i++) {
      if (!Array.isArray(d[arrays[i]])) return { ok: false, error: 'Backup inválido: falta a lista "' + arrays[i] + '".' };
      if (d[arrays[i]].length > 5000) return { ok: false, error: 'Backup muito grande (> 5.000 registros em "' + arrays[i] + '").' };
    }
    if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings) ||
        !d.meta || typeof d.meta !== 'object' || Array.isArray(d.meta))
      return { ok: false, error: 'Backup inválido: faltam configurações ou metadados.' };
    function bad(msg) { return { ok: false, error: 'Backup inválido: ' + msg }; }
    function ids(list, nome) {
      var seen = {};
      for (var j = 0; j < list.length; j++) {
        var r = list[j];
        if (!r || typeof r !== 'object' || Array.isArray(r)) return nome + ' contém registro que não é um objeto.';
        if (!req(r.id) || typeof r.id !== 'string') return nome + ' contém registro sem id.';
        if (seen[r.id]) return nome + ' contém id duplicado "' + r.id + '".';
        seen[r.id] = true;
      }
      return null;
    }
    var idSets = {};
    for (var a = 0; a < arrays.length; a++) {
      var err = ids(d[arrays[a]], arrays[a]);
      if (err) return bad(err);
      idSets[arrays[a]] = {};
      d[arrays[a]].forEach(function (r) { idSets[arrays[a]][r.id] = true; });
    }
    function nonNeg(v) { return typeof v === 'number' && isFinite(v) && v >= 0; }
    for (var e1 = 0; e1 < d.equipment.length; e1++) {
      var eq = d.equipment[e1];
      if (!req(eq.code) || !req(eq.name) || !isISODate(eq.installDate || '') || !nonNeg(eq.hours) ||
          !oneOf(eq.state, ['operacional', 'manutencao', 'indisponivel', 'observacao', 'desativado']) ||
          !oneOf(eq.criticality, ['baixa', 'media', 'alta', 'critica']))
        return bad('equipamento "' + eq.id + '" com campos inválidos.');
    }
    for (var t1 = 0; t1 < d.technicians.length; t1++) {
      var tc = d.technicians[t1];
      if (!req(tc.name) || !oneOf(tc.availability, ['disponivel', 'em_tarefa', 'ferias', 'afastado']))
        return bad('técnico "' + tc.id + '" com campos inválidos.');
    }
    for (var o1 = 0; o1 < d.orders.length; o1++) {
      var o = d.orders[o1];
      if (!req(o.title) || !idSets.equipment[o.equipmentId] ||
          (o.technicianId && !idSets.technicians[o.technicianId]) ||
          (o.planId && !idSets.plans[o.planId]) ||
          !oneOf(o.type, ['corretiva', 'preventiva', 'inspecao', 'melhoria']) ||
          !oneOf(o.priority, ['baixa', 'media', 'alta', 'urgente']) ||
          !oneOf(o.status, ['aberta', 'planejada', 'execucao', 'aguardando', 'concluida', 'cancelada']) ||
          !isISODate(o.openedAt || '') ||
          (o.dueDate && !isISODate(o.dueDate)) ||
          (o.completedAt && !isISODate(String(o.completedAt).slice(0, 10))) ||
          !nonNeg(Number(o.costEstimate || 0)) || !nonNeg(Number(o.costActual || 0)) ||
          !nonNeg(Number(o.durationHours || 0)))
        return bad('ordem "' + o.id + '" com campos ou vínculos inválidos.');
    }
    for (var p1 = 0; p1 < d.plans.length; p1++) {
      var pl = d.plans[p1];
      if (!req(pl.task) || !idSets.equipment[pl.equipmentId] ||
          !oneOf(pl.frequencyType, ['dias', 'horas']) ||
          !(typeof pl.frequencyValue === 'number' && isFinite(pl.frequencyValue) && pl.frequencyValue > 0) ||
          (pl.lastDone && !isISODate(pl.lastDone)) ||
          (pl.lastDoneHours != null && !nonNeg(pl.lastDoneHours)) ||
          !Array.isArray(pl.checklist))
        return bad('plano "' + pl.id + '" com campos ou vínculos inválidos.');
    }
    for (var q1 = 0; q1 < d.parts.length; q1++) {
      var pt = d.parts[q1];
      if (!req(pt.code) || !req(pt.name) || !nonNeg(pt.qty) || !nonNeg(pt.min) || !nonNeg(pt.unitPrice))
        return bad('peça "' + pt.id + '" com campos inválidos.');
    }
    for (var m1 = 0; m1 < d.movements.length; m1++) {
      var mv = d.movements[m1];
      if (!idSets.parts[mv.partId] || (mv.orderId && !idSets.orders[mv.orderId]) ||
          !oneOf(mv.type, ['entrada', 'saida', 'ajuste']) ||
          !(typeof mv.qty === 'number' && isFinite(mv.qty) && mv.qty >= 0) ||
          (mv.date && !isISODate(mv.date)))
        return bad('movimentação "' + mv.id + '" com campos ou vínculos inválidos.');
    }
    if (d.counters != null) {
      if (typeof d.counters !== 'object' || Array.isArray(d.counters)) return bad('leituras de contador inválidas.');
      var ckeys = Object.keys(d.counters);
      for (var c = 0; c < ckeys.length; c++) {
        var reads = d.counters[ckeys[c]];
        if (!Array.isArray(reads) || reads.length > 5000) return bad('leituras do equipamento "' + ckeys[c] + '" inválidas.');
        for (var r1 = 0; r1 < reads.length; r1++) {
          if (!reads[r1] || !isISODate(reads[r1].date || '') || !(typeof reads[r1].hours === 'number' && isFinite(reads[r1].hours) && reads[r1].hours > 0))
            return bad('leitura de contador inválida em "' + ckeys[c] + '".');
        }
      }
    }
    ['alertsRead', 'menyaDismissed'].forEach(function (k) {
      if (d[k] != null && (!Array.isArray(d[k]) || d[k].length > 5000)) d[k] = [];
    });
    if (d.settings.tech != null && (typeof d.settings.tech !== 'object' || Array.isArray(d.settings.tech)))
      return bad('limites da Menya inválidos.');
    return { ok: true, data: d };
  }

  return {
    req: req, isISODate: isISODate, num: num, oneOf: oneOf,
    validateEquipment: validateEquipment, validateTechnician: validateTechnician,
    validateOrder: validateOrder, validatePart: validatePart,
    validatePlan: validatePlan, validateMovement: validateMovement,
    validateBackup: validateBackup
  };
})();
