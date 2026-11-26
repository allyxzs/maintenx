/* MaintenX v0.2.0 — validation.js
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
    if (typeof v === 'string' && v.trim() !== '') {
      /* aceita vírgula decimal (formato pt-BR) */
      var n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
      return isFinite(n) ? n : NaN;
    }
    return NaN;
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
    if (req(d.laborHours) && (!isFinite(num(d.laborHours)) || num(d.laborHours) < 0))
      fail(e, 'laborHours', 'Horas de mão de obra devem ser um número maior ou igual a zero.');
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

  /* Validação estrutural do arquivo de backup importado */
  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Arquivo não é um JSON válido.' };
    if (parsed.app !== 'MaintenX' || parsed.kind !== 'backup')
      return { ok: false, error: 'Este arquivo não é um backup do MaintenX.' };
    if (parsed.schema !== 1)
      return { ok: false, error: 'Versão de backup incompatível (esperado esquema 1).' };
    var d = parsed.data;
    if (!d || typeof d !== 'object') return { ok: false, error: 'Backup sem bloco de dados.' };
    var arrays = ['equipment', 'technicians', 'orders', 'plans', 'parts', 'movements'];
    for (var i = 0; i < arrays.length; i++) {
      if (!Array.isArray(d[arrays[i]])) return { ok: false, error: 'Backup inválido: falta a lista "' + arrays[i] + '".' };
      if (d[arrays[i]].length > 5000) return { ok: false, error: 'Backup muito grande (> 5.000 registros em "' + arrays[i] + '").' };
    }
    if (!d.settings || typeof d.settings !== 'object' || !d.meta || typeof d.meta !== 'object')
      return { ok: false, error: 'Backup inválido: faltam configurações ou metadados.' };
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
