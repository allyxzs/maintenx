/* MaintenX v0.3.0 — menya.js
 * Menya é um motor local de análise operacional baseada em regras e
 * estatísticas descritivas. Não é modelo generativo, não usa rede e não
 * diagnostica equipamentos. Todas as recomendações carregam evidências,
 * regra, período e limitação. */
window.MX = window.MX || {};

MX.Menya = (function () {
  'use strict';
  var U = MX.U;
  var M = MX.Metrics;

  function settings(db) { return db.settings.tech || {}; }
  function eqName(db, id) {
    var e = db.equipment.filter(function (x) { return x.id === id; })[0];
    return e ? e.code + ' · ' + e.name : 'Equipamento não identificado';
  }
  function periodLabel(days) { return 'últimos ' + days + ' dias (' + U.fmtDate(U.daysAgoISO(days)) + ' a ' + U.fmtDate(U.todayISO()) + ')'; }
  function rec(id, title, description, severity, eqId, evidence, rule, action, period, limitation) {
    return { id: id, title: title, description: description, severity: severity,
      equipmentId: eqId || '', equipmentName: '', evidence: evidence || [], rule: rule,
      recommendation: action, period: period, limitation: limitation,
      generatedAt: U.nowISO() };
  }

  /* 1. 3+ falhas com título/descrição semelhante para o mesmo ativo em 45 dias */
  function recurringFailures(db) {
    var out = [], cfg = settings(db), threshold = Number(cfg.falhasRecorrentes || 3), days = Number(cfg.janelaFalhasDias || 45);
    var from = U.daysAgoISO(days), to = U.todayISO(), map = {};
    M.failures(db, from, to).forEach(function (o) {
      var key = o.equipmentId;
      var text = U.norm((o.title || '') + ' ' + (o.description || ''));
      /* agrupamento simples por palavras de causa; mantém transparente */
      var cause = text.indexOf('superaquec') >= 0 ? 'superaquecimento' :
        text.indexOf('vazamento') >= 0 ? 'vazamento' :
        text.indexOf('press') >= 0 ? 'pressão' : null;
      if (!cause) return; /* sem palavra-chave conhecida não agrupa: 3 falhas distintas não são recorrência */
      var group = key + '|' + cause;
      if (!map[group]) map[group] = { eq: key, cause: cause, orders: [] };
      map[group].orders.push(o);
    });
    Object.keys(map).forEach(function (k) {
      var g = map[k];
      if (g.orders.length >= threshold) {
        var evi = g.orders.map(function (o) { return o.id + ' — ' + U.fmtDate(o.completedAt || o.openedAt); });
        var r = rec('recurring-' + g.eq + '-' + g.cause, 'Falha recorrente: ' + g.cause,
          eqName(db, g.eq) + ' registrou ' + g.orders.length + ' ocorrências relacionadas a ' + g.cause + '.',
          'alta', g.eq, evi,
          '≥ ' + threshold + ' falhas agrupadas pela palavra-chave “' + g.cause + '” em ' + days + ' dias.',
          'Investigar causa-raiz, revisar o plano preventivo e programar uma inspeção técnica.', periodLabel(days),
          'Agrupamento por texto de OS; não representa diagnóstico ou previsão de falha.');
        r.equipmentName = eqName(db, g.eq); out.push(r);
      }
    });
    return out;
  }

  /* 2. Muitos chamados: quantidade acima do limite configurado */
  function excessiveMaintenance(db) {
    var out = [], cfg = settings(db), limit = Number(cfg.excessoManut || 8), from = U.daysAgoISO(180), to = U.todayISO();
    var map = {};
    db.orders.filter(function (o) { return o.type === 'corretiva' && o.status !== 'cancelada' && M.inPeriod(o.openedAt, from, to); }).forEach(function (o) {
      map[o.equipmentId] = (map[o.equipmentId] || 0) + 1;
    });
    Object.keys(map).forEach(function (id) {
      if (map[id] >= limit) {
        var r = rec('excessive-' + id, 'Frequência de manutenção acima do limite',
          eqName(db, id) + ' acumulou ' + map[id] + ' ordens corretivas no período.', 'media', id,
          [map[id] + ' OS corretivas abertas em 180 dias', 'Limite configurado: ' + limit],
          'Corretivas no período ≥ limite de excesso de manutenção.',
          'Revisar estratégia preventiva, disponibilidade de sobressalentes e causa-raiz.',
          'últimos 180 dias', 'A frequência sozinha não indica uma falha iminente.');
        r.equipmentName = eqName(db, id); out.push(r);
      }
    });
    return out;
  }

  /* 3. Aumento de custo: mês atual vs. média de meses anteriores */
  function risingCosts(db) {
    var cfg = settings(db), factor = Number(cfg.fatorCusto || 1.5), series = M.costSeriesByMonth(db, 4);
    if (series.length < 4) return [];
    var current = series[series.length - 1].cost;
    var prev = series.slice(0, 3).map(function (x) { return x.cost; });
    var avg = prev.reduce(function (a, b) { return a + b; }, 0) / prev.length;
    if (!avg || current < avg * factor) return [];
    return [rec('cost-rise-' + series[series.length - 1].key, 'Aumento de custos de manutenção',
      'O custo do mês atual está ' + (current / avg).toFixed(1) + '× acima da média dos três meses anteriores.', 'media', '',
      [U.fmtMonth(series[series.length - 1].key) + ': ' + U.fmtMoney(current), 'Média anterior: ' + U.fmtMoney(avg), 'Limite: ' + factor + '×'],
      'Custo atual ≥ média dos 3 meses anteriores × fator configurado.',
      'Abrir o relatório de custos e investigar concentração por equipamento, tipo e peça.',
      'últimos 4 meses', 'Comparação descritiva; não explica causalidade nem considera sazonalidade.')];
  }

  /* 4. Ordens atrasadas */
  function lateOrders(db) {
    var late = M.lateOrders(db), out = [];
    late.slice(0, 10).forEach(function (o) {
      var days = o.dueDate ? U.diffDays(o.dueDate, U.todayISO()) : U.diffDays(o.openedAt, U.todayISO()) - 7;
      out.push(rec('late-' + o.id, 'Ordem de serviço atrasada',
        o.id + ' está fora do prazo há ' + days + ' dia(s).', 'alta', o.equipmentId,
        [o.id, o.dueDate ? 'Prazo: ' + U.fmtDate(o.dueDate) : 'Sem prazo; aberta há ' + U.diffDays(o.openedAt, U.todayISO()) + ' dia(s)', 'Status: ' + (U.STATUS[o.status] ? U.STATUS[o.status].label : o.status)],
        'OS ativa com prazo anterior à data atual.',
        'Replanejar a ordem, confirmar recursos e registrar a justificativa da mudança.',
        'situação atual', 'Atraso não informa por si só a causa ou o risco operacional.'));
      out[out.length - 1].equipmentName = eqName(db, o.equipmentId);
    });
    return out;
  }

  /* 5. Equipamentos críticos */
  function criticalEquipment(db) {
    return db.equipment.filter(function (e) { return e.criticality === 'critica' && e.state !== 'desativado'; }).map(function (e) {
      var r = rec('critical-' + e.id, 'Equipamento de criticidade crítica',
        eqName(db, e.id) + ' está classificado como crítico e requer controle prioritário.', 'alta', e.id,
        ['Criticidade cadastrada: Crítica', 'Estado: ' + (U.EQ_STATE[e.state] ? U.EQ_STATE[e.state].label : e.state)],
        'Cadastro de criticidade = crítica.',
        'Manter plano preventivo vigente e revisar contingência operacional.', 'cadastro atual',
        'Criticidade é uma classificação cadastral; deve ser validada por engenharia e segurança.');
      r.equipmentName = eqName(db, e.id); return r;
    });
  }

  /* 6. Preventivas vencidas */
  function overduePreventive(db) {
    var out = [], today = U.todayISO();
    db.plans.filter(function (p) { return p.active; }).forEach(function (p) {
      var info = MX.Preventive ? MX.Preventive.dueInfo(db, p)
        : { state: 'ok', due: null, days: null, remainingHours: null };
      if (info.state === 'vencida') {
        var atraso = p.frequencyType === 'horas'
          ? U.fmtNum(Math.abs(info.remainingHours), 0) + ' h de operação além do intervalo'
          : info.days + ' dia(s)';
        var r = rec('prev-overdue-' + p.id, 'Manutenção preventiva vencida',
          p.task + ' está vencida há ' + atraso + '.', 'alta', p.equipmentId,
          [info.due ? 'Vencimento: ' + U.fmtDate(info.due) : 'Base: ' + U.fmtNum(p.lastDoneHours, 0) + ' h acumuladas',
           'Periodicidade: ' + p.frequencyValue + ' ' + p.frequencyType],
          p.frequencyType === 'horas'
            ? 'Horas acumuladas do equipamento desde a última execução ≥ intervalo do plano.'
            : 'Data de vencimento do plano anterior à data atual.',
          'Gerar uma OS preventiva e executar o checklist antes de encerrar.', 'situação atual',
          'A regra usa o último registro de execução e a periodicidade cadastrada.');
        r.equipmentName = eqName(db, p.equipmentId); out.push(r);
      }
    });
    return out;
  }

  /* 7. Estoque abaixo do mínimo */
  function lowStock(db) {
    var min = Number(settings(db).minEstoqueAlerta || 1);
    return db.parts.filter(function (p) { return Number(p.qty) <= Number(p.min) + min; }).map(function (p) {
      return rec('stock-' + p.id, 'Estoque abaixo do mínimo',
        p.name + ' tem ' + p.qty + ' ' + p.unit + '(s); mínimo cadastrado: ' + p.min + '.', 'media', '',
        ['Saldo: ' + p.qty + ' ' + p.unit, 'Mínimo: ' + p.min + ' ' + p.unit, 'Local: ' + (p.location || 'não informado')],
        'Quantidade disponível ≤ estoque mínimo + tolerância configurada (' + min + ').',
        'Abrir solicitação de compra e evitar consumo sem reposição planejada.', 'saldo atual',
        'Não considera pedidos de compra em trânsito.');
    });
  }

  function generate(db) {
    var all = [];
    all = all.concat(recurringFailures(db));
    all = all.concat(excessiveMaintenance(db));
    all = all.concat(risingCosts(db));
    all = all.concat(lateOrders(db));
    all = all.concat(criticalEquipment(db));
    all = all.concat(overduePreventive(db));
    all = all.concat(lowStock(db));
    var rank = { alta: 0, media: 1, baixa: 2, info: 3 };
    all.sort(function (a, b) { return rank[a.severity] - rank[b.severity]; });
    return all;
  }

  /* Resposta do assistente: palavras-chave → consulta local calculada */
  function ask(db, question) {
    var q = U.norm(question);
    var s = M.summary(db, U.daysAgoISO(30), U.todayISO());
    if (!q.trim()) return { text: 'Digite uma pergunta. Posso consultar OS, equipamentos, custos, estoque, preventivas e indicadores.', suggestions: suggestions() };
    if (q.indexOf('crit') >= 0 && (q.indexOf('equip') >= 0 || q.indexOf('maquin') >= 0)) {
      var ce = db.equipment.filter(function (e) { return e.criticality === 'critica'; });
      return ce.length ? { text: ce.map(function (e) { return e.code + ' · ' + e.name + ' (' + U.EQ_STATE[e.state].label + ')' }).join('\n'), data: ce } : { text: 'Nenhum equipamento está classificado como crítico.' };
    }
    if (q.indexOf('atras') >= 0 || (q.indexOf('venc') >= 0 && q.indexOf('ord') >= 0)) {
      return s.lateOrders.length ? { text: s.lateOrders.map(function (o) { return o.id + ' — ' + o.title + ' (prazo ' + U.fmtDate(o.dueDate) + ')' }).join('\n'), data: s.lateOrders } : { text: 'Não há ordens atrasadas.' };
    }
    if ((q.indexOf('mais') >= 0 || q.indexOf('maior') >= 0) && q.indexOf('falh') >= 0) {
      var top = s.topFailures[0];
      return top ? { text: top.name + ' apresenta mais falhas no período: ' + top.count + ' ocorrência(s).', data: top } : { text: 'Dados insuficientes para comparar falhas.' };
    }
    if (q.indexOf('gasto') >= 0 || q.indexOf('custo') >= 0) {
      return { text: 'Custo registrado nos últimos 30 dias: ' + U.fmtMoney(s.costs.total) + '.', data: s.costs };
    }
    if (q.indexOf('peca') >= 0 || q.indexOf('reposi') >= 0 || q.indexOf('estoque') >= 0) {
      var low = db.parts.filter(function (p) { return p.qty <= p.min; });
      return low.length ? { text: low.map(function (p) { return p.name + ': ' + p.qty + ' ' + p.unit + ' (mínimo ' + p.min + ')' }).join('\n'), data: low } : { text: 'Nenhuma peça está abaixo do estoque mínimo.' };
    }
    if ((q.indexOf('prevent') >= 0 || q.indexOf('plano') >= 0) && (q.indexOf('venc') >= 0 || q.indexOf('atras') >= 0)) {
      var pr = overduePreventive(db);
      return pr.length ? { text: pr.map(function (r) { return r.title + ' — ' + r.description }).join('\n'), data: pr } : { text: 'Não há manutenções preventivas vencidas.' };
    }
    if (q.indexOf('mttr') >= 0) return { text: s.mttr == null ? 'MTTR: Dados insuficientes. É preciso ter corretivas concluídas com duração registrada.' : 'MTTR atual (30 dias): ' + U.fmtHours(s.mttr) + '.', data: s.mttr };
    if (q.indexOf('mtbf') >= 0) return { text: s.mtbf == null ? 'MTBF: Dados insuficientes. É preciso ter falhas e leituras de horas de operação no período.' : 'MTBF atual (30 dias): ' + U.fmtHours(s.mtbf) + '.', data: s.mtbf };
    if (q.indexOf('recom') >= 0 || q.indexOf('menya') >= 0) {
      var rs = generate(db);
      return rs.length ? { text: rs.slice(0, 5).map(function (r) { return '[' + r.severity.toUpperCase() + '] ' + r.title + ': ' + r.description }).join('\n'), data: rs } : { text: 'Não encontrei recomendações com os limites atuais.' };
    }
    if (q.indexOf('ord') >= 0) return { text: 'Há ' + s.openCount + ' ordens abertas e ' + s.doneCount + ' concluídas no período.', data: s };
    return { text: 'Não reconheci essa pergunta. Posso ajudar com:', suggestions: suggestions() };
  }

  function suggestions() {
    return ['Quais equipamentos estão críticos?', 'Quais ordens estão atrasadas?', 'Qual equipamento apresenta mais falhas?', 'Quanto foi gasto com manutenção neste mês?', 'Quais peças precisam de reposição?', 'Quais manutenções preventivas estão vencidas?', 'Qual é o MTTR atual?', 'Mostre as principais recomendações.'];
  }

  return { generate: generate, ask: ask, suggestions: suggestions, recurringFailures: recurringFailures, overduePreventive: overduePreventive, lowStock: lowStock };
})();
