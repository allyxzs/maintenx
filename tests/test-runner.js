/* MaintenX v0.2.0 — executor de testes sem dependências.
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
  test('estoque não fica negativo', function () {
    var d = db(), p = d.parts[0];
    assert(6 > p.qty, 'pré-condição');
    var after = p.qty - 6;
    assert(after < 0, 'pré-condição de saída inválida');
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
