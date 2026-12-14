/* MaintenX v0.3.0 — dashboard.js
 * Dashboard executivo: indicadores calculados a partir dos registros,
 * com filtro de período e atualização automática após cada alteração. */
window.MX = window.MX || {};

MX.Dashboard = (function () {
  'use strict';
  var U = MX.U, M = MX.Metrics;

  var state = { days: 30 };

  function metricCard(label, value, foot, opts) {
    opts = opts || {};
    var c = document.createElement('article');
    c.className = 'metric-card';
    var head = document.createElement('div');
    head.className = 'metric-head';
    var s = document.createElement('span'); s.textContent = label;
    var i = document.createElement('span');
    i.className = 'metric-icon ' + (opts.tone || 'green');
    i.textContent = opts.icon || '◔';
    i.setAttribute('aria-hidden', 'true');
    head.appendChild(s); head.appendChild(i);
    c.appendChild(head);
    var strong = document.createElement('strong');
    strong.textContent = value;
    c.appendChild(strong);
    if (foot) {
      var f = document.createElement('div');
      f.className = 'metric-foot ' + (opts.footCls || 'neutral');
      f.textContent = foot;
      c.appendChild(f);
    }
    return c;
  }

  function panel(title, subtitle) {
    var p = document.createElement('article');
    p.className = 'panel';
    var h = document.createElement('div');
    h.className = 'panel-header';
    var d = document.createElement('div');
    var h2 = document.createElement('h2'); h2.textContent = title;
    var p2 = document.createElement('p'); p2.textContent = subtitle || '';
    d.appendChild(h2); d.appendChild(p2);
    h.appendChild(d);
    p.appendChild(h);
    return p;
  }

  function render(container, refresh) {
    var db = MX.Store.get();
    var from = U.daysAgoISO(state.days), to = U.todayISO();
    var s = M.summary(db, from, to);

    /* cabeçalho */
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h1 = document.createElement('h2');
    h1.textContent = 'Visão geral';
    head.appendChild(h1);
    var actions = document.createElement('div');
    actions.className = 'mx-module-actions';
    var sel = document.createElement('select');
    sel.className = 'mx-btn mx-btn-ghost';
    sel.setAttribute('aria-label', 'Período dos indicadores');
    [[7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [365, 'Últimos 12 meses']].forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      if (state.days === o[0]) op.selected = true;
      sel.appendChild(op);
    });
    sel.addEventListener('change', function () { state.days = Number(sel.value); refresh('dashboard'); });
    actions.appendChild(sel);
    var novo = document.createElement('button');
    novo.className = 'mx-btn mx-btn-primary';
    novo.textContent = '+ Nova ordem';
    novo.addEventListener('click', function () { MX.Orders.form(db, null, function () { refresh('dashboard'); }); });
    actions.appendChild(novo);
    head.appendChild(actions);
    container.appendChild(head);

    var demoNote = null;
    if (MX.Seed.hasDemo(db)) {
      demoNote = document.createElement('p');
      demoNote.className = 'mx-demobar';
      demoNote.textContent = 'Você está vendo dados demonstrativos. Cadastre seus próprios registros ou remova a demonstração em Configurações.';
      container.appendChild(demoNote);
    }

    /* hero */
    var hero = document.createElement('div');
    hero.className = 'mx-hero';
    var heroText = document.createElement('div');
    var h3 = document.createElement('h3');
    h3.textContent = U.greeting() + '. ' + db.settings.unidade + '.';
    var p = document.createElement('p');
    if (!db.orders.length) {
      p.textContent = 'Sem ordens registradas ainda. Crie a primeira ordem ou carregue os dados demonstrativos em Configurações.';
    } else if (s.lateCount > 0) {
      p.textContent = s.lateCount + ' ordem(ns) fora do prazo exigem atenção. ' + s.openCount + ' ordem(ns) em aberto.';
    } else {
      p.textContent = 'Nenhuma ordem atrasada. ' + s.openCount + ' ordem(ns) em aberto no momento.';
    }
    heroText.appendChild(h3); heroText.appendChild(p);
    hero.appendChild(heroText);
    container.appendChild(hero);

    /* linha de métricas */
    var grid = document.createElement('section');
    grid.className = 'metric-grid';
    grid.setAttribute('aria-label', 'Indicadores principais');
    grid.appendChild(metricCard('Disponibilidade', s.availability == null ? 'Dados insuficientes' : U.fmtNum(s.availability, 1) + '%',
      s.availability == null ? 'Falhas + horas de operação no período' : 'MTBF ÷ (MTBF + MTTR)', { tone: 'green', icon: '◔' }));
    grid.appendChild(metricCard('MTTR', s.mttr == null ? 'Dados insuficientes' : U.fmtHours(s.mttr),
      s.mttr == null ? 'Corretivas concluídas com duração' : 'Média das corretivas concluídas', { tone: 'amber', icon: '◷' }));
    grid.appendChild(metricCard('MTBF', s.mtbf == null ? 'Dados insuficientes' : U.fmtHours(s.mtbf),
      s.mtbf == null ? 'Falhas e horas de operação' : 'Operação média entre falhas', { tone: 'blue', icon: '⌁' }));
    grid.appendChild(metricCard('Custo no período', U.fmtMoney(s.costs.total),
      s.costs.total === 0 ? 'Sem custos registrados' : 'Real das concluídas + estimado das abertas + peças', { tone: 'purple', icon: '◇' }));
    grid.appendChild(metricCard('Ordens em aberto', String(s.openCount),
      s.lateCount > 0 ? s.lateCount + ' atrasada(s)' : 'Nenhuma atrasada', { tone: 'blue', icon: '◒', footCls: s.lateCount > 0 ? 'negative' : 'positive' }));
    grid.appendChild(metricCard('Concluídas no período', String(s.doneCount),
      s.preventiveRate == null ? 'Sem concluídas' : 'Preventivas: ' + U.fmtNum(s.preventiveRate, 0) + '%', { tone: 'green', icon: '✓' }));
    grid.appendChild(metricCard('Equipamentos críticos', String(s.criticalEquipment.length),
      s.criticalEquipment.length ? 'Classificação de criticidade crítica' : 'Nenhum ativo crítico', { tone: 'amber', icon: '⌁' }));
    var lowParts = db.parts.filter(function (x) { return Number(x.qty) <= Number(x.min); }).length;
    grid.appendChild(metricCard('Peças abaixo do mínimo', String(lowParts),
      lowParts ? 'Ver módulo Estoque' : 'Estoque saudável', { tone: lowParts ? 'amber' : 'green', icon: '□', footCls: lowParts ? 'negative' : 'positive' }));
    container.appendChild(grid);

    /* gráficos */
    var charts = document.createElement('section');
    charts.className = 'content-grid';
    var pc = panel('Falhas por mês', 'Corretivas concluídas — últimos 6 meses');
    var series = s.failureSeries;
    if (series.some(function (x) { return x.failures > 0; })) {
      pc.appendChild(MX.Charts.bars(series.map(function (x) {
        return { label: x.label, value: x.failures, text: String(x.failures), cls: 'ch-bar-fail' };
      }), { label: 'Falhas por mês (corretivas concluídas)' }));
    } else {
      var e0 = document.createElement('p');
      e0.className = 'mx-muted';
      e0.textContent = 'Dados insuficientes: nenhuma corretiva concluída nos últimos 6 meses.';
      pc.appendChild(e0);
    }
    charts.appendChild(pc);

    var pd = panel('Distribuição de ordens por prioridade', 'Ordens em aberto');
    var byP = s.byPriority;
    pd.appendChild(MX.Charts.donut([
      { label: 'Urgente', value: byP.urgente, cls: 'ch-pri-urgente' },
      { label: 'Alta', value: byP.alta, cls: 'ch-pri-alta' },
      { label: 'Média', value: byP.media, cls: 'ch-pri-media' },
      { label: 'Baixa', value: byP.baixa, cls: 'ch-pri-baixa' }
    ], { label: 'Ordens em aberto por prioridade' }));
    var legend = document.createElement('div');
    legend.className = 'mx-legend';
    [['Urgente', 'ch-pri-urgente'], ['Alta', 'ch-pri-alta'], ['Média', 'ch-pri-media'], ['Baixa', 'ch-pri-baixa']].forEach(function (l) {
      var sp = document.createElement('span');
      var dot = document.createElement('i');
      dot.className = 'ch-dot-legend ' + l[1];
      sp.appendChild(dot);
      sp.appendChild(document.createTextNode(l[0]));
      legend.appendChild(sp);
    });
    pd.appendChild(legend);
    charts.appendChild(pd);
    container.appendChild(charts);

    /* falhas por equipamento + custo por mês */
    var lower = document.createElement('section');
    lower.className = 'content-grid';
    var pf = panel('Equipamentos com mais falhas', 'Período selecionado');
    if (s.topFailures.length) {
      pf.appendChild(MX.Charts.bars(s.topFailures.map(function (f) {
        return { label: f.name.split(' · ')[0], value: f.count, text: String(f.count), cls: 'ch-bar-fail' };
      }), { label: 'Falhas por equipamento', height: 170 }));
    } else {
      var e1 = document.createElement('p');
      e1.className = 'mx-muted';
      e1.textContent = 'Dados insuficientes: nenhuma falha registrada no período.';
      pf.appendChild(e1);
    }
    lower.appendChild(pf);

    var pm = panel('Custo por mês', 'Últimos 6 meses');
    if (s.costSeries.some(function (x) { return x.cost > 0; })) {
      pm.appendChild(MX.Charts.line(s.costSeries.map(function (x) {
        return { label: x.label, value: x.cost, text: U.fmtMoney(x.cost) };
      }), { label: 'Custo mensal de manutenção', yFmt: function (v) { return 'R$ ' + U.fmtNum(Math.round(v), 0); } }));
    } else {
      var e2 = document.createElement('p');
      e2.className = 'mx-muted';
      e2.textContent = 'Dados insuficientes: nenhum custo registrado nos últimos 6 meses.';
      pm.appendChild(e2);
    }
    lower.appendChild(pm);
    container.appendChild(lower);

    /* leitura da Menya (top 3) */
    var recs = MX.Menya.generate(db).slice(0, 3);
    var pmy = panel('Leitura da Menya', 'Regras operacionais sobre os seus dados');
    pmy.classList.add('menya-panel');
    if (recs.length) {
      recs.forEach(function (r) {
        var item = document.createElement('div');
        item.className = 'mx-insight';
        var tag = document.createElement('span');
        tag.className = 'insight-tag ' + U.sevCls(r.severity);
        tag.textContent = ({ alta: 'PRIORIDADE ALTA', media: 'ATENÇÃO', baixa: 'INFORMATIVA', info: 'INFORMATIVA' })[r.severity] || 'ANÁLISE';
        var h4 = document.createElement('h4');
        h4.textContent = r.title;
        var p3 = document.createElement('p');
        p3.textContent = r.description;
        item.appendChild(tag); item.appendChild(h4); item.appendChild(p3);
        pmy.appendChild(item);
      });
      var more = document.createElement('button');
      more.className = 'insight-action';
      more.textContent = 'Abrir Menya Intelligence →';
      more.addEventListener('click', function () { MX.Router.go('menya'); });
      pmy.appendChild(more);
    } else {
      var e3 = document.createElement('p');
      e3.className = 'mx-muted';
      e3.style.color = '#9eb1a8';
      e3.textContent = 'Nenhuma recomendação no momento com os limites atuais. As análises aparecem conforme o histórico cresce.';
      pmy.appendChild(e3);
    }
    container.appendChild(pmy);
  }

  return { render: render, state: state };
})();
