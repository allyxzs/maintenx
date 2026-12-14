/* MaintenX v0.3.0 — seed.js
 * Dados demonstrativos (sempre marcados com demo: true).
 * São carregados apenas por escolha do usuário na primeira execução
 * ou em Configurações → Restaurar demonstração. Nunca recriados
 * automaticamente após remoção. */
window.MX = window.MX || {};

MX.Seed = (function () {
  'use strict';

  var U = MX.U;

  /* Cria o conjunto demonstrativo dentro de uma transação. */
  function load() {
    return MX.Store.tx(function (db) {
      var D = true; /* flag demo em todos os registros */

      /* --- Equipamentos --- */
      var eqs = [
        { code: 'CP-001', name: 'Compressor de parafuso', category: 'Compressor', maker: 'Atlas Ar', model: 'GA-75', serial: 'AA75-88214', sector: 'Utilidades', state: 'operacional', crit: 'critica', hours: 18420, days: 900 },
        { code: 'MT-014', name: 'Motor elétrico da linha 2', category: 'Motor elétrico', maker: 'Weg', model: 'W22 15kW', serial: 'WG22-4471', sector: 'Produção', state: 'observacao', crit: 'alta', hours: 22870, days: 1200 },
        { code: 'BH-003', name: 'Bomba hidráulica central', category: 'Bomba', maker: 'KSB', model: 'Multaflow-40', serial: 'KS40-1092', sector: 'Utilidades', state: 'operacional', crit: 'media', hours: 15230, days: 760 },
        { code: 'QE-001', name: 'Quadro elétrico geral', category: 'Quadro elétrico', maker: 'Schneider', model: 'Prisma-P', serial: 'SCPP-3380', sector: 'Elétrica', state: 'operacional', crit: 'critica', hours: 31100, days: 1500 },
        { code: 'PR-008', name: 'Prensa hidráulica 100t', category: 'Prensa', maker: 'Rulmeq', model: 'PH-100', serial: 'RQ100-0058', sector: 'Produção', state: 'manutencao', crit: 'alta', hours: 9840, days: 540 },
        { code: 'CL-002', name: 'Chiller central', category: 'Refrigeração', maker: 'Carrier', model: '30RB-160', serial: 'CR160-7710', sector: 'Utilidades', state: 'operacional', crit: 'alta', hours: 26050, days: 1100 }
      ];
      var eqIds = {};
      eqs.forEach(function (e) {
        var id = U.nextId(db, 'EQ');
        eqIds[e.code] = id;
        db.equipment.push({
          id: id, demo: D,
          code: e.code, name: e.name, category: e.category,
          maker: e.maker, model: e.model, serial: e.serial,
          location: 'Galpão ' + e.sector, sector: e.sector,
          installDate: U.addMonthsISO(U.todayISO(), -Math.round(e.days / 30)),
          hours: e.hours, state: e.state, criticality: e.crit,
          notes: 'Equipamento demonstrativo.'
        });
      });

      /* --- Técnicos --- */
      var tecIds = [];
      [
        { name: 'Ana Souza', spec: 'Eletrotécnica', avail: 'disponivel' },
        { name: 'Lucas Mendes', spec: 'Mecânica industrial', avail: 'em_tarefa' },
        { name: 'Caio Martins', spec: 'Instrumentação', avail: 'disponivel' },
        { name: 'João Oliveira', spec: 'Hidráulica e pneumática', avail: 'disponivel' }
      ].forEach(function (t) {
        var id = U.nextId(db, 'TEC');
        tecIds.push(id);
        db.technicians.push({ id: id, demo: D, name: t.name, specialty: t.spec, availability: t.avail, phone: '', notes: '' });
      });

      /* --- Ordens de serviço --- */
      var O = [];
      /* corretivas concluídas (alimentam MTTR/MTBF/falhas) */
      O.push({ t: 'Superaquecimento em mancal do motor', eq: 'MT-014', type: 'corretiva', pri: 'alta', st: 'concluida', open: 44, due: 40, done: 39, dur: 5.5, cost: 1850, tec: 1, desc: 'Mancal lado acionamento com temperatura elevada em operação.' });
      O.push({ t: 'Superaquecimento recorrente do motor', eq: 'MT-014', type: 'corretiva', pri: 'alta', st: 'concluida', open: 30, due: 27, done: 26, dur: 4.0, cost: 980, tec: 0, desc: 'Nova ocorrência de temperatura alta; ventilação limpa.' });
      O.push({ t: 'Superaquecimento em regime pleno', eq: 'MT-014', type: 'corretiva', pri: 'urgente', st: 'concluida', open: 12, due: 10, done: 9, dur: 6.5, cost: 2240, tec: 1, desc: 'Terceira ocorrência no período; isolamento medido.' });
      O.push({ t: 'Vazamento de óleo na bomba', eq: 'BH-003', type: 'corretiva', pri: 'media', st: 'concluida', open: 21, due: 18, done: 17, dur: 3.0, cost: 640, tec: 3, desc: 'Retentor desgastado; troca e teste.' });
      O.push({ t: 'Disjuntor desarmando sob carga', eq: 'QE-001', type: 'corretiva', pri: 'alta', st: 'concluida', open: 15, due: 13, done: 12, dur: 2.5, cost: 1420, tec: 0, desc: 'Relé térmico mal calibrado; reajuste e termografia.' });
      O.push({ t: 'Perda de pressão na rede de ar', eq: 'CP-001', type: 'corretiva', pri: 'alta', st: 'concluida', open: 8, due: 6, done: 5, dur: 4.5, cost: 1180, tec: 3, desc: 'Válvula de admissão travando; revisão.' });
      /* corretiva aberta atrasada */
      O.push({ t: 'Vazamento hidráulico na prensa', eq: 'PR-008', type: 'corretiva', pri: 'urgente', st: 'execucao', open: 14, due: 9, dur: null, cost: null, est: 3600, tec: 1, desc: 'Cilindro principal com gotejamento; aguardando vedação.' });
      /* ordens ativas variadas */
      O.push({ t: 'Ruído anormal no acoplamento', eq: 'CP-001', type: 'corretiva', pri: 'media', st: 'aguardando', open: 5, due: 3, dur: null, cost: null, est: 900, tec: 3, desc: 'Acoplamento elástico com desgaste; peça em compra.' });
      O.push({ t: 'Inspeção termográfica do quadro', eq: 'QE-001', type: 'inspecao', pri: 'media', st: 'planejada', open: 2, due: -7, dur: null, cost: null, est: 0, tec: 0, desc: 'Rotina semestral de termografia.' });
      O.push({ t: 'Medição de vibração do chiller', eq: 'CL-002', type: 'inspecao', pri: 'baixa', st: 'aberta', open: 1, due: -10, dur: null, cost: null, est: 0, tec: 2, desc: 'Check mensal de vibração nos compressores.' });
      O.push({ t: 'Lubrificação programada da prensa', eq: 'PR-008', type: 'preventiva', pri: 'media', st: 'planejada', open: 3, due: -8, dur: null, cost: null, est: 300, tec: 1, desc: 'Roteiro de lubrificação trimestral.' });
      /* concluídas preventivas (taxa preventiva) */
      O.push({ t: 'Manutenção preventiva trimestral', eq: 'CP-001', type: 'preventiva', pri: 'media', st: 'concluida', open: 26, due: 24, done: 24, dur: 3.5, cost: 760, tec: 3, desc: 'Filtros, óleo e teste de segurança.' });
      O.push({ t: 'Aperto de conexões e termografia', eq: 'QE-001', type: 'preventiva', pri: 'media', st: 'concluida', open: 40, due: 38, done: 38, dur: 2.0, cost: 420, tec: 0, desc: 'Rotina semestral executada.' });
      O.push({ t: 'Limpeza dos condensadores', eq: 'CL-002', type: 'preventiva', pri: 'baixa', st: 'concluida', open: 55, due: 52, done: 52, dur: 4.0, cost: 890, tec: 2, desc: 'Limpeza química dos trocadores.' });
      /* cancelada */
      O.push({ t: 'Reclamação de ruído — não confirmado', eq: 'BH-003', type: 'corretiva', pri: 'baixa', st: 'cancelada', open: 20, due: null, dur: null, cost: null, est: 0, tec: null, desc: 'Ruído era do equipamento vizinho; OS cancelada com justificativa.' });

      O.forEach(function (o) {
        var id = U.nextId(db, 'OS');
        var openedAt = U.daysAgoISO(o.open);
        db.orders.push({
          id: id, demo: D,
          title: o.t, description: o.desc,
          equipmentId: eqIds[o.eq],
          technicianId: o.tec == null ? '' : tecIds[o.tec],
          openedAt: openedAt,
          dueDate: o.due == null ? '' : U.daysAgoISO(o.due),
          completedAt: o.done != null ? U.daysAgoISO(o.done) : '',
          type: o.type, priority: o.pri, status: o.st,
          costEstimate: o.est || 0,
          costActual: o.cost || 0,
          laborHours: o.dur || 0,
          durationHours: o.dur || 0,
          observations: '',
          history: [{ at: U.nowISO(), text: 'Ordem demonstrativa criada com status ' + o.st + '.' }]
        });
      });

      /* --- Planos preventivos (um vencido de propósito) --- */
      var plans = [
        { eq: 'MT-014', task: 'Inspeção visual e térmica do motor', freq: 30, type: 'dias', last: 38, check: ['Verificação visual geral', 'Inspeção de fixação', 'Ruídos anormais', 'Ventilação e temperatura', 'Registro de observações'] },
        { eq: 'CP-001', task: 'Verificação técnica do compressor', freq: 7, type: 'dias', last: 3, check: ['Nível de óleo', 'Pressão de operação', 'Drenagem de condensado', 'Vazamentos audíveis'] },
        { eq: 'QE-001', task: 'Inspeção termográfica do quadro', freq: 180, type: 'dias', last: 120, check: ['Termografia dos barramentos', 'Aperto de conexões', 'Estado dos disjuntores'] },
        { eq: 'BH-003', task: 'Inspeção de vazamentos da bomba', freq: 15, type: 'dias', last: 10, check: ['Vedação do eixo', 'Manômetros', 'Fixação da base'] },
        { eq: 'CP-001', task: 'Troca de óleo do compressor', freq: 500, type: 'horas', last: 40, usedHours: 620, check: ['Drenar óleo usado', 'Trocar filtro separador', 'Completar óleo novo', 'Teste de vazamento'] }
      ];
      plans.forEach(function (p) {
        var id = U.nextId(db, 'PLAN');
        db.plans.push({
          id: id, demo: D,
          equipmentId: eqIds[p.eq],
          task: p.task,
          frequencyType: p.type,
          frequencyValue: p.freq,
          lastDone: U.daysAgoISO(p.last),
          lastDoneHours: p.type === 'horas'
            ? Number((db.equipment.filter(function (e) { return e.id === eqIds[p.eq]; })[0] || {}).hours || 0) - (p.usedHours || 0)
            : null,
          active: true,
          checklist: p.check,
          history: []
        });
      });

      /* --- Peças --- */
      var partIds = {};
      [
        { code: 'ROL-6205', name: 'Rolamento 6205-2RS', unit: 'un', min: 4, qty: 3, price: 38.9, loc: 'A1-03' },
        { code: 'VED-9012', name: 'Kit de vedação hidráulica', unit: 'kit', min: 2, qty: 0, price: 214.0, loc: 'B2-07' },
        { code: 'FLT-GA75', name: 'Filtro de ar GA-75', unit: 'un', min: 2, qty: 6, price: 96.5, loc: 'A2-01' },
        { code: 'OLE-068', name: 'Óleo hidráulico ISO 68 (20 L)', unit: 'lt', min: 20, qty: 45, price: 27.8, loc: 'C1-05' },
        { code: 'DIS-NM1', name: 'Disjuntor 100 A', unit: 'un', min: 1, qty: 2, price: 348.0, loc: 'D1-02' },
        { code: 'COR-LST', name: 'Correia dentada L050', unit: 'un', min: 3, qty: 5, price: 62.4, loc: 'A1-11' }
      ].forEach(function (p) {
        var id = U.nextId(db, 'PEC');
        partIds[p.code] = id;
        db.parts.push({ id: id, demo: D, code: p.code, name: p.name, unit: p.unit, min: p.min, qty: p.qty, unitPrice: p.price, location: p.loc, maker: '', notes: '' });
      });

      /* --- Movimentações (entradas e consumo por OS) --- */
      function mov(partCode, type, qty, reason, orderId, daysAgo) {
        var part = db.parts.filter(function (p) { return p.code === partCode; })[0];
        db.movements.push({
          id: U.nextId(db, 'MOV'), demo: D,
          partId: part.id, type: type, qty: qty,
          reason: reason, orderId: orderId || '',
          date: U.daysAgoISO(daysAgo),
          unitPrice: part.unitPrice,
          totalCost: Math.round(qty * part.unitPrice * 100) / 100,
          user: 'demonstração'
        });
      }
      mov('ROL-6205', 'entrada', 10, 'Compra para estoque inicial', '', 40);
      mov('VED-9012', 'entrada', 4, 'Compra para estoque inicial', '', 40);
      mov('FLT-GA75', 'entrada', 8, 'Compra para estoque inicial', '', 40);
      mov('OLE-068', 'entrada', 60, 'Compra para estoque inicial', '', 40);
      mov('DIS-NM1', 'entrada', 3, 'Compra para estoque inicial', '', 40);
      mov('COR-LST', 'entrada', 8, 'Compra para estoque inicial', '', 40);
      mov('ROL-6205', 'saida', 1, 'Consumo em manutenção', db.orders[0].id, 39);
      mov('ROL-6205', 'saida', 2, 'Consumo em manutenção', db.orders[2].id, 9);
      mov('OLE-068', 'saida', 20, 'Lubrificação trimestral', db.orders[11].id, 24);
      mov('FLT-GA75', 'saida', 2, 'Preventiva do compressor', db.orders[11].id, 24);

      /* --- Contadores de horas de operação (mensais, últimos 6 meses) --- */
      var monthHours = { 'CP-001': 480, 'MT-014': 520, 'BH-003': 460, 'QE-001': 690, 'PR-008': 320, 'CL-002': 600 };
      Object.keys(eqIds).forEach(function (code) {
        var id = eqIds[code];
        db.counters[id] = [];
        for (var i = 5; i >= 0; i--) {
          db.counters[id].push({
            demo: D,
            date: U.addMonthsISO(U.todayISO(), -i).slice(0, 8) + '28',
            hours: monthHours[code] || 400,
            note: 'Leitura demonstrativa mensal'
          });
        }
      });

      db.meta.demoLoaded = true;
      return { entity: 'seed' };
    });
  }

  /* Remove todos os registros marcados como demo (contador incluso). */
  function clearDemo() {
    return MX.Store.tx(function (db) {
      function strip(list) {
        for (var i = list.length - 1; i >= 0; i--) {
          if (list[i].demo) list.splice(i, 1);
        }
      }
      strip(db.equipment); strip(db.technicians); strip(db.orders);
      strip(db.plans); strip(db.parts); strip(db.movements);
      Object.keys(db.counters).forEach(function (eqId) {
        db.counters[eqId] = (db.counters[eqId] || []).filter(function (r) { return !r.demo; });
        if (!db.counters[eqId].length) delete db.counters[eqId];
      });
      db.demoLoaded = false;
      db.demoRemoved = true; /* nunca recriar automaticamente */
      return { entity: 'seed-clear' };
    });
  }

  function hasDemo(db) {
    return !!(db.equipment.some(function (e) { return e.demo; }) ||
      db.orders.some(function (o) { return o.demo; }));
  }

  return { load: load, clearDemo: clearDemo, hasDemo: hasDemo };
})();
