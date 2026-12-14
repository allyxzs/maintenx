/* MaintenX v0.3.0 — importer.js
 * Importação de CSV de equipamentos e peças (planilha → cadastro).
 * Parser próprio (aspas, CRLF, BOM, ; ou ,), números pt-BR, prévia com
 * erros por linha e duplicados ignorados — nada entra sem confirmação. */
window.MX = window.MX || {};

MX.Importer = (function () {
  'use strict';
  var U = MX.U, V = MX.Valid;

  function parseCSV(text) {
    var s = String(text == null ? '' : text).replace(/^﻿/, '');
    if (!s.trim()) return { headers: [], rows: [] };
    var firstLine = s.split(/\r\n|\r|\n/)[0];
    var delim = (firstLine.split(';').length >= firstLine.split(',').length) ? ';' : ',';
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (quoted) {
        if (c === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else quoted = false;
        } else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        rows.push(row); row = [];
      } else cell += c;
    }
    row.push(cell);
    rows.push(row);
    rows = rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
    if (!rows.length) return { headers: [], rows: [] };
    return {
      headers: rows[0].map(function (h) { return U.norm(h).trim(); }),
      rows: rows.slice(1)
    };
  }

  var ALIASES = {
    code: ['codigo', 'code', 'patrimonio', 'tag'],
    name: ['nome', 'name', 'equipamento', 'peca', 'descricao'],
    category: ['categoria', 'category', 'tipo'],
    maker: ['fabricante', 'maker', 'marca'],
    model: ['modelo', 'model'],
    serial: ['serie', 'numero de serie', 'serial'],
    location: ['localizacao', 'local', 'location'],
    sector: ['setor', 'sector', 'area'],
    installDate: ['instalacao', 'data de instalacao', 'installdate', 'data'],
    hours: ['horas', 'horas de operacao', 'hours'],
    state: ['estado', 'state', 'situacao'],
    criticality: ['criticidade', 'criticality'],
    unit: ['unidade', 'unit', 'un'],
    qty: ['saldo', 'quantidade', 'qty', 'estoque'],
    min: ['minimo', 'estoque minimo', 'min'],
    unitPrice: ['preco', 'preco unitario', 'unitprice', 'valor']
  };

  function indexByField(headers) {
    var idx = {};
    Object.keys(ALIASES).forEach(function (field) {
      for (var i = 0; i < headers.length; i++) {
        if (ALIASES[field].indexOf(headers[i]) !== -1) { idx[field] = i; break; }
      }
    });
    return idx;
  }

  function get(row, idx, field) {
    return idx[field] == null ? '' : U.sanitizeText(row[idx[field]] || '', 200);
  }

  function parseDateBR(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    if (V.isISODate(s)) return s;
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (m) {
      var iso = m[3] + '-' + m[2] + '-' + m[1];
      if (V.isISODate(iso)) return iso;
    }
    return null;
  }

  var STATES = { operacional: 'operacional', manutencao: 'manutencao', 'em manutencao': 'manutencao',
    indisponivel: 'indisponivel', observacao: 'observacao', 'em observacao': 'observacao', desativado: 'desativado' };
  var CRITS = { baixa: 'baixa', media: 'media', alta: 'alta', critica: 'critica' };

  function planEquipment(db, text) {
    var parsed = parseCSV(text), idx = indexByField(parsed.headers);
    var ok = [], errors = [];
    if (idx.code == null || idx.name == null)
      return { ok: [], errors: ['Cabeçalho precisa das colunas "codigo" e "nome".'] };
    var seen = {};
    db.equipment.forEach(function (e) { seen[String(e.code).toUpperCase()] = true; });
    parsed.rows.forEach(function (row, i) {
      var line = i + 2;
      var d = {
        code: get(row, idx, 'code').toUpperCase(),
        name: get(row, idx, 'name'),
        category: get(row, idx, 'category') || 'Importado',
        maker: get(row, idx, 'maker'), model: get(row, idx, 'model'),
        serial: get(row, idx, 'serial'), location: get(row, idx, 'location'),
        sector: get(row, idx, 'sector'),
        installDate: parseDateBR(get(row, idx, 'installDate')),
        hours: get(row, idx, 'hours') === '' ? 0 : V.num(get(row, idx, 'hours')),
        state: STATES[U.norm(get(row, idx, 'state'))] || (get(row, idx, 'state') ? '' : 'operacional'),
        criticality: CRITS[U.norm(get(row, idx, 'criticality'))] || (get(row, idx, 'criticality') ? '' : 'media')
      };
      if (d.installDate === '') d.installDate = U.todayISO();
      if (d.installDate === null) { errors.push('Linha ' + line + ': data de instalação inválida.'); return; }
      if (seen[d.code]) { errors.push('Linha ' + line + ': código ' + d.code + ' já existe (ignorado).'); return; }
      var v = V.validateEquipment(d);
      if (!v.ok) {
        errors.push('Linha ' + line + ': ' + Object.keys(v.errors).map(function (k) { return v.errors[k]; }).join(' '));
        return;
      }
      seen[d.code] = true;
      ok.push(d);
    });
    return { ok: ok, errors: errors };
  }

  function planParts(db, text) {
    var parsed = parseCSV(text), idx = indexByField(parsed.headers);
    var ok = [], errors = [];
    if (idx.code == null || idx.name == null)
      return { ok: [], errors: ['Cabeçalho precisa das colunas "codigo" e "nome".'] };
    var seen = {};
    db.parts.forEach(function (p) { seen[String(p.code).toUpperCase()] = true; });
    parsed.rows.forEach(function (row, i) {
      var line = i + 2;
      function n(field, def) {
        var raw = get(row, idx, field);
        return raw === '' ? def : V.num(raw);
      }
      var d = {
        code: get(row, idx, 'code').toUpperCase(),
        name: get(row, idx, 'name'),
        unit: get(row, idx, 'unit') || 'un',
        qty: n('qty', 0), min: n('min', 0), unitPrice: n('unitPrice', 0),
        location: get(row, idx, 'location')
      };
      if (seen[d.code]) { errors.push('Linha ' + line + ': código ' + d.code + ' já existe (ignorado).'); return; }
      var v = V.validatePart(d);
      if (!v.ok) {
        errors.push('Linha ' + line + ': ' + Object.keys(v.errors).map(function (k) { return v.errors[k]; }).join(' '));
        return;
      }
      seen[d.code] = true;
      ok.push(d);
    });
    return { ok: ok, errors: errors };
  }

  var TEMPLATES = {
    equipamentos: 'codigo;nome;categoria;fabricante;setor;instalacao;horas;estado;criticidade\n' +
      'MT-020;Motor da esteira 3;Motor elétrico;Weg;Produção;15/03/2021;12.400;operacional;alta',
    pecas: 'codigo;nome;unidade;saldo;minimo;preco;localizacao\n' +
      'ROL-6205;Rolamento 6205;un;8;4;32,90;A1-03'
  };

  function dialog(kind, refresh) {
    var UI = MX.UI;
    var isEq = kind === 'equipamentos';
    var m = UI.openModal({
      title: isEq ? 'Importar equipamentos (CSV)' : 'Importar peças (CSV)',
      intro: 'Arquivo com cabeçalho, separador ; ou , e números pt-BR. Duplicados e linhas inválidas são ignorados e listados antes de importar.'
    });
    var tpl = document.createElement('pre');
    tpl.className = 'mx-import-template';
    tpl.textContent = TEMPLATES[kind];
    m.body.appendChild(tpl);
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'text/csv,.csv,text/plain';
    input.className = 'mx-file';
    m.body.appendChild(input);
    var preview = document.createElement('div');
    preview.className = 'mx-import-preview';
    m.body.appendChild(preview);
    var plan = null;
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) { preview.textContent = 'Arquivo muito grande (máximo 2 MB).'; plan = null; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var db = MX.Store.get();
        plan = isEq ? planEquipment(db, String(reader.result)) : planParts(db, String(reader.result));
        preview.textContent = '';
        var sum = document.createElement('p');
        sum.textContent = plan.ok.length + ' registro(s) prontos para importar' +
          (plan.errors.length ? ' · ' + plan.errors.length + ' linha(s) ignoradas:' : '.');
        preview.appendChild(sum);
        plan.errors.slice(0, 12).forEach(function (e) {
          var p = document.createElement('p');
          p.className = 'mx-muted';
          p.textContent = e;
          preview.appendChild(p);
        });
      };
      reader.onerror = function () { preview.textContent = 'Não foi possível ler o arquivo.'; plan = null; };
      reader.readAsText(file);
    });
    m.body.appendChild(UI.actions('Importar', function () { MX.UI.closeModal(); }, function () {
      if (!plan || !plan.ok.length) { UI.toast('Selecione um CSV com registros válidos antes.', 'erro'); return; }
      var items = plan.ok;
      var r = MX.Store.tx(function (dbx) {
        items.forEach(function (d) {
          if (isEq) {
            dbx.equipment.push(Object.assign({ id: U.nextId(dbx, 'EQ'), demo: false, notes: '', updatedAt: U.nowISO() }, d));
          } else {
            var id = U.nextId(dbx, 'PEC');
            dbx.parts.push(Object.assign({ id: id, demo: false, maker: '', notes: '' }, d));
            if (d.qty > 0) {
              dbx.movements.push({
                id: U.nextId(dbx, 'MOV'), demo: false, partId: id, type: 'entrada', qty: d.qty,
                reason: 'Importação CSV', orderId: '', date: U.todayISO(), unitPrice: d.unitPrice,
                totalCost: Math.round(d.qty * d.unitPrice * 100) / 100, user: 'importação'
              });
            }
          }
        });
        return { entity: isEq ? 'equipment' : 'parts', result: items.length };
      });
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      UI.toast(r.result + ' registro(s) importados.');
      refresh(kind);
    }));
  }

  return { parseCSV: parseCSV, planEquipment: planEquipment, planParts: planParts, dialog: dialog };
})();
