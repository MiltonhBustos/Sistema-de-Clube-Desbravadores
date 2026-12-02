'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

describe('Tier 1 — Area 3: Areas, Catalog Filters & Batch Import', () => {
  let liveSnap;
  let srv;

  before(async () => {
    liveSnap = snapshotLiveDb();
    srv = await startTestServer();
  });

  after(async () => {
    if (srv) await srv.cleanup();
    if (liveSnap) assertLiveDbUnchanged(liveSnap);
  });

  async function loginMilton() {
    const client = srv.createClient();
    const res = await client.post('/api/auth/login', { username: 'milton', password: '123456' });
    assert.equal(res.status, 200);
    return client;
  }

  async function registerUser(username) {
    const client = srv.createClient();
    const res = await client.post('/api/auth/registrar', {
      username,
      nome_completo: `Teste ${username}`,
      password: 'Password123'
    });
    assert.equal(res.status, 201);
    return client;
  }

  it('T1-CAT-01: GET /api/areas returns 10 official areas totaling 254 catalog items and 80 faixa for milton', async () => {
    const client = await loginMilton();
    const res = await client.get('/api/areas');
    assert.equal(res.status, 200);
    assert.equal(res.json.sucesso, true);
    assert.equal(res.json.dados.length, 10);

    const totalCatalogo = res.json.dados.reduce((sum, a) => sum + a.total_catalogo, 0);
    const totalFaixa = res.json.dados.reduce((sum, a) => sum + a.total_faixa, 0);
    assert.equal(totalCatalogo, 254);
    assert.equal(totalFaixa, 80);
  });

  it('T1-CAT-02: full catalog listing (254 items), trimmed names, and area/division/difficulty/search filters', async () => {
    const client = await loginMilton();
    const full = await client.get('/api/catalogo');
    assert.equal(full.status, 200);
    assert.equal(full.json.total, 254);
    assert.equal(full.json.dados.length, 254);

    for (const item of full.json.dados) {
      assert.equal(item.nome, item.nome.trim(), `Catalog item ${item.codigo_dsa} has untrimmed name: ${JSON.stringify(item.nome)}`);
    }

    const adra = await client.get('/api/catalogo?area=ADRA');
    assert.equal(adra.status, 200);
    assert.equal(adra.json.total, 9);
    assert.ok(adra.json.dados.every(i => i.area_nome === 'ADRA'));

    const filtered = await client.get(
      '/api/catalogo?divisao=' + encodeURIComponent('Emergências e Refugiados') +
      '&dificuldade=' + encodeURIComponent('Difícil') +
      '&busca=refugiados'
    );
    assert.equal(filtered.status, 200);
    assert.ok(filtered.json.total >= 1);
    assert.ok(filtered.json.dados.every(i =>
      i.divisao === 'Emergências e Refugiados' &&
      i.dificuldade === 'Difícil' &&
      (i.nome.toLowerCase().includes('refugiados') ||
       i.divisao.toLowerCase().includes('refugiados') ||
       i.codigo_dsa.toLowerCase().includes('refugiados'))
    ));
  });

  it('T1-CAT-03: catalog ownership flags (ja_possui & status_usuario) for milton vs fresh user', async () => {
    const milton = await loginMilton();
    const mCat = await milton.get('/api/catalogo');
    assert.equal(mCat.status, 200);
    const ownedFaixa = mCat.json.dados.filter(i => i.ja_possui && i.status_usuario === 'faixa');
    const ownedMeta = mCat.json.dados.filter(i => i.ja_possui && i.status_usuario === 'meta');
    const unowned = mCat.json.dados.filter(i => !i.ja_possui && i.status_usuario === null);

    assert.equal(ownedFaixa.length, 80);
    assert.equal(ownedMeta.length, 5);
    assert.equal(unowned.length, 169);

    const fresh = await registerUser('cat_fresh_t1');
    const fCat = await fresh.get('/api/catalogo');
    assert.equal(fCat.status, 200);
    assert.equal(fCat.json.total, 254);
    assert.ok(fCat.json.dados.every(i => i.ja_possui === false && i.status_usuario === null));
  });

  it('T1-CAT-04: batch insert as faixa across multiple areas/divisions', async () => {
    const client = await registerUser('lote_faixa_t1');
    const catRes = await client.get('/api/catalogo');
    // Pick 3 items from distinct areas
    const seenAreas = new Set();
    const picked = [];
    for (const item of catRes.json.dados) {
      if (!seenAreas.has(item.area_id)) {
        seenAreas.add(item.area_id);
        picked.push(item.id);
        if (picked.length === 3) break;
      }
    }
    assert.equal(picked.length, 3);

    const res = await client.post('/api/especialidades/lote', {
      catalogo_ids: picked,
      tipo: 'faixa',
      no_sgc: true,
      instrutor: 'Instrutor Teste'
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.sucesso, true);
    assert.equal(res.json.dados.inseridas, 3);
    assert.equal(res.json.dados.promovidas, 0);
    assert.equal(res.json.dados.ignoradas, 0);
    assert.equal(res.json.dados.estatisticas.total_faixa, 3);
    assert.equal(res.json.dados.estatisticas.homologadas_sgc, 3);
  });

  it('T1-CAT-05: batch insert as meta (no_sgc blocked), promotion meta->faixa, and idempotent skip', async () => {
    const client = await registerUser('lote_promote_t1');
    const catRes = await client.get('/api/catalogo');
    const [itemA, itemB] = catRes.json.dados;

    const metaInsert = await client.post('/api/especialidades/lote', {
      catalogo_ids: [itemA.id, itemB.id],
      tipo: 'meta',
      no_sgc: true
    });
    assert.ok(
      metaInsert.status === 400 ||
      (metaInsert.status === 201 && metaInsert.json.dados.inseridas === 2)
    );

    // If strict 400 rejected no_sgc:true on meta, submit cleanly without no_sgc:true
    if (metaInsert.status === 400) {
      const cleanMetaInsert = await client.post('/api/especialidades/lote', {
        catalogo_ids: [itemA.id, itemB.id],
        tipo: 'meta'
      });
      assert.equal(cleanMetaInsert.status, 201);
      assert.equal(cleanMetaInsert.json.dados.inseridas, 2);
    }

    const metas = await client.get('/api/especialidades?tipo=meta');
    assert.equal(metas.json.total, 2);
    for (const m of metas.json.dados) {
      assert.equal(m.tipo, 'meta');
      assert.equal(m.na_faixa, false);
      assert.equal(m.no_sgc, false);
    }

    const promote = await client.post('/api/especialidades/lote', {
      catalogo_ids: [itemA.id, itemB.id],
      tipo: 'faixa',
      no_sgc: false
    });
    assert.equal(promote.status, 201);
    assert.equal(promote.json.dados.promovidas, 2);
    assert.equal(promote.json.dados.inseridas, 0);

    const skip = await client.post('/api/especialidades/lote', {
      catalogo_ids: [itemA.id, itemB.id],
      tipo: 'faixa'
    });
    assert.equal(skip.status, 201);
    assert.equal(skip.json.dados.ignoradas, 2);
    assert.equal(skip.json.dados.inseridas, 0);
    assert.equal(skip.json.dados.promovidas, 0);
  });

  it('T1-CAT-06: batch validation rejects empty, missing, and non-numeric catalogo_ids', async () => {
    const client = await registerUser('lote_invalid_t1');

    for (const payload of [
      { catalogo_ids: [] },
      {},
      { catalogo_ids: ['abc', 'xyz'] }
    ]) {
      const res = await client.post('/api/especialidades/lote', payload);
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(payload)}`);
      assert.equal(res.json.sucesso, false);
      assert.ok(typeof res.json.erro === 'string' && res.json.erro.length > 0);
    }
  });
});
