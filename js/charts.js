/* MaintenX v0.2.0 — charts.js
 * Gráficos em SVG puro (sem bibliotecas): barras, linha/área e rosca.
 * Todos com role/aria-label e cores temáticas via currentColor. */
window.MX = window.MX || {};

MX.Charts = (function () {
  'use strict';
  var U = MX.U;

  /* Gráfico de barras simples */
  function bars(items, opts) {
    opts = opts || {};
    var W = opts.width || 560, H = opts.height || 190, pad = 28;
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', opts.label || 'Gráfico de barras');
    var bw = (W - pad * 2) / items.length;
    items.forEach(function (it, i) {
      var h = (it.value / max) * (H - pad - 24);
      var x = pad + i * bw + bw * 0.18;
      var y = H - 24 - h;
      var r = document.createElementNS(svgNS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y);
      r.setAttribute('width', bw * 0.64);
      r.setAttribute('height', Math.max(h, it.value > 0 ? 3 : 0));
      r.setAttribute('rx', '3');
      r.setAttribute('class', 'ch-bar' + (it.cls ? ' ' + it.cls : ''));
      var tt = document.createElementNS(svgNS, 'title');
      tt.textContent = it.label + ': ' + it.text;
      r.appendChild(tt);
      svg.appendChild(r);
      var tx = document.createElementNS(svgNS, 'text');
      tx.setAttribute('x', pad + i * bw + bw / 2);
      tx.setAttribute('y', H - 8);
      tx.setAttribute('text-anchor', 'middle');
      tx.setAttribute('class', 'ch-axis');
      tx.textContent = it.label;
      svg.appendChild(tx);
      var tv = document.createElementNS(svgNS, 'text');
      tv.setAttribute('x', pad + i * bw + bw / 2);
      tv.setAttribute('y', Math.max(y - 5, 12));
      tv.setAttribute('text-anchor', 'middle');
      tv.setAttribute('class', 'ch-value');
      tv.textContent = it.text;
      svg.appendChild(tv);
    });
    return svg;
  }

  /* Linha/área */
  function line(points, opts) {
    opts = opts || {};
    var W = opts.width || 560, H = opts.height || 190, padL = 44, padB = 24, padT = 12;
    var vals = points.map(function (p) { return p.value == null ? 0 : p.value; });
    var max = Math.max.apply(null, vals.concat([1]));
    var min = 0;
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', opts.label || 'Gráfico de linha');
    var innerW = W - padL - 12, innerH = H - padT - padB;
    function x(i) { return padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW); }
    function y(v) { return padT + innerH - (v / max) * innerH; }
    /* grid + eixo y */
    [0, 0.5, 1].forEach(function (f) {
      var gy = padT + innerH * f;
      var gl = document.createElementNS(svgNS, 'line');
      gl.setAttribute('x1', padL); gl.setAttribute('x2', W - 12);
      gl.setAttribute('y1', gy); gl.setAttribute('y2', gy);
      gl.setAttribute('class', 'ch-grid');
      svg.appendChild(gl);
      var lb = document.createElementNS(svgNS, 'text');
      lb.setAttribute('x', padL - 6); lb.setAttribute('y', gy + 3);
      lb.setAttribute('text-anchor', 'end');
      lb.setAttribute('class', 'ch-axis');
      lb.textContent = opts.yFmt ? opts.yFmt(max * (1 - f)) : String(Math.round(max * (1 - f)));
      svg.appendChild(lb);
    });
    var anyData = points.some(function (p) { return p.value != null; });
    if (anyData) {
      var d = '', first = -1, last = -1;
      points.forEach(function (p, i) {
        if (p.value == null) return;
        if (first === -1) first = i;
        last = i;
        d += (d ? ' L' : 'M') + x(i).toFixed(1) + ',' + y(p.value).toFixed(1);
      });
      if (first !== last) {
        var area = document.createElementNS(svgNS, 'path');
        area.setAttribute('d', d + ' L' + x(last).toFixed(1) + ',' + (padT + innerH) + ' L' + x(first).toFixed(1) + ',' + (padT + innerH) + ' Z');
        area.setAttribute('class', 'ch-area');
        svg.appendChild(area);
      }
      var path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', 'ch-line');
      svg.appendChild(path);
      points.forEach(function (p, i) {
        if (p.value == null) return;
        var c = document.createElementNS(svgNS, 'circle');
        c.setAttribute('cx', x(i)); c.setAttribute('cy', y(p.value));
        c.setAttribute('r', '3.5');
        c.setAttribute('class', 'ch-dot');
        var tt = document.createElementNS(svgNS, 'title');
        tt.textContent = p.label + ': ' + (p.text == null ? 'Dados insuficientes' : p.text);
        c.appendChild(tt);
        svg.appendChild(c);
      });
    }
    points.forEach(function (p, i) {
      if (points.length > 14 && i % 2 === 1) return;
      var tx = document.createElementNS(svgNS, 'text');
      tx.setAttribute('x', x(i));
      tx.setAttribute('y', H - 6);
      tx.setAttribute('text-anchor', 'middle');
      tx.setAttribute('class', 'ch-axis');
      tx.textContent = p.label;
      svg.appendChild(tx);
    });
    if (!anyData) {
      var t = document.createElementNS(svgNS, 'text');
      t.setAttribute('x', W / 2); t.setAttribute('y', H / 2);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('class', 'ch-axis');
      t.textContent = 'Dados insuficientes para o gráfico';
      svg.appendChild(t);
    }
    return svg;
  }

  /* Rosca (distribuição) */
  function donut(items, opts) {
    opts = opts || {};
    var size = opts.size || 170, r = size / 2 - 14, cx = size / 2, cy = size / 2;
    var total = items.reduce(function (a, b) { return a + b.value; }, 0);
    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', opts.label || 'Gráfico de distribuição');
    if (!total) {
      var t0 = document.createElementNS(svgNS, 'text');
      t0.setAttribute('x', cx); t0.setAttribute('y', cy + 4);
      t0.setAttribute('text-anchor', 'middle');
      t0.setAttribute('class', 'ch-axis');
      t0.textContent = 'Sem dados';
      svg.appendChild(t0);
      return svg;
    }
    var a0 = -Math.PI / 2;
    items.forEach(function (it) {
      if (!it.value) return;
      var frac = it.value / total;
      var a1 = a0 + frac * Math.PI * 2;
      var large = frac > 0.5 ? 1 : 0;
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      var p = document.createElementNS(svgNS, 'path');
      p.setAttribute('d', 'M' + cx + ',' + cy + ' L' + x0.toFixed(2) + ',' + y0.toFixed(2) + ' A' + r + ',' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(2) + ',' + y1.toFixed(2) + ' Z');
      p.setAttribute('class', 'ch-slice ' + (it.cls || ''));
      var tt = document.createElementNS(svgNS, 'title');
      tt.textContent = it.label + ': ' + it.value + ' (' + Math.round(frac * 100) + '%)';
      p.appendChild(tt);
      svg.appendChild(p);
      a0 = a1;
    });
    var hole = document.createElementNS(svgNS, 'circle');
    hole.setAttribute('cx', cx); hole.setAttribute('cy', cy);
    hole.setAttribute('r', r * 0.55);
    hole.setAttribute('class', 'ch-hole');
    svg.appendChild(hole);
    var t = document.createElementNS(svgNS, 'text');
    t.setAttribute('x', cx); t.setAttribute('y', cy + 5);
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('class', 'ch-center');
    t.textContent = String(total);
    svg.appendChild(t);
    return svg;
  }

  return { bars: bars, line: line, donut: donut };
})();
