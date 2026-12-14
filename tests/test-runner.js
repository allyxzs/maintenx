/* MaintenX v0.3.0 — executor de testes sem dependências.
 * Cada teste recebe uma função e reporta pass/fail; armazenamento real nunca é usado.
 * O runner carrega os mesmos módulos de domínio em uma página isolada. */
(function () {
  'use strict';
  var results = [];
  function test(name, fn) {
    try { fn(); results.push({ name: name, ok: true }); }
    catch (e) { results.push({ name: name, ok: false, error: e && e.message ? e.message : String(e) }); }
  }
  function assert(condition, message) { if (!condition) throw new Error(message || 'assertion failed'); }
  function equal(actual, expected, message) { if (actual !== expected) throw new Error((message || 'valores diferentes') + ': esperado ' + expected + ', obtido ' + actual); }
  function close(actual, expected, tolerance, message) { if (Math.abs(actual - expected) > tolerance) throw new Error(message || 'fora da tolerância'); }

  /* Banco isolado em memória: não passa por localStorage */
  function db() {
    return {
      settings: { moeda: 'BRL', formatoData: 'br', tech: { falhasRecorrentes: 3, janelaFalhasDias: 45, atrasoAlertaDias: 3, fatorCusto: 1.5, excessoManut: 8, minEstoqueAlerta: 1 } },
      equipment: [{ id: 'E1', code: 'MT-01', name: 'Motor', category: 'Motor', installDate: '2020-01-01', hours: 1000, state: 'operacional', criticality: 'alta' }],
      technicians: [{ id: 'T1', name: 'Técnico', specialty: 'Mecânica', availability: 'disponivel' }],
      orders: [], plans: [], parts: [{ id: 'P1', code: 'R1', name: 'Rolamento', unit: 'un', qty: 5, min: 2, unitPrice: 10 }], movements: [], counters: {}, alertsRead: [], menyaDismissed: [], demoLoaded: false, demoRemoved: false, meta: { schema: 1, seq: {} }
    };
  }
  var U = MX.U, M = MX.Metrics;
  function addOrder(d, x) {
    var o = Object.assign({ id: 'OS-' + (d.orders.length + 1), title: 'Falha', description: '', equipmentId: 'E1', technicianId: 'T1', openedAt: '2026-01-01', dueDate: '2026-01-10', completedAt: '', type: 'corretiva', priority: 'alta', status: 'concluida', costEstimate: 0, costActual: 0, durationHours: 2, laborHours: 2, history: [] }, x || {});
    d.orders.push(o); return o;
  }

  test('validação rejeita ordem sem equipamento', function () {
    var v = MX.Valid.validateOrder({ title: 'x', equipmentId: '', type: 'corretiva', priority: 'alta', status: 'aberta', openedAt: '2026-01-01' });
    assert(!v.ok && !!v.errors.equipmentId, 'equipamento deveria ser obrigatório');
  });
  test('validação aceita equipamento mínimo válido', function () {
    var v = MX.Valid.validateEquipment({ code: 'E', name: 'Motor', category: 'Motor', installDate: '2020-01-01', hours: 0, state: 'operacional', criticality: 'media' });
    assert(v.ok, JSON.stringify(v.errors));
  });
  test('ordem é criada e editável no banco isolado', function () {
    var d = db(), o = addOrder(d, { status: 'aberta' });
    equal(d.orders.length, 1); o.title = 'Editada'; equal(d.orders[0].title, 'Editada');
  });
  test('integridade de relacionamento equipamento → ordem', function () {
    var d = db(), o = addOrder(d); assert(d.equipment.some(function (e) { return e.id === o.equipmentId; }));
  });
  test('estoque não fica negativo (regra real de movimentação)', function () {
    var p = { qty: 5, unit: 'un' };
    var threw = false;
    try { MX.Inventory.applyMovement(p, 'saida', 6); } catch (e) { threw = true; }
    assert(threw, 'saída maior que o saldo deveria lançar erro');
    equal(MX.Inventory.applyMovement(p, 'saida', 5).after, 0);
    equal(MX.Inventory.applyMovement(p, 'ajuste', 2).after, 2);
    equal(MX.Inventory.applyMovement(p, 'entrada', 3).after, 8);
  });
  test('MTTR é média das durações concluídas', function () {
    var d = db();
    addOrder(d, { durationHours: 2, completedAt: '2026-01-05' });
    addOrder(d, { durationHours: 4, completedAt: '2026-01-06' });
    close(M.mttr(d, '2025-01-01', '2026-12-31'), 3, 0.0001);
  });
  test('MTBF é horas de operação divididas por falhas', function () {
    var d = db(); addOrder(d, { completedAt: '2026-01-05' }); addOrder(d, { completedAt: '2026-01-06' });
    d.counters.E1 = [{ date: '2026-01-04', hours: 100 }];
    close(M.mtbf(d, '2026-01-01', '2026-01-31'), 50, 0.0001);
  });
  test('disponibilidade usa MTBF/(MTBF+MTTR)', function () {
    var d = db(); addOrder(d, { completedAt: '2026-01-05', durationHours: 5 });
    d.counters.E1 = [{ date: '2026-01-04', hours: 100 }];
    close(M.availability(d, '2026-01-01', '2026-01-31'), (100 / 1) / (100 / 1 + 5) * 100, 0.0001);
  });
  test('falha recorrente Menya exige três ocorrências', function () {
    var d = db(); addOrder(d, { title: 'Superaquecimento 1', completedAt: U.daysAgoISO(5) }); addOrder(d, { title: 'Superaquecimento 2', completedAt: U.daysAgoISO(10) }); addOrder(d, { title: 'Superaquecimento 3', completedAt: U.daysAgoISO(15) });
    assert(MX.Menya.recurringFailures(d).length >= 1, 'recorrência não detectada');
  });
  test('ordem atrasada é detectada', function () {
    var d = db(); addOrder(d, { status: 'aberta', dueDate: U.daysAgoISO(4) });
    assert(M.lateOrders(d).length === 1);
  });
  test('alerta de estoque baixo é calculável', function () {
    var d = db(); d.parts[0].qty = 1;
    assert(MX.Alerts.compute(d).some(function (a) { return a.cat === 'estoque'; }));
  });
  test('CSV neutraliza fórmula', function () {
    var csv = U.toCSV(['campo'], [['=SOMA(A1:A2)']]);
    assert(csv.indexOf("'=SOMA") >= 0, 'fórmula não neutralizada');
  });
  test('backup inválido é rejeitado', function () {
    var v = MX.Valid.validateBackup({ app: 'Outro', kind: 'backup', schema: 1, data: {} });
    assert(!v.ok);
  });
  test('duplicidade de OS preventiva é identificável', function () {
    var d = db(); d.plans = [{ id: 'P1', equipmentId: 'E1', task: 'Inspeção', active: true }]; d.orders = [{ id: 'OS1', planId: 'P1', status: 'planejada' }];
    assert(MX.Preventive.hasOpenOrder(d, 'P1'));
  });

  test('data impossível 31/02 é rejeitada', function () {
    assert(!MX.Valid.isISODate('2026-02-31'));
    assert(MX.Valid.isISODate('2024-02-29'));
    assert(!MX.Valid.isISODate('2026-02-29'));
    equal(U.fmtDate('2026-02-31'), '—');
  });
  test('número pt-BR com milhar e vírgula', function () {
    equal(MX.Valid.num('1.500,50'), 1500.5);
    equal(MX.Valid.num('1.500'), 1500);
    equal(MX.Valid.num('2,5'), 2.5);
    equal(MX.Valid.num('2.5'), 2.5);
    assert(isNaN(MX.Valid.num('0x10')));
    assert(isNaN(MX.Valid.num('12abc')));
  });
  test('duração negativa da ordem é rejeitada', function () {
    var v = MX.Valid.validateOrder({ title: 'x', equipmentId: 'E1', type: 'corretiva', priority: 'alta', status: 'aberta', openedAt: '2026-01-01', durationHours: '-5' });
    assert(!v.ok && !!v.errors.durationHours);
  });
  test('conclusão anterior à abertura é rejeitada', function () {
    var v = MX.Valid.validateOrder({ title: 'x', equipmentId: 'E1', type: 'corretiva', priority: 'alta', status: 'concluida', openedAt: '2026-01-10', completedAt: '2026-01-05' });
    assert(!v.ok && !!v.errors.completedAt);
  });
  test('CSV neutraliza fórmula com espaços e preserva negativo', function () {
    assert(U.csvCell(' =2+2').indexOf("'") === 0);
    equal(U.csvCell('-5'), '-5');
    assert(U.csvCell('-2+2').indexOf("'") === 0);
  });
  test('nextId nunca reutiliza id existente', function () {
    var d = db(); d.orders = [{ id: 'OS-0007' }]; d.meta.seq = {};
    equal(U.nextId(d, 'OS'), 'OS-0008');
  });
  test('plano por horas vence pelo contador do equipamento', function () {
    var d = db();
    d.equipment[0].hours = 1600;
    var p = { id: 'PLAN-1', equipmentId: 'E1', task: 'Óleo', frequencyType: 'horas', frequencyValue: 500, lastDoneHours: 1000, active: true, checklist: ['x'] };
    equal(MX.Preventive.dueInfo(d, p).state, 'vencida');
    d.equipment[0].hours = 1470;
    equal(MX.Preventive.dueInfo(d, p).state, 'proxima');
    d.equipment[0].hours = 1200;
    equal(MX.Preventive.dueInfo(d, p).state, 'ok');
    p.lastDoneHours = null;
    equal(MX.Preventive.dueInfo(d, p).state, 'sem-base');
  });
  test('Menya e alertas enxergam preventiva vencida por horas', function () {
    var d = db();
    d.equipment[0].hours = 2000;
    d.plans = [{ id: 'PLAN-1', equipmentId: 'E1', task: 'Óleo', frequencyType: 'horas', frequencyValue: 500, lastDone: '2026-01-01', lastDoneHours: 1000, active: true, checklist: ['x'] }];
    assert(MX.Menya.overduePreventive(d).length === 1);
    assert(MX.Alerts.compute(d).some(function (a) { return a.cat === 'prevenc'; }));
  });
  test('falhas sem palavra-chave não viram recorrência', function () {
    var d = db();
    addOrder(d, { title: 'Problema A', completedAt: U.daysAgoISO(3) });
    addOrder(d, { title: 'Problema B', completedAt: U.daysAgoISO(4) });
    addOrder(d, { title: 'Problema C', completedAt: U.daysAgoISO(5) });
    equal(MX.Menya.recurringFailures(d).length, 0);
  });
  test('excesso de manutenção ignora ordens canceladas', function () {
    var d = db(); d.settings.tech.excessoManut = 2;
    addOrder(d, { status: 'cancelada', openedAt: U.daysAgoISO(2) });
    addOrder(d, { status: 'cancelada', openedAt: U.daysAgoISO(3) });
    assert(!MX.Menya.generate(d).some(function (r) { return r.id.indexOf('excessive') === 0; }));
  });
  test('assistente entende pergunta sobre peças', function () {
    var d = db(); d.parts[0].qty = 0;
    assert(MX.Menya.ask(d, 'Quais peças estão baixas?').text.indexOf('Rolamento') >= 0);
  });
  test('custo: concluída sem custo real não vira estimativa; peças somam', function () {
    var d = db();
    addOrder(d, { completedAt: '2026-01-05', costActual: 0, costEstimate: 900 });
    d.movements = [{ id: 'MOV-1', partId: 'P1', type: 'saida', qty: 1, orderId: 'OS-1', date: '2026-01-05', totalCost: 120 }];
    var c = M.costs(d, '2026-01-01', '2026-01-31');
    equal(c.total, 120); equal(c.partsCost, 120); equal(c.laborCost, 0);
  });
  test('backup adulterado é rejeitado na validação profunda', function () {
    var v = MX.Valid.validateBackup({ app: 'MaintenX', kind: 'backup', schema: 2, data: {
      equipment: [{ id: 'E1', code: 'MT', name: 'Motor', installDate: '2020-01-01', hours: 0, state: 'zzz', criticality: 'alta' }],
      technicians: [], orders: [], plans: [], parts: [], movements: [], settings: {}, meta: {} } });
    assert(!v.ok);
    var v2 = MX.Valid.validateBackup({ app: 'MaintenX', kind: 'backup', schema: 1, data: {
      equipment: [], technicians: [], orders: [{ id: 'OS-1', title: 'x', equipmentId: 'NOPE', type: 'corretiva', priority: 'alta', status: 'aberta', openedAt: '2026-01-01' }],
      plans: [], parts: [], movements: [], settings: {}, meta: {} } });
    assert(!v2.ok, 'vínculo quebrado deveria rejeitar');
  });
  test('importação CSV de equipamentos com duplicado e erro de linha', function () {
    var d = db();
    var csv = 'codigo;nome;categoria;instalacao;horas;criticidade\n' +
      'MT-02;Motor 2;Motor;15/03/2021;12.400;alta\n' +
      'MT-01;Duplicado;Motor;2021-01-01;10;media\n' +
      'MT-03;Data ruim;Motor;31/02/2021;10;media';
    var plan = MX.Importer.planEquipment(d, csv);
    equal(plan.ok.length, 1);
    equal(plan.ok[0].hours, 12400);
    equal(plan.ok[0].installDate, '2021-03-15');
    equal(plan.errors.length, 2);
  });
  test('importação CSV de peças com preço pt-BR e aspas', function () {
    var d = db();
    var csv = 'codigo,nome,unidade,saldo,minimo,preco,localizacao\n' +
      'ROL-1,"Rolamento, blindado",un,8,4,"32,90",A1-03';
    var plan = MX.Importer.planParts(d, csv);
    equal(plan.ok.length, 1);
    equal(plan.ok[0].name, 'Rolamento, blindado');
    equal(plan.ok[0].unitPrice, 32.9);
  });

  window.MXTest = {
    results: results,
    run: function (target) {
      var pass = results.filter(function (r) { return r.ok; }).length;
      var fail = results.length - pass;
      target.textContent = '';
      var h = document.createElement('h1'); h.textContent = 'MaintenX · Testes do domínio'; target.appendChild(h);
      var summary = document.createElement('p'); summary.className = fail ? 'fail' : 'pass'; summary.textContent = pass + ' aprovados · ' + fail + ' falharam · ' + results.length + ' total'; target.appendChild(summary);
      results.forEach(function (r) { var p = document.createElement('p'); p.className = r.ok ? 'pass' : 'fail'; p.textContent = (r.ok ? '✓ ' : '✗ ') + r.name + (r.ok ? '' : ' — ' + r.error); target.appendChild(p); });
    }
  };
})();
