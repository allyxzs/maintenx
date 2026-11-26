/* MaintenX v0.2.0 — router.js
 * Shell da aplicação: menu lateral, topbar, rotas, tema, notificações.
 * Hash-routing compatível com file:// e GitHub Pages. */
window.MX = window.MX || {};

MX.Theme = (function () {
  'use strict';
  function apply() {
    var tema = 'escuro';
    try { tema = MX.Store.get().settings.tema || 'escuro'; } catch (e) { /* fallback */ }
    var root = document.documentElement;
    root.removeAttribute('data-theme');
    if (tema === 'claro') root.setAttribute('data-theme', 'claro');
    if (tema === 'auto') {
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        root.setAttribute('data-theme', 'claro');
      }
    }
  }
  return { apply: apply };
})();

MX.Router = (function () {
  'use strict';
  var U = MX.U;

  var ROUTES = [
    { id: 'dashboard',    label: 'Visão geral',      icon: '▦', render: function (c, r) { MX.Dashboard.render(c, r); } },
    { id: 'ordens',       label: 'Ordens de serviço', icon: '◒', render: function (c, r) { MX.Orders.render(c, r); } },
    { id: 'equipamentos', label: 'Equipamentos',      icon: '⌁', render: function (c, r) { MX.Equipment.render(c, r); } },
    { id: 'preventivas',  label: 'Preventivas',       icon: '◷', render: function (c, r) { MX.Preventive.render(c, r); } },
    { id: 'estoque',      label: 'Estoque',           icon: '□', render: function (c, r) { MX.Inventory.render(c, r); } },
    { id: 'equipe',       label: 'Equipe técnica',    icon: '♧', render: function (c, r) { MX.Technicians.render(c, r); } },
    { id: 'relatorios',   label: 'Relatórios',        icon: '╱', render: function (c, r) { MX.Reports.render(c, r); } },
    { id: 'alertas',      label: 'Central de alertas', icon: '!', render: function (c, r) { MX.Views.alertsPanel(c, r); } },
    { id: 'menya',        label: 'Menya Intelligence', icon: '✦', render: function (c, r) { MX.Views.menyaPanel(c, r); } },
    { id: 'menya-chat',   label: 'Assistente Menya',  icon: '◌', render: function (c, r) { MX.Views.chatPanel(c, r); } },
    { id: 'config',       label: 'Configurações',     icon: '⚙', render: function (c, r) { MX.Settings.render(c, r); } }
  ];

  function routes() { return ROUTES.map(function (r) { return r.id; }); }
  function current() {
    var h = (location.hash || '').replace('#', '');
    var ok = ROUTES.filter(function (r) { return r.id === h; })[0];
    return ok ? ok.id : 'dashboard';
  }
  function go(id) {
    if (routes().indexOf(id) === -1) id = 'dashboard';
    location.hash = id;
  }

  function renderRoute() {
    var id = current();
    var route = ROUTES.filter(function (r) { return r.id === id; })[0];
    var main = document.getElementById('mx-page');
    if (!main) return;
    main.textContent = '';
    /* breadcrumb */
    var crumb = document.getElementById('mx-crumb');
    if (crumb) crumb.textContent = route.label;
    document.title = 'MaintenX · ' + route.label;
    /* estado ativo do menu */
    var items = document.querySelectorAll('.nav-item');
    for (var i = 0; i < items.length; i++) {
      var match = items[i].getAttribute('data-route') === id;
      items[i].classList.toggle('active', match);
      if (match) items[i].setAttribute('aria-current', 'page');
      else items[i].removeAttribute('aria-current');
    }
    try {
      route.render(main, refresh);
    } catch (e) {
      var err = document.createElement('div');
      err.className = 'mx-empty';
      var h = document.createElement('h3');
      h.textContent = 'Algo falhou ao abrir esta tela.';
      var p = document.createElement('p');
      p.textContent = 'Detalhe técnico: ' + (e && e.message ? e.message : e);
      err.appendChild(h); err.appendChild(p);
      main.appendChild(err);
    }
    /* contagem de alertas no menu */
    updateBadges();
    window.scrollTo(0, 0);
  }

  function refresh(id) {
    if (id && id !== current()) { go(id); return; }
    renderRoute();
  }

  /* Emblemas: alertas ativos no sino e na navegação */
  function updateBadges() {
    var db = MX.Store.get();
    var computed = MX.Alerts.compute(db);
    var split = MX.Alerts.split(db, computed);
    var bell = document.getElementById('mx-bell-badge');
    if (bell) {
      bell.textContent = split.active.length;
      bell.style.display = split.active.length ? '' : 'none';
    }
    var nav = document.querySelector('.nav-item[data-route="alertas"] em');
    if (nav) {
      nav.textContent = split.active.length;
      nav.style.display = split.active.length ? '' : 'none';
    }
    var ordens = document.querySelector('.nav-item[data-route="ordens"] em');
    if (ordens) {
      var open = MX.Metrics.openOrders(db).length;
      ordens.textContent = open;
      ordens.style.display = open ? '' : 'none';
    }
  }

  function buildShell() {
    var db = MX.Store.get();
    var app = document.getElementById('app');
    app.textContent = '';

    /* ---------- sidebar ---------- */
    var side = document.createElement('aside');
    side.className = 'sidebar';
    side.id = 'mx-sidebar';
    side.setAttribute('aria-label', 'Navegação principal');
    var brand = document.createElement('div');
    brand.className = 'brand-lockup';
    var img = document.createElement('img');
    img.src = 'assets/maintenx-mark.svg';
    img.alt = '';
    img.className = 'brand-mark';
    var bdiv = document.createElement('div');
    var b1 = document.createElement('strong'); b1.textContent = 'MaintenX';
    var b2 = document.createElement('span'); b2.textContent = 'maintenance intelligence';
    bdiv.appendChild(b1); bdiv.appendChild(b2);
    brand.appendChild(img); brand.appendChild(bdiv);
    side.appendChild(brand);

    var site = document.createElement('div');
    site.className = 'site-switcher';
    var dot = document.createElement('span');
    dot.className = 'site-dot';
    var sdiv = document.createElement('div');
    var s1 = document.createElement('small'); s1.textContent = 'Instalação';
    var s2 = document.createElement('b'); s2.textContent = db.settings.unidade || 'Unidade';
    sdiv.appendChild(s1); sdiv.appendChild(s2);
    site.appendChild(dot); site.appendChild(sdiv);
    side.appendChild(site);

    var nav = document.createElement('nav');
    nav.className = 'nav-list';
    ROUTES.forEach(function (r) {
      var a = document.createElement('a');
      a.className = 'nav-item';
      a.href = '#' + r.id;
      a.setAttribute('data-route', r.id);
      var ic = document.createElement('span');
      ic.className = 'nav-icon' + (r.id === 'menya' ? ' menya-glyph' : '');
      ic.textContent = r.icon;
      ic.setAttribute('aria-hidden', 'true');
      a.appendChild(ic);
      a.appendChild(document.createTextNode(r.label));
      if (r.id === 'alertas' || r.id === 'ordens') {
        var em = document.createElement('em');
        em.textContent = '0';
        em.style.display = 'none';
        a.appendChild(em);
      }
      nav.appendChild(a);
    });
    side.appendChild(nav);

    var bottom = document.createElement('div');
    bottom.className = 'sidebar-bottom';
    var ver = document.createElement('div');
    ver.className = 'mx-version';
    ver.textContent = 'MaintenX v0.2.0 · dados locais, sem servidor';
    bottom.appendChild(ver);
    side.appendChild(bottom);

    /* ---------- main ---------- */
    var main = document.createElement('main');
    main.className = 'main-content';
    var top = document.createElement('header');
    top.className = 'topbar';
    var left = document.createElement('div');
    left.className = 'topbar-left';
    var burger = document.createElement('button');
    burger.className = 'mobile-menu';
    burger.setAttribute('aria-label', 'Abrir menu');
    burger.setAttribute('aria-expanded', 'false');
    burger.textContent = '☰';
    burger.addEventListener('click', function () {
      var open = document.body.classList.toggle('nav-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    left.appendChild(burger);
    var crumbs = document.createElement('div');
    crumbs.className = 'breadcrumbs';
    var c1 = document.createElement('span'); c1.textContent = 'Operações';
    var cb = document.createElement('b'); cb.textContent = '/';
    var c2 = document.createElement('strong'); c2.id = 'mx-crumb'; c2.textContent = 'Visão geral';
    crumbs.appendChild(c1); crumbs.appendChild(cb); crumbs.appendChild(c2);
    left.appendChild(crumbs);
    top.appendChild(left);
    var right = document.createElement('div');
    right.className = 'top-actions';
    var themeBtn = document.createElement('button');
    themeBtn.className = 'icon-button';
    themeBtn.id = 'mx-theme-toggle';
    themeBtn.setAttribute('aria-label', 'Alternar tema claro/escuro');
    themeBtn.textContent = '◐';
    themeBtn.addEventListener('click', function () {
      var cur = document.documentElement.getAttribute('data-theme') === 'claro' ? 'claro' : 'escuro';
      var next = cur === 'claro' ? 'escuro' : 'claro';
      var r = MX.Store.tx(function (dbx) { dbx.settings.tema = next; return { entity: 'settings' }; });
      if (r.ok) MX.Theme.apply();
      else MX.UI.toast(r.error, 'erro');
    });
    right.appendChild(themeBtn);
    var bellWrap = document.createElement('button');
    bellWrap.className = 'icon-button notification';
    bellWrap.setAttribute('aria-label', 'Central de alertas');
    bellWrap.addEventListener('click', function () { go('alertas'); });
    var bellIcon = document.createElement('span');
    bellIcon.textContent = '♢';
    bellIcon.setAttribute('aria-hidden', 'true');
    var bellBadge = document.createElement('i');
    bellBadge.id = 'mx-bell-badge';
    bellBadge.style.display = 'none';
    bellWrap.appendChild(bellIcon);
    bellWrap.appendChild(bellBadge);
    right.appendChild(bellWrap);
    top.appendChild(right);
    main.appendChild(top);

    var page = document.createElement('div');
    page.className = 'page-wrap';
    page.id = 'mx-page';
    main.appendChild(page);

    app.appendChild(side);
    app.appendChild(main);
  }

  function start() {
    if (!MX.Store.storageAvailable()) {
      document.body.textContent = 'Não foi possível acessar o armazenamento local deste navegador (modo privado ou restrição). O MaintenX precisa de localStorage para funcionar.';
      return;
    }
    MX.Theme.apply();
    buildShell();
    var db = MX.Store.get();
    if (!db.meta.firstRunDone) {
      MX.Store.tx(function (dbx) { dbx.meta.firstRunDone = true; return { entity: 'meta' }; });
      if (!MX.Seed.hasDemo(db) && !db.demoRemoved) {
        MX.UI.toast('Primeira execução: carregue a demonstração em Configurações para explorar o sistema.');
      }
    }
    window.addEventListener('hashchange', renderRoute);
    U.on('data', U.debounce(function () { updateBadges(); }, 100));
    renderRoute();
  }

  return { start: start, go: go, current: current, routes: routes, refresh: refresh, updateBadges: updateBadges };
})();
