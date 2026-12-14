/* MaintenX v0.3.0 — core.js
 * Utilidades puras: constantes de domínio, formatação, datas, IDs, CSV, eventos.
 * Nenhuma função aqui toca o DOM. */
window.MX = window.MX || {};

MX.U = (function () {
  'use strict';

  var STATUS = {
    aberta:     { label: 'Aberta',            cls: 'st-aberta' },
    planejada:  { label: 'Planejada',         cls: 'st-planejada' },
    execucao:   { label: 'Em execução',       cls: 'st-execucao' },
    aguardando: { label: 'Aguardando peças',  cls: 'st-aguardando' },
    concluida:  { label: 'Concluída',         cls: 'st-concluida' },
    cancelada:  { label: 'Cancelada',         cls: 'st-cancelada' }
  };
  var PRIORITY = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
  var TYPE = { corretiva: 'Corretiva', preventiva: 'Preventiva', inspecao: 'Inspeção', melhoria: 'Melhoria' };
  var EQ_STATE = {
    operacional:  { label: 'Operacional',    cls: 'eq-operacional' },
    manutencao:   { label: 'Em manutenção',  cls: 'eq-manutencao' },
    indisponivel: { label: 'Indisponível',   cls: 'eq-indisponivel' },
    observacao:   { label: 'Em observação',  cls: 'eq-observacao' },
    desativado:   { label: 'Desativado',     cls: 'eq-desativado' }
  };
  var CRIT = { baixa: 'Baixa', media: 'Média', alta: 'Alta', critica: 'Crítica' };
  var AVAIL = { disponivel: 'Disponível', em_tarefa: 'Em tarefa', ferias: 'Férias', afastado: 'Afastado' };
  var SEV = { alta: 'Alta', media: 'Média', baixa: 'Baixa', info: 'Informativa' };

  /* Fluxo permitido de status das ordens */
  var FLOW = {
    aberta:     ['planejada', 'execucao', 'cancelada'],
    planejada:  ['execucao', 'aguardando', 'cancelada'],
    execucao:   ['aguardando', 'concluida', 'cancelada'],
    aguardando: ['execucao', 'concluida', 'cancelada'],
    concluida:  [],
    cancelada:  []
  };

  var RE_ACCENT = new RegExp('[\\u0300-\\u036f]', 'g');
  var RE_CTRL = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]', 'g');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* minúsculas + sem acentos, para busca e reconhecimento de intenções */
  function norm(s) {
    var v = String(s == null ? '' : s).toLowerCase();
    if (v.normalize) v = v.normalize('NFD');
    return v.replace(RE_ACCENT, '');
  }

  function pad(n, w) { var s = String(n); while (s.length < (w || 2)) s = '0' + s; return s; }

  function nowISO() { return new Date().toISOString(); }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function toDate(v) {
    if (!v) return null;
    var d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }

  /* ISO date ('YYYY-MM-DD') → Date em UTC (evita deslocamento de fuso) */
  function dateOnly(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    /* rejeita datas impossíveis (31/02 viraria 03/03 no rollover do Date) */
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return d;
  }

  function addDaysISO(iso, n) {
    var d = dateOnly(iso);
    if (!d) return null;
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function addMonthsISO(iso, n) {
    var d = dateOnly(iso);
    if (!d) return null;
    var day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    var last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  }

  function daysAgoISO(n) { return addDaysISO(todayISO(), -n); }

  /* nº de dias inteiros entre duas datas ISO (b − a) */
  function diffDays(a, b) {
    var da = dateOnly(a), db = dateOnly(b);
    if (!da || !db) return null;
    return Math.round((db - da) / 86400000);
  }

  function monthKey(iso) { return String(iso || '').slice(0, 7); }

  function currentMonthKey() { return todayISO().slice(0, 7); }

  var MONTHS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function fmtDate(iso) {
    var d = dateOnly(iso);
    if (!d) return '—';
    var fmt = 'br';
    try { fmt = MX.Store.get().settings.formatoData || 'br'; } catch (e) { fmt = 'br'; }
    if (fmt === 'iso') return String(iso).slice(0, 10);
    return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
  }

  function fmtDateTime(isoTs) {
    var d = toDate(isoTs);
    if (!d) return '—';
    return fmtDate(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtMoney(v) {
    var cur = 'BRL';
    try { cur = MX.Store.get().settings.moeda || 'BRL'; } catch (e) { /* fallback */ }
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    try {
      return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n);
    } catch (e) {
      return 'R$ ' + n.toFixed(2).replace('.', ',');
    }
  }

  function fmtNum(v, dec) {
    var n = Number(v);
    if (!isFinite(n)) return '—';
    return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: dec == null ? 1 : dec }).format(n);
  }

  function fmtHours(h) {
    if (h == null || !isFinite(h) || h < 0) return '—';
    var total = Math.round(h * 60);
    var d = Math.floor(total / 1440);
    var hh = Math.floor((total % 1440) / 60);
    var mm = total % 60;
    if (d > 0) return d + 'd ' + hh + 'h';
    if (hh > 0) return hh + 'h' + (mm ? ' ' + pad(mm) + 'min' : '');
    return mm + 'min';
  }

  function fmtMonth(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
    if (!m) return '—';
    return MONTHS_PT[(+m[2]) - 1] + '/' + m[1].slice(2);
  }

  /* IDs sequenciais por prefixo: OS-0001, EQ-0001… */
  var ID_LISTS = { OS: 'orders', EQ: 'equipment', TEC: 'technicians', PLAN: 'plans', PEC: 'parts', MOV: 'movements' };
  function nextId(db, prefix) {
    db.meta = db.meta || {};
    var seq = db.meta.seq = db.meta.seq || {};
    var n = Math.max(0, Math.floor(Number(seq[prefix]) || 0));
    /* nunca reutiliza um ID já existente, mesmo se seq vier zerado de um backup */
    var list = db[ID_LISTS[prefix]] || [];
    var re = new RegExp('^' + prefix + '-(\\d+)$');
    list.forEach(function (r) {
      var m = r && re.exec(String(r.id || ''));
      if (m) n = Math.max(n, +m[1]);
    });
    n += 1;
    seq[prefix] = n;
    return prefix + '-' + pad(n, 4);
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  /* remove caracteres de controle (mantém quebras de linha) e limita tamanho */
  function sanitizeText(v, maxLen) {
    if (v == null) return '';
    var s = String(v).replace(RE_CTRL, '').trim();
    return s.slice(0, maxLen || 500);
  }

  function debounce(fn, ms) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 200);
    };
  }

  /* ---- Exportação ---- */
  function download(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* CSV com prevenção de injeção de fórmulas (=, +, -, @, tab, CR no início) */
  function csvCell(v) {
    var s = (v == null) ? '' : String(v);
    if (typeof v === 'number' && isFinite(v)) s = String(v);
    /* fórmula mesmo com espaços à frente; número negativo puro continua número */
    if (/^\s*[=+@\t\r]/.test(s) || /^\s*-(?![0-9]+(?:[.,][0-9]+)?\s*$)/.test(s)) s = "'" + s;
    if (/[",;\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /* CSV delimitado por ';' com BOM (abre direto no Excel pt-BR) */
  function toCSV(headers, rows) {
    var out = [headers.map(csvCell).join(';')];
    for (var i = 0; i < rows.length; i++) out.push(rows[i].map(csvCell).join(';'));
    return '﻿' + out.join('\r\n');
  }

  /* ---- Barramento de eventos (reação a mudanças de dados) ---- */
  var listeners = {};
  function on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); return fn; }
  function off(evt, fn) {
    if (!listeners[evt]) return;
    listeners[evt] = listeners[evt].filter(function (f) { return f !== fn; });
  }
  function emit(evt, payload) {
    var list = (listeners[evt] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { list[i](payload); } catch (e) { /* isolamento: um listener não quebra os demais */ }
    }
  }

  /* Saudação por hora local */
  function greeting() {
    var h = new Date().getHours();
    if (h < 6) return 'Boa madrugada';
    if (h < 12) return 'Bom dia';
    if (h < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  function sevCls(s) { return 'sev-' + (s || 'info'); }

  return {
    STATUS: STATUS, PRIORITY: PRIORITY, TYPE: TYPE, EQ_STATE: EQ_STATE, CRIT: CRIT,
    AVAIL: AVAIL, SEV: SEV, FLOW: FLOW,
    esc: esc, norm: norm, pad: pad,
    nowISO: nowISO, todayISO: todayISO, toDate: toDate, dateOnly: dateOnly,
    addDaysISO: addDaysISO, addMonthsISO: addMonthsISO, daysAgoISO: daysAgoISO,
    diffDays: diffDays, monthKey: monthKey, currentMonthKey: currentMonthKey,
    fmtDate: fmtDate, fmtDateTime: fmtDateTime, fmtMoney: fmtMoney, fmtNum: fmtNum,
    fmtHours: fmtHours, fmtMonth: fmtMonth,
    nextId: nextId, clamp: clamp, sanitizeText: sanitizeText, debounce: debounce,
    download: download, csvCell: csvCell, toCSV: toCSV,
    on: on, off: off, emit: emit, greeting: greeting, sevCls: sevCls
  };
})();
