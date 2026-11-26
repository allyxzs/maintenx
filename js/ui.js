/* MaintenX v0.2.0 — ui.js
 * Componentes de interface: modal acessível, toasts, confirmação,
 * tooltips, skeleton de carregamento e helpers de formulário.
 * Todo conteúdo dinâmico entra por textContent/createElement (sem innerHTML). */
window.MX = window.MX || {};

MX.UI = (function () {
  'use strict';
  var U = MX.U;
  var lastFocus = null;

  /* ---------- Modal ---------- */
  function openModal(opts) {
    closeModal();
    var back = document.createElement('div');
    back.className = 'mx-modal-backdrop';
    back.setAttribute('role', 'presentation');
    var box = document.createElement('div');
    box.className = 'mx-modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    var title = opts.title || '';
    var h = document.createElement('h2');
    h.textContent = title;
    box.appendChild(h);
    if (opts.intro) {
      var p = document.createElement('p');
      p.className = 'mx-modal-intro';
      p.textContent = opts.intro;
      box.appendChild(p);
    }
    var body = document.createElement('div');
    body.className = 'mx-modal-body';
    box.appendChild(body);
    back.appendChild(box);
    document.body.appendChild(back);
    lastFocus = document.activeElement;

    function close() { closeModal(); }
    back.addEventListener('mousedown', function (e) { if (e.target === back) close(); });
    document.addEventListener('keydown', escListener);
    if (opts.onClose) back._onClose = opts.onClose;
    /* foco inicial no primeiro campo */
    var first = body.querySelector('input, select, textarea, button');
    setTimeout(function () { (first || box).focus(); }, 30);
    return { backdrop: back, body: body, box: box, close: close };
  }

  function escListener(e) { if (e.key === 'Escape') closeModal(); }

  function closeModal() {
    var back = document.querySelector('.mx-modal-backdrop');
    if (!back) return;
    if (back._onClose) { try { back._onClose(); } catch (e) { /* noop */ } }
    document.removeEventListener('keydown', escListener);
    back.parentNode.removeChild(back);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- Formulário dentro de modal ---------- */
  function field(labelText, inputEl) {
    var wrap = document.createElement('label');
    wrap.className = 'mx-field';
    var span = document.createElement('span');
    span.textContent = labelText;
    wrap.appendChild(span);
    wrap.appendChild(inputEl);
    var err = document.createElement('small');
    err.className = 'mx-field-error';
    err.setAttribute('role', 'alert');
    wrap.appendChild(err);
    return wrap;
  }
  function setError(wrap, msg) {
    var err = wrap.querySelector('.mx-field-error');
    if (err) err.textContent = msg || '';
    wrap.classList.toggle('has-error', !!msg);
  }
  function inputText(name, value, attrs) {
    var i = document.createElement('input');
    i.type = (attrs && attrs.type) || 'text';
    i.name = name;
    i.value = value == null ? '' : value;
    if (attrs && attrs.placeholder) i.placeholder = attrs.placeholder;
    if (attrs && attrs.required) i.required = true;
    if (attrs && attrs.min != null) i.min = attrs.min;
    if (attrs && attrs.step != null) i.step = attrs.step;
    return i;
  }
  function inputArea(name, value) {
    var t = document.createElement('textarea');
    t.name = name;
    t.value = value == null ? '' : value;
    t.rows = 3;
    return t;
  }
  function select(name, options, value) {
    var s = document.createElement('select');
    s.name = name;
    options.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o.value;
      op.textContent = o.label;
      if (o.value === value) op.selected = true;
      s.appendChild(op);
    });
    return s;
  }

  function actions(saveLabel, onCancel, onSave, danger) {
    var row = document.createElement('div');
    row.className = 'mx-modal-actions';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'mx-btn mx-btn-ghost';
    cancel.textContent = 'Cancelar';
    cancel.addEventListener('click', onCancel);
    var save = document.createElement('button');
    save.type = 'button';
    save.className = 'mx-btn mx-btn-primary' + (danger ? ' mx-btn-danger' : '');
    save.textContent = saveLabel;
    save.addEventListener('click', onSave);
    row.appendChild(cancel);
    row.appendChild(save);
    return row;
  }

  /* ---------- Toast ---------- */
  function toast(msg, type) {
    var region = document.querySelector('.mx-toasts');
    if (!region) {
      region = document.createElement('div');
      region.className = 'mx-toasts';
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    var t = document.createElement('div');
    t.className = 'mx-toast ' + (type || 'ok');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    region.appendChild(t);
    setTimeout(function () {
      t.classList.add('out');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
    }, 3200);
  }

  /* ---------- Confirmação ---------- */
  function confirm(opts) {
    var m = openModal({
      title: opts.title || 'Confirmar ação',
      intro: opts.message || '',
      onClose: opts.onCancel
    });
    var row = actions(opts.confirmLabel || 'Confirmar', function () { closeModal(); }, function () {
      closeModal();
      opts.onConfirm();
    }, opts.danger);
    m.body.appendChild(row);
  }

  /* ---------- Vazio / carregando ---------- */
  function emptyState(title, hint, action) {
    var d = document.createElement('div');
    d.className = 'mx-empty';
    var icon = document.createElement('div');
    icon.className = 'mx-empty-icon';
    icon.textContent = '◇';
    var h = document.createElement('h3');
    h.textContent = title;
    d.appendChild(icon); d.appendChild(h);
    if (hint) {
      var p = document.createElement('p');
      p.textContent = hint;
      d.appendChild(p);
    }
    if (action && action.label) {
      var b = document.createElement('button');
      b.className = 'mx-btn mx-btn-primary';
      b.textContent = action.label;
      b.addEventListener('click', action.onClick);
      d.appendChild(b);
    }
    return d;
  }

  function skeleton(rows) {
    var d = document.createElement('div');
    d.className = 'mx-skeleton';
    for (var i = 0; i < (rows || 3); i++) {
      var bar = document.createElement('div');
      bar.className = 'mx-skel-bar';
      bar.style.width = (90 - i * 12) + '%';
      d.appendChild(bar);
    }
    return d;
  }

  /* ---------- Tooltip (title nativo + aria-label) ---------- */
  function tip(el, text) {
    el.setAttribute('title', text);
    el.setAttribute('aria-label', text);
    return el;
  }

  /* Tabela base com cabeçalho e corpo vazios */
  function table(headers) {
    var wrap = document.createElement('div');
    wrap.className = 'mx-table-wrap';
    var t = document.createElement('table');
    var thead = document.createElement('thead');
    var tr = document.createElement('tr');
    headers.forEach(function (h) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = h;
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    var tbody = document.createElement('tbody');
    t.appendChild(thead); t.appendChild(tbody);
    wrap.appendChild(t);
    return { wrap: wrap, tbody: tbody, table: t };
  }

  function row(cells) {
    var tr = document.createElement('tr');
    cells.forEach(function (c) {
      var td = document.createElement('td');
      if (c instanceof Node) td.appendChild(c);
      else td.textContent = c == null ? '—' : c;
      tr.appendChild(td);
    });
    return tr;
  }

  function chip(text, cls) {
    var s = document.createElement('span');
    s.className = 'mx-chip ' + (cls || '');
    s.textContent = text;
    return s;
  }

  function link(text, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mx-link';
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  return {
    openModal: openModal, closeModal: closeModal,
    field: field, setError: setError, inputText: inputText, inputArea: inputArea,
    select: select, actions: actions, toast: toast, confirm: confirm,
    emptyState: emptyState, skeleton: skeleton, tip: tip,
    table: table, row: row, chip: chip, link: link
  };
})();
