/* MaintenX v0.3.0 — alerts.js
 * Central de alertas: recalculada a partir dos dados a cada mudança.
 * Alertas lidos ficam no histórico (lista separada), nunca duplicados. */
window.MX = window.MX || {};

MX.Alerts = (function () {
  'use strict';
  var U = MX.U;

  /* Categorias → fontes de dados */
  var CATEGORIES = {
    falha:    { label: 'Falhas críticas',      icon: '!' },
    osatraso: { label: 'Ordens atrasadas',     icon: '◷' },
    estoque:  { label: 'Estoque baixo',        icon: '□' },
    prevenc:  { label: 'Manutenções vencidas', icon: '◔' },
    eqindisp: { label: 'Equipamentos indisponíveis', icon: '⌁' },
    menya:    { label: 'Recomendações da Menya', icon: '✦' }
  };

  var RANK = { alta: 0, media: 1, baixa: 2, info: 3 };

  /* Constrói a lista viva de alertas a partir do banco */
  function compute(db) {
    var out = [], seen = {};
    function push(a) {
      if (seen[a.id]) return;
      seen[a.id] = true;
      out.push(a);
    }

    db.equipment.forEach(function (e) {
      if (e.state === 'indisponivel') {
        push({ id: 'eqindisp-' + e.id, cat: 'eqindisp', severity: 'alta', title: e.code + ' · ' + e.name, text: 'Equipamento indisponível.', link: 'equipamentos', linkId: e.id, at: e.updatedAt || null });
      }
    });

    MX.Metrics.lateOrders(db).forEach(function (o) {
      push({ id: 'osatraso-' + o.id, cat: 'osatraso', severity: 'alta', title: o.id + ' — ' + o.title, text: 'Fora do prazo' + (o.dueDate ? ' desde ' + U.fmtDate(o.dueDate) : '') + '.', link: 'ordens', linkId: o.id, at: o.dueDate });
    });

    db.parts.forEach(function (p) {
      if (Number(p.qty) <= Number(p.min)) {
        push({ id: 'estoque-' + p.id, cat: 'estoque', severity: Number(p.qty) === 0 ? 'alta' : 'media', title: p.name, text: 'Saldo ' + p.qty + ' ' + p.unit + ' · mínimo ' + p.min + ' ' + p.unit + '.', link: 'estoque', linkId: p.id, at: null });
      }
    });

    db.plans.filter(function (p) { return p.active; }).forEach(function (p) {
      var info = MX.Preventive ? MX.Preventive.dueInfo(db, p) : { state: 'ok', due: null };
      if (info.state === 'vencida') {
        var eq = db.equipment.filter(function (e) { return e.id === p.equipmentId; })[0];
        push({ id: 'prevenc-' + p.id, cat: 'prevenc', severity: 'media', title: p.task,
          text: (info.due ? 'Vencida em ' + U.fmtDate(info.due) : 'Vencida por horas de operação') +
            (eq ? ' · ' + eq.code : '') + '.', link: 'preventivas', linkId: p.id, at: info.due });
      }
    });

    MX.Menya.generate(db).forEach(function (r) {
      push({ id: 'menya-' + r.id, cat: 'menya', severity: r.severity === 'alta' ? 'alta' : r.severity, title: r.title, text: r.description, link: 'menya', linkId: r.id, at: null });
    });

    out.sort(function (a, b) {
      var d = RANK[a.severity] - RANK[b.severity];
      return d !== 0 ? d : String(b.at || '').localeCompare(String(a.at || ''));
    });
    return out;
  }

  /* Divide em ativos vs. lidos; lidos permanecem no histórico */
  function split(db, alerts) {
    var read = db.alertsRead || [];
    var active = [], hist = [];
    alerts.forEach(function (a) {
      if (read.indexOf(a.id) !== -1) hist.push(a); else active.push(a);
    });
    return { active: active, history: hist };
  }

  function markRead(id) {
    return MX.Store.tx(function (db) {
      if (db.alertsRead.indexOf(id) === -1) db.alertsRead.push(id);
      return { entity: 'alerts' };
    });
  }

  function markUnread(id) {
    return MX.Store.tx(function (db) {
      db.alertsRead = db.alertsRead.filter(function (x) { return x !== id; });
      return { entity: 'alerts' };
    });
  }

  function markAllRead(alerts) {
    return MX.Store.tx(function (db) {
      alerts.forEach(function (a) {
        if (db.alertsRead.indexOf(a.id) === -1) db.alertsRead.push(a.id);
      });
      return { entity: 'alerts' };
    });
  }

  return { CATEGORIES: CATEGORIES, compute: compute, split: split, markRead: markRead, markUnread: markUnread, markAllRead: markAllRead };
})();
