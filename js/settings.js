/* MaintenX v0.3.0 — settings.js
 * Configurações: identidade, tema, formatos, regras da Menya,
 * backup (exportar/importar/validar), demonstração e limpeza. */
window.MX = window.MX || {};

MX.Settings = (function () {
  'use strict';
  var U = MX.U, UI = MX.UI;

  function render(container, refresh) {
    var db = MX.Store.get();
    var head = document.createElement('div');
    head.className = 'mx-module-head';
    var h2 = document.createElement('h2');
    h2.textContent = 'Configurações';
    head.appendChild(h2);
    container.appendChild(head);

    /* ---- Identidade ---- */
    var sec1 = section('Identidade da instalação');
    var fEmp = UI.field('Nome da empresa', UI.inputText('empresa', db.settings.empresa));
    var fUni = UI.field('Unidade industrial', UI.inputText('unidade', db.settings.unidade));
    sec1.appendChild(fEmp); sec1.appendChild(fUni);
    var saveId = document.createElement('button');
    saveId.className = 'mx-btn mx-btn-primary';
    saveId.textContent = 'Salvar identidade';
    saveId.addEventListener('click', function () {
      var empresa = U.sanitizeText(fEmp.querySelector('input').value, 120);
      var unidade = U.sanitizeText(fUni.querySelector('input').value, 120);
      var r = MX.Store.tx(function (dbx) {
        dbx.settings.empresa = empresa;
        dbx.settings.unidade = unidade;
        return { entity: 'settings' };
      });
      UI.toast(r.ok ? 'Identidade salva.' : r.error, r.ok ? 'ok' : 'erro');
      if (r.ok) refresh(null);
    });
    sec1.appendChild(saveId);
    container.appendChild(sec1);

    /* ---- Aparência e formatos ---- */
    var sec2 = section('Aparência e formatos');
    var themeBtns = document.createElement('div');
    themeBtns.className = 'mx-theme-row';
    [['claro', 'Tema claro'], ['escuro', 'Tema escuro'], ['auto', 'Seguir o sistema']].forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mx-btn mx-btn-ghost' + (db.settings.tema === t[0] ? ' active' : '');
      b.textContent = t[1];
      b.setAttribute('aria-pressed', db.settings.tema === t[0] ? 'true' : 'false');
      b.addEventListener('click', function () {
        var r = MX.Store.tx(function (dbx) { dbx.settings.tema = t[0]; return { entity: 'settings' }; });
        if (r.ok) { MX.Theme.apply(); refresh(null); }
        else UI.toast(r.error, 'erro');
      });
      themeBtns.appendChild(b);
    });
    sec2.appendChild(themeBtns);
    var fDate = UI.field('Formato de datas', UI.select('formatoData', [
      { value: 'br', label: 'DD/MM/AAAA' },
      { value: 'iso', label: 'AAAA-MM-DD' }
    ], db.settings.formatoData));
    var fCur = UI.field('Moeda', UI.select('moeda', [
      { value: 'BRL', label: 'Real (BRL)' },
      { value: 'USD', label: 'Dólar (USD)' },
      { value: 'EUR', label: 'Euro (EUR)' }
    ], db.settings.moeda));
    sec2.appendChild(fDate);
    sec2.appendChild(fCur);
    var saveFmt = document.createElement('button');
    saveFmt.className = 'mx-btn mx-btn-primary';
    saveFmt.textContent = 'Salvar formatos';
    saveFmt.addEventListener('click', function () {
      var r = MX.Store.tx(function (dbx) {
        dbx.settings.formatoData = fDate.querySelector('select').value;
        dbx.settings.moeda = fCur.querySelector('select').value;
        return { entity: 'settings' };
      });
      UI.toast(r.ok ? 'Formatos salvos.' : r.error, r.ok ? 'ok' : 'erro');
      if (r.ok) refresh(null);
    });
    sec2.appendChild(saveFmt);
    container.appendChild(sec2);

    /* ---- Regras da Menya ---- */
    var sec3 = section('Limites das regras da Menya');
    var intro = document.createElement('p');
    intro.className = 'mx-muted';
    intro.textContent = 'Ajuste os limiares que disparam recomendações. Valores menores tornam a Menya mais sensível.';
    sec3.appendChild(intro);
    var tech = db.settings.tech;
    var defs = [
      ['falhasRecorrentes', 'Falhas recorrentes: nº de ocorrências', 1, 50, '1'],
      ['janelaFalhasDias', 'Janela de recorrência (dias)', 7, 365, '1'],
      ['atrasoAlertaDias', 'Dias de atraso para alerta', 1, 90, '1'],
      ['fatorCusto', 'Fator de aumento de custo (×)', 1.1, 5, '0.1'],
      ['excessoManut', 'Corretivas em 180 d p/ excesso', 2, 100, '1'],
      ['minEstoqueAlerta', 'Tolerância acima do mínimo', 0, 20, '1']
    ];
    var fields = {};
    defs.forEach(function (d) {
      var f = UI.field(d[1], UI.inputText(d[0], tech[d[0]], { type: 'number', min: d[2], step: d[4] }));
      sec3.appendChild(f);
      fields[d[0]] = f;
    });
    var saveTech = document.createElement('button');
    saveTech.className = 'mx-btn mx-btn-primary';
    saveTech.textContent = 'Salvar limites';
    saveTech.addEventListener('click', function () {
      var vals = {}, bad = false;
      defs.forEach(function (d) {
        var n = MX.Valid.num(fields[d[0]].querySelector('input').value);
        if (!isFinite(n) || n < d[2] || n > d[3]) { UI.setError(fields[d[0]], 'Valor inválido (entre ' + d[2] + ' e ' + d[3] + ').'); bad = true; }
        else { UI.setError(fields[d[0]], ''); vals[d[0]] = n; }
      });
      if (bad) { UI.toast('Corrija os limites destacados.', 'erro'); return; }
      var r = MX.Store.tx(function (dbx) {
        Object.keys(vals).forEach(function (k) { dbx.settings.tech[k] = vals[k]; });
        return { entity: 'settings' };
      });
      UI.toast(r.ok ? 'Limites salvos. A Menya reavaliará os dados.' : r.error, r.ok ? 'ok' : 'erro');
      if (r.ok) refresh(null);
    });
    sec3.appendChild(saveTech);
    container.appendChild(sec3);

    /* ---- Backup ---- */
    var sec4 = section('Backup e restauração');
    var bIntro = document.createElement('p');
    bIntro.className = 'mx-muted';
    bIntro.textContent = 'Os dados vivem apenas neste navegador (localStorage). Exporte backups regularmente — limpar os dados do site apaga tudo.';
    sec4.appendChild(bIntro);
    var rowB = document.createElement('div');
    rowB.className = 'mx-row-actions';
    var bExp = document.createElement('button');
    bExp.className = 'mx-btn mx-btn-primary';
    bExp.textContent = 'Exportar backup (JSON)';
    bExp.addEventListener('click', function () {
      var payload = MX.Store.exportBackup();
      var ok = U.download('maintenx-backup-' + U.todayISO() + '.json', JSON.stringify(payload, null, 2), 'application/json');
      UI.toast(ok ? 'Backup exportado.' : 'Não foi possível exportar.', ok ? 'ok' : 'erro');
    });
    rowB.appendChild(bExp);
    var bImp = document.createElement('button');
    bImp.className = 'mx-btn mx-btn-ghost';
    bImp.textContent = 'Importar backup';
    bImp.addEventListener('click', function () { importDialog(refresh); });
    rowB.appendChild(bImp);
    sec4.appendChild(rowB);
    container.appendChild(sec4);

    /* ---- Dados demonstrativos ---- */
    var sec5 = section('Dados demonstrativos');
    var hasDemo = MX.Seed.hasDemo(db);
    var dIntro = document.createElement('p');
    dIntro.className = 'mx-muted';
    dIntro.textContent = hasDemo
      ? 'A demonstração está carregada (registros marcados como demo). Você pode removê-la a qualquer momento; ela não será recriada automaticamente.'
      : (db.demoRemoved ? 'A demonstração foi removida anteriormente e não será recriada automaticamente. Você pode restaurá-la abaixo.' : 'Carregue um conjunto coerente de dados fictícios (equipamentos, ordens, planos, peças) para explorar o sistema.');
    sec5.appendChild(dIntro);
    var rowD = document.createElement('div');
    rowD.className = 'mx-row-actions';
    if (hasDemo) {
      var bDel = document.createElement('button');
      bDel.className = 'mx-btn mx-btn-ghost';
      bDel.textContent = 'Remover dados demonstrativos';
      bDel.addEventListener('click', function () {
        UI.confirm({
          title: 'Remover dados demonstrativos?',
          message: 'Todos os registros marcados como demo serão excluídos. Seus próprios cadastros são preservados. A demonstração não será recriada automaticamente.',
          confirmLabel: 'Remover demo',
          onConfirm: function () {
            var r = MX.Seed.clearDemo();
            UI.toast(r.ok ? 'Demonstração removida.' : r.error, r.ok ? 'ok' : 'erro');
            refresh(null);
          }
        });
      });
      rowD.appendChild(bDel);
    } else {
      var bLoad = document.createElement('button');
      bLoad.className = 'mx-btn mx-btn-ghost';
      bLoad.textContent = 'Carregar demonstração';
      bLoad.addEventListener('click', function () {
        UI.confirm({
          title: 'Carregar dados demonstrativos?',
          message: 'Serão criados equipamentos, técnicos, ordens, planos, peças e leituras fictícios (marcados como demo). Seus dados não são afetados.',
          confirmLabel: 'Carregar demo',
          onConfirm: function () {
            var r = MX.Seed.load();
            UI.toast(r.ok ? 'Demonstração carregada.' : r.error, r.ok ? 'ok' : 'erro');
            refresh(null);
          }
        });
      });
      rowD.appendChild(bLoad);
    }
    sec5.appendChild(rowD);
    container.appendChild(sec5);

    /* ---- Zona de risco ---- */
    var sec6 = section('Limpeza de dados', true);
    var wIntro = document.createElement('p');
    wIntro.className = 'mx-muted';
    wIntro.textContent = 'Apaga TODOS os dados locais (cadastros, ordens, estoque, configurações). Exporte um backup antes.';
    sec6.appendChild(wIntro);
    var bReset = document.createElement('button');
    bReset.className = 'mx-btn mx-btn-danger';
    bReset.textContent = 'Apagar todos os dados locais';
    bReset.addEventListener('click', function () {
      UI.confirm({
        title: 'Apagar todos os dados?',
        message: 'Esta ação é irreversível. Todos os cadastros, ordens, planos, peças e configurações locais serão removidos.',
        confirmLabel: 'Apagar tudo', danger: true,
        onConfirm: function () {
          var r = MX.Store.resetAll();
          if (!r.ok) { UI.toast(r.error, 'erro'); return; }
          MX.Theme.apply();
          UI.toast('Dados locais apagados.');
          refresh(null);
        }
      });
    });
    sec6.appendChild(bReset);
    container.appendChild(sec6);

    var lim = document.createElement('p');
    lim.className = 'mx-footnote';
    lim.textContent = 'Limitações do localStorage: os dados não sincronizam entre dispositivos ou navegadores, podem ser perdidos se os dados do site forem limpos e não há proteção contra acesso local ao computador. Para uso sério, exporte backups com frequência.';
    container.appendChild(lim);
  }

  function section(title, danger) {
    var s = document.createElement('section');
    s.className = 'mx-settings-section' + (danger ? ' danger' : '');
    var h3 = document.createElement('h3');
    h3.textContent = title;
    s.appendChild(h3);
    return s;
  }

  /* Importação de backup com validação + confirmação */
  function importDialog(refresh) {
    var m = UI.openModal({
      title: 'Importar backup',
      intro: 'Selecione um arquivo JSON exportado pelo MaintenX. O conteúdo atual será substituído após sua confirmação.'
    });
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.className = 'mx-file';
    m.body.appendChild(input);
    var preview = document.createElement('p');
    preview.className = 'mx-muted';
    m.body.appendChild(preview);
    var parsed = null;
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        preview.textContent = 'Arquivo muito grande (máximo 5 MB).';
        parsed = null;
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          parsed = JSON.parse(String(reader.result));
          var check = MX.Valid.validateBackup(parsed);
          if (check.ok) {
            var d = parsed.data;
            preview.textContent = 'Backup válido · esquema ' + parsed.schema + ' · ' + d.equipment.length + ' equipamento(s), ' + d.orders.length + ' ordem(ns), ' + d.parts.length + ' peça(s), exportado em ' + U.fmtDateTime(parsed.exportedAt) + '.';
          } else {
            preview.textContent = check.error;
            parsed = null;
          }
        } catch (e) {
          preview.textContent = 'Arquivo inválido: não é um JSON legível.';
          parsed = null;
        }
      };
      reader.onerror = function () {
        preview.textContent = 'Não foi possível ler o arquivo.';
        parsed = null;
      };
      reader.readAsText(file);
    });
    m.body.appendChild(UI.actions('Substituir dados', function () { MX.UI.closeModal(); }, function () {
      if (!parsed) { UI.toast('Selecione um arquivo de backup válido antes.', 'erro'); return; }
      var r = MX.Store.importBackup(parsed);
      if (!r.ok) { UI.toast(r.error, 'erro'); return; }
      MX.UI.closeModal();
      MX.Theme.apply();
      UI.toast('Backup importado com sucesso.');
      refresh(null);
    }));
  }

  return { render: render, importDialog: importDialog };
})();
