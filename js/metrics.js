/* MaintenX v0.3.0 — metrics.js
 * Motor de indicadores. Puro: recebe listas, devolve números.
 *
 * Fórmulas (documentadas também no README):
 *   MTTR  = Σ tempo de reparo (h) / nº de reparos concluídos (corretivas concluídas com duração registrada)
 *   MTBF  = Σ horas de operação no período / nº de falhas no período
 *   Disponibilidade = MTBF / (MTBF + MTTR) × 100
 *   Taxa preventiva = preventivas concluídas / total de ordens concluídas × 100
 *
 * "Dados insuficientes": os cálculos devolvem null quando faltam dados,
 * e a interface exibe isso explicitamente em vez de inventar números. */
window.MX = window.MX || {};

MX.Metrics = (function () {
  'use strict';

  var U = MX.U;

  /* Ordens concluídas (reparos) dentro do período, com duração > 0 */
  function repairs(db, from, to) {
    return db.orders.filter(function (o) {
      if (o.status !== 'concluida' || o.type !== 'corretiva') return false;
      if (!o.completedAt) return false;
      var d = U.dateOnly(o.completedAt.slice(0, 10));
      if (!d) return false;
      if (from && U.dateOnly(from) && d < U.dateOnly(from)) return false;
      if (to && U.dateOnly(to) && d > U.dateOnly(to)) return false;
      return o.durationHours != null && o.durationHours > 0;
    });
  }

  function inPeriod(iso, from, to) {
    if (!iso) return false;
    var d = U.dateOnly(String(iso).slice(0, 10));
    if (!d) return false;
    if (from && U.dateOnly(from) && d < U.dateOnly(from)) return false;
    if (to && U.dateOnly(to) && d > U.dateOnly(to)) return false;
    return true;
  }

  /* MTTR em horas; null = dados insuficientes */
  function mttr(db, from, to) {
    var r = repairs(db, from, to);
    if (!r.length) return null;
    var sum = 0;
    for (var i = 0; i < r.length; i++) sum += r[i].durationHours;
    return sum / r.length;
  }

  /* Falhas = corretivas concluídas no período (independe de duração registrada) */
  function failures(db, from, to) {
    return db.orders.filter(function (o) {
      return o.type === 'corretiva' && o.status === 'concluida' &&
        inPeriod(o.completedAt || o.openedAt, from, to);
    });
  }

  /* Horas de operação no período: soma das leituras de contadores dentro do intervalo.
     Sem leituras de contador, não há base para MTBF → null. */
  function operatingHours(db, from, to) {
    var total = 0, any = false;
    db.counters = db.counters || {};
    Object.keys(db.counters).forEach(function (eqId) {
      (db.counters[eqId] || []).forEach(function (rd) {
        if (inPeriod(rd.date, from, to) && isFinite(rd.hours) && rd.hours > 0) {
          total += rd.hours;
          any = true;
        }
      });
    });
    return any ? total : null;
  }

  function mtbf(db, from, to) {
    var f = failures(db, from, to).length;
    var h = operatingHours(db, from, to);
    if (!f || h == null || h <= 0) return null;
    return h / f;
  }

  /* Disponibilidade (%) sobre o período; null quando MTBF ou MTTR indisponíveis */
  function availability(db, from, to) {
    var m = mtbf(db, from, to);
    var r = mttr(db, from, to);
    if (m == null || r == null || (m + r) === 0) return null;
    return (m / (m + r)) * 100;
  }

  /* Taxa de preventivas sobre concluídas (%); null sem concluídas */
  function preventiveRate(db, from, to) {
    var done = db.orders.filter(function (o) {
      return o.status === 'concluida' && inPeriod(o.completedAt || o.openedAt, from, to);
    });
    if (!done.length) return null;
    var prev = done.filter(function (o) { return o.type === 'preventiva'; }).length;
    return (prev / done.length) * 100;
  }

  function openOrders(db) {
    return db.orders.filter(function (o) {
      return ['aberta', 'planejada', 'execucao', 'aguardando'].indexOf(o.status) !== -1;
    });
  }

  function doneOrders(db, from, to) {
    return db.orders.filter(function (o) {
      return o.status === 'concluida' && inPeriod(o.completedAt || o.openedAt, from, to);
    });
  }

  /* Atrasadas: abertas com prazo vencido (ou sem prazo e abertas há > 7 dias) */
  function lateOrders(db, today) {
    var t = today || U.todayISO();
    return db.orders.filter(function (o) {
      if (['concluida', 'cancelada'].indexOf(o.status) !== -1) return false;
      if (o.dueDate) return U.diffDays(o.dueDate, t) > 0;
      return U.diffDays(o.openedAt, t) > 7;
    });
  }

  /* Custo do período = ordens (real das concluídas; estimado das ainda
     abertas — concluída com real 0 é "sem custo", não vira estimativa)
     + peças consumidas em saídas vinculadas a OS não cancelada. */
  function costs(db, from, to) {
    var base = 0, parts = 0;
    var cancelled = {};
    db.orders.forEach(function (o) {
      if (o.status === 'cancelada') { cancelled[o.id] = true; return; }
      var when = (o.status === 'concluida' && o.completedAt) ? o.completedAt.slice(0, 10) : o.openedAt;
      if (!inPeriod(when, from, to)) return;
      var c = o.status === 'concluida' ? Number(o.costActual || 0) : Number(o.costEstimate || 0);
      if (isFinite(c) && c > 0) base += c;
    });
    (db.movements || []).forEach(function (m) {
      if (m.type !== 'saida' || !m.orderId || cancelled[m.orderId]) return;
      if (inPeriod(m.date, from, to) && isFinite(m.totalCost) && m.totalCost > 0) parts += m.totalCost;
    });
    return { total: base + parts, partsCost: parts, laborCost: base };
  }

  /* Série diária de disponibilidade simulada por defeitos/leituras —
     na prática, o dashboard usa a série de falhas por mês e custos por mês. */
  function failureSeriesByMonth(db, months) {
    var out = [], i, key;
    var t = U.todayISO();
    var base = U.dateOnly(t);
    base.setUTCDate(1);
    for (i = months - 1; i >= 0; i--) {
      var d = new Date(base.getTime());
      d.setUTCMonth(d.getUTCMonth() - i);
      key = d.toISOString().slice(0, 7);
      var from = key + '-01';
      var to = key + '-31';
      out.push({ key: key, label: U.fmtMonth(key), failures: failures(db, from, to).length });
    }
    return out;
  }

  function costSeriesByMonth(db, months) {
    var out = [];
    var base = U.dateOnly(U.todayISO());
    base.setUTCDate(1);
    for (var i = months - 1; i >= 0; i--) {
      var d = new Date(base.getTime());
      d.setUTCMonth(d.getUTCMonth() - i);
      var key = d.toISOString().slice(0, 7);
      var c = costs(db, key + '-01', key + '-31');
      out.push({ key: key, label: U.fmtMonth(key), cost: c.total });
    }
    return out;
  }

  /* Falhas por equipamento (top N) no período */
  function failuresByEquipment(db, from, to, top) {
    var map = {};
    failures(db, from, to).forEach(function (o) {
      map[o.equipmentId] = (map[o.equipmentId] || 0) + 1;
    });
    return Object.keys(map).map(function (id) {
      var eq = db.equipment.filter(function (e) { return e.id === id; })[0];
      return { id: id, name: eq ? eq.code + ' · ' + eq.name : id, count: map[id] };
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, top || 5);
  }

  /* Ordens por prioridade (apenas abertas/ativas) */
  function ordersByPriority(db) {
    var map = { baixa: 0, media: 0, alta: 0, urgente: 0 };
    openOrders(db).forEach(function (o) {
      if (map[o.priority] != null) map[o.priority]++;
    });
    return map;
  }

  /* Resumo agregado do dashboard */
  function summary(db, from, to) {
    var late = lateOrders(db);
    var open = openOrders(db);
    return {
      availability: availability(db, from, to),
      mttr: mttr(db, from, to),
      mtbf: mtbf(db, from, to),
      openCount: open.length,
      doneCount: doneOrders(db, from, to).length,
      lateCount: late.length,
      lateOrders: late,
      criticalEquipment: db.equipment.filter(function (e) {
        return e.criticality === 'critica' && e.state !== 'desativado';
      }),
      costs: costs(db, from, to),
      preventiveRate: preventiveRate(db, from, to),
      byPriority: ordersByPriority(db),
      failureSeries: failureSeriesByMonth(db, 6),
      costSeries: costSeriesByMonth(db, 6),
      topFailures: failuresByEquipment(db, from, to, 5)
    };
  }

  return {
    mttr: mttr, mtbf: mtbf, availability: availability,
    preventiveRate: preventiveRate, failures: failures, failuresByEquipment: failuresByEquipment,
    openOrders: openOrders, doneOrders: doneOrders, lateOrders: lateOrders,
    costs: costs, ordersByPriority: ordersByPriority, summary: summary,
    operatingHours: operatingHours, inPeriod: inPeriod,
    failureSeriesByMonth: failureSeriesByMonth, costSeriesByMonth: costSeriesByMonth
  };
})();
