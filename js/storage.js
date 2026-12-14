/* MaintenX v0.3.0 — storage.js
 * Camada central de persistência em localStorage.
 * Schema versionado, migração, validação de leitura, backup/restore. */
window.MX = window.MX || {};

MX.Store = (function () {
  'use strict';

  var U = MX.U;
  var KEY = 'maintenx.v1';
  var SCHEMA = 2;

  function defaults() {
    return {
      settings: {
        empresa: 'Indústria Meridiano S.A.',
        unidade: 'Unidade Campinas',
        tema: 'escuro',
        formatoData: 'br',
        moeda: 'BRL',
        tech: { /* limites das regras da Menya */
          falhasRecorrentes: 3,
          janelaFalhasDias: 45,
          atrasoAlertaDias: 3,
          margemCustoMeses: 3,
          fatorCusto: 1.5,
          excessoManut: 8,
          minEstoqueAlerta: 1
        }
      },
      demoLoaded: false,
      demoRemoved: false,
      /* leituras de contadores independentes (ex.: horas de operação por equipamento) */
      counters: {},
      equipment: [],
      technicians: [],
      orders: [],
      plans: [],
      parts: [],
      movements: [],
      alertsRead: [],
      menyaDismissed: [],
      meta: { schema: SCHEMA, seq: {}, createdAt: U.nowISO(), updatedAt: null }
    };
  }

  /* --- detecção e recuperação de dados corrompidos --- */
  function tryParse(raw) {
    try { return { ok: true, data: JSON.parse(raw) }; }
    catch (e) { return { ok: false, error: e && e.message }; }
  }

  function isHealthy(db) {
    if (!db || typeof db !== 'object') return false;
    if (db.meta && db.meta.schema && (db.meta.schema < 1 || db.meta.schema > SCHEMA)) return false;
    var lists = ['equipment', 'technicians', 'orders', 'plans', 'parts', 'movements'];
    for (var i = 0; i < lists.length; i++) {
      if (!Array.isArray(db[lists[i]])) return false;
      for (var j = 0; j < db[lists[i]].length; j++) {
        var r = db[lists[i]][j];
        if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string') return false;
      }
    }
    return !!(db.settings && typeof db.settings === 'object' && !Array.isArray(db.settings) &&
      db.meta && typeof db.meta === 'object' && !Array.isArray(db.meta));
  }

  function read() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return { db: defaults(), restored: true, reason: 'storage-blocked' }; }
    if (!raw) return { db: defaults(), fresh: true };
    var parsed = tryParse(raw);
    if (!parsed.ok || !isHealthy(parsed.data)) {
      /* corrompido: arquiva e recomeça limpo, sem apagar a evidência */
      try { localStorage.setItem(KEY + '.corrupt.' + Date.now(), raw); } catch (e2) { /* best effort */ }
      return { db: defaults(), restored: true, reason: 'corrupted' };
    }
    return { db: migrate(parsed.data) };
  }

  function migrate(db) {
    /* v1 → v2: planos por horas ganham lastDoneHours (base do contador).
       Plano antigo sem base fica null = "sem base" até a próxima execução —
       a migração não inventa um vencimento que não conhece. */
    if (!db.settings || typeof db.settings !== 'object' || Array.isArray(db.settings)) db.settings = {};
    if (!db.settings.tech || typeof db.settings.tech !== 'object' || Array.isArray(db.settings.tech)) db.settings.tech = {};
    var d = defaults();
    Object.keys(d.settings).forEach(function (k) {
      if (db.settings[k] === undefined) db.settings[k] = d.settings[k];
    });
    if (db.settings.tech) {
      Object.keys(d.settings.tech).forEach(function (k) {
        if (db.settings.tech[k] === undefined) db.settings.tech[k] = d.settings.tech[k];
      });
    }
    if (!db.counters || typeof db.counters !== 'object' || Array.isArray(db.counters)) db.counters = {};
    Object.keys(db.counters).forEach(function (k) { if (!Array.isArray(db.counters[k])) delete db.counters[k]; });
    if (!Array.isArray(db.alertsRead)) db.alertsRead = [];
    if (!Array.isArray(db.menyaDismissed)) db.menyaDismissed = [];
    (db.plans || []).forEach(function (p) {
      if (p.frequencyType === 'horas' && p.lastDoneHours === undefined) p.lastDoneHours = null;
    });
    db.demoLoaded = !!db.demoLoaded;
    db.demoRemoved = !!db.demoRemoved;
    if (!db.meta || typeof db.meta !== 'object' || Array.isArray(db.meta)) db.meta = {};
    db.meta.schema = SCHEMA;
    if (!db.meta.seq || typeof db.meta.seq !== 'object' || Array.isArray(db.meta.seq)) db.meta.seq = {};
    return db;
    }

  var cache = null;

  function get() {
    if (!cache) {
      var r = read();
      cache = r.db;
      if (r.restored) MX.U.emit('store:recovered', r.reason);
      if (r.fresh) MX.U.emit('store:fresh');
    }
    return cache;
  }

  function persist() {
    get();
    cache.meta.updatedAt = U.nowISO();
    try {
      localStorage.setItem(KEY, JSON.stringify(cache));
      return { ok: true };
    } catch (e) {
      /* cota excedida, storage bloqueado (modo privado), etc. */
      return { ok: false, error: 'Não foi possível salvar os dados (' + (e && e.name) + '). Suas alterações valem apenas nesta sessão.' };
    }
  }

  /* Transação: muta o banco, tenta persistir; em falha, reverte. */
  function tx(mutator) {
    var snapshot = JSON.stringify(get());
    var result;
    try {
      result = mutator(cache);
    } catch (e) {
      cache = JSON.parse(snapshot);
      return { ok: false, error: 'Operação inválida: ' + (e && e.message) };
    }
    var saved = persist();
    if (!saved.ok) {
      cache = JSON.parse(snapshot);
      return { ok: false, error: saved.error };
    }
    U.emit('data', { entity: (result && result.entity) || null });
    return { ok: true, result: result && result.result };
  }

  /* --- Backup --- */
  function exportBackup() {
    var db = get();
    return {
      app: 'MaintenX',
      kind: 'backup',
      schema: SCHEMA,
      exportedAt: U.nowISO(),
      data: JSON.parse(JSON.stringify(db))
    };
  }

  function importBackup(parsed) {
    var check = MX.Valid.validateBackup(parsed);
    if (!check.ok) return check;
    var snapshot = JSON.stringify(get());
    try {
      var db = migrate(JSON.parse(JSON.stringify(check.data)));
      db.meta.schema = SCHEMA;
      if (db.meta.updatedAt === undefined) db.meta.updatedAt = null;
      cache = db;
      var saved = persist();
      if (!saved.ok) { cache = JSON.parse(snapshot); return saved; }
      U.emit('data', { entity: 'backup' });
      return { ok: true };
    } catch (e) {
      cache = JSON.parse(snapshot);
      return { ok: false, error: 'Falha ao importar: ' + (e && e.message) };
    }
  }

  function resetAll() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    cache = defaults();
    var saved = persist();
    U.emit('data', { entity: 'reset' });
    return saved;
  }

  function storageAvailable() {
    try {
      var k = '__mx_probe__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }

  return {
    KEY: KEY, SCHEMA: SCHEMA,
    get: get, tx: tx, persist: persist,
    exportBackup: exportBackup, importBackup: importBackup,
    resetAll: resetAll, storageAvailable: storageAvailable,
    defaults: defaults
  };
})();
