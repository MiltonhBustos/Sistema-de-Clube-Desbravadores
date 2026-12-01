'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

describe('Tier 1 — Area 2: Specialties R3 (80 Faixa + 5 Meta Separation), Homologation, Mestrados & CSV', () => {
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

  async function loginMilton(targetSrv = srv) {
    const client = targetSrv.createClient();
    const res = await client.post('/api/auth/login', { username: 'milton', password: '123456' });
    assert.equal(res.status, 200);
    return client;
  }

  async function registerUser(username, targetSrv = srv) {
    const client = targetSrv.createClient();
    const res = await client.post('/api/auth/registrar', {
      username,
      nome_completo: `Teste ${username}`,
      password: 'Password123'
    });
    assert.equal(res.status, 201);
    return client;
  }

  it('T1-ESP-01: R3 strict separation of 80 faixa + 5 meta on seeded milton', async () => {
    const client = await loginMilton();

    const stats = await client.get('/api/estatisticas');
    assert.equal(stats.status, 200);
    assert.equal(stats.json.dados.total_faixa, 80);
    assert.notEqual(stats.json.dados.total_faixa, 85);
    assert.equal(stats.json.dados.homologadas_sgc, 70);
    assert.equal(stats.json.dados.pendentes_sgc, 10);
    assert.equal(stats.json.dados.metas_ativas, 5);
    assert.equal(stats.json.dados.mestrados_conquistados, 6);
    assert.equal(stats.json.dados.classes_investidas, 6);

    const faixa = await client.get('/api/especialidades?tipo=faixa');
    assert.equal(faixa.status, 200);
    assert.equal(faixa.json.total, 80);
    assert.equal(faixa.json.dados.length, 80);
    for (const item of faixa.json.dados) {
      assert.equal(item.tipo, 'faixa');
      assert.equal(item.na_faixa, true);
    }

    const metas = await client.get('/api/especialidades?tipo=meta');
    assert.equal(metas.status, 200);
    assert.equal(metas.json.total, 5);
    assert.equal(metas.json.dados.length, 5);
    for (const item of metas.json.dados) {
      assert.equal(item.tipo, 'meta');
      assert.equal(item.na_faixa, false);
      assert.equal(item.no_sgc, false);
    }
  });

  it('T1-ESP-02: create faixa vs meta with SGC guard and validation checks', async () => {
    const client = await registerUser('esp_create_t1');

    const createFaixa = await client.post('/api/especialidades', {
      nome: 'Astronomia Avançada Teste',
      area_id: 10,
      dificuldade: 'Médio',
      tipo: 'faixa',
      no_sgc: false
    });
    assert.equal(createFaixa.status, 201);
    assert.equal(createFaixa.json.dados.tipo, 'faixa');
    assert.equal(createFaixa.json.dados.na_faixa, true);
    assert.equal(createFaixa.json.dados.no_sgc, false);

    let stats = await client.get('/api/estatisticas');
    assert.equal(stats.json.dados.total_faixa, 1);
    assert.equal(stats.json.dados.metas_ativas, 0);

    // Creating meta with no_sgc: true must either reject 400 or force no_sgc: false, na_faixa: false
    const createMeta = await client.post('/api/especialidades', {
      nome: 'Meta Com SGC Falso',
      area_id: 1,
      tipo: 'meta',
      no_sgc: true
    });
    assert.ok(
      createMeta.status === 400 ||
      (createMeta.status === 201 &&
        createMeta.json.dados.tipo === 'meta' &&
        createMeta.json.dados.na_faixa === false &&
        createMeta.json.dados.no_sgc === false),
      `Unexpected response creating meta with no_sgc=true: status=${createMeta.status} body=${createMeta.rawText}`
    );

    const dup = await client.post('/api/especialidades', {
      nome: 'astronomia avançada teste',
      area_id: 10,
      dificuldade: 'Médio',
      tipo: 'faixa'
    });
    assert.equal(dup.status, 400);
    assert.equal(dup.json.sucesso, false);

    const missingName = await client.post('/api/especialidades', { area_id: 1 });
    assert.equal(missingName.status, 400);

    const invalidArea = await client.post('/api/especialidades', {
      nome: 'Area Invalida',
      area_id: 9999
    });
    assert.equal(invalidArea.status, 400);

    const invalidDiff = await client.post('/api/especialidades', {
      nome: 'Dificuldade Invalida',
      area_id: 1,
      dificuldade: 'Impossivel'
    });
    assert.equal(invalidDiff.status, 400);
  });

  it('T1-ESP-03: read, filter, update and delete individual specialties', async () => {
    const miltonClient = await loginMilton();
    const pending = await miltonClient.get('/api/especialidades?tipo=faixa&sgc=0');
    assert.equal(pending.status, 200);
    assert.equal(pending.json.total, 10);

    const searchAcamp = await miltonClient.get('/api/especialidades?busca=Acampamento');
    assert.equal(searchAcamp.status, 200);
    assert.ok(searchAcamp.json.total >= 7);
    assert.ok(searchAcamp.json.dados.every(e =>
      e.nome.toLowerCase().includes('acampamento') ||
      (e.observacoes || '').toLowerCase().includes('acampamento')
    ));

    const client = await registerUser('esp_crud_t1');
    const created = await client.post('/api/especialidades', {
      nome: 'Especialidade CRUD Teste',
      area_id: 1,
      dificuldade: 'Fácil',
      tipo: 'faixa'
    });
    assert.equal(created.status, 201);
    const id = created.json.dados.id;

    const getOwn = await client.get(`/api/especialidades/${id}`);
    assert.equal(getOwn.status, 200);
    assert.equal(getOwn.json.dados.nome, 'Especialidade CRUD Teste');

    const getMissing = await client.get('/api/especialidades/999999');
    assert.equal(getMissing.status, 404);

    const updated = await client.put(`/api/especialidades/${id}`, {
      instrutor: 'Instrutor Pedro',
      observacoes: 'Concluída com êxito',
      dificuldade: 'Difícil'
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.dados.instrutor, 'Instrutor Pedro');
    assert.equal(updated.json.dados.observacoes, 'Concluída com êxito');
    assert.equal(updated.json.dados.dificuldade, 'Difícil');

    // Converting to meta must never leave no_sgc === true
    const badMetaUpdate = await client.put(`/api/especialidades/${id}`, {
      tipo: 'meta',
      no_sgc: true
    });
    assert.ok(
      badMetaUpdate.status === 400 ||
      (badMetaUpdate.status === 200 &&
        badMetaUpdate.json.dados.tipo === 'meta' &&
        badMetaUpdate.json.dados.no_sgc === false &&
        badMetaUpdate.json.dados.na_faixa === false)
    );

    const del = await client.delete(`/api/especialidades/${id}`);
    assert.equal(del.status, 200);
    assert.equal(del.json.sucesso, true);

    const getDeleted = await client.get(`/api/especialidades/${id}`);
    assert.equal(getDeleted.status, 404);
  });

  it('T1-ESP-04: SGC homologation toggles faixa and rejects meta', async () => {
    const client = await registerUser('esp_sgc_t1');

    const faixaRes = await client.post('/api/especialidades', {
      nome: 'SGC Toggle Faixa',
      area_id: 1,
      dificuldade: 'Fácil',
      tipo: 'faixa',
      no_sgc: false
    });
    assert.equal(faixaRes.status, 201);
    const faixaId = faixaRes.json.dados.id;

    const hom1 = await client.post(`/api/especialidades/${faixaId}/homologar`);
    assert.equal(hom1.status, 200);
    assert.equal(hom1.json.dados.no_sgc, true);

    let stats = await client.get('/api/estatisticas');
    assert.equal(stats.json.dados.homologadas_sgc, 1);
    assert.equal(stats.json.dados.pendentes_sgc, 0);

    const hom2 = await client.post(`/api/especialidades/${faixaId}/homologar`);
    assert.equal(hom2.status, 200);
    assert.equal(hom2.json.dados.no_sgc, false);

    stats = await client.get('/api/estatisticas');
    assert.equal(stats.json.dados.homologadas_sgc, 0);
    assert.equal(stats.json.dados.pendentes_sgc, 1);

    const metaRes = await client.post('/api/especialidades', {
      nome: 'SGC Meta Bloqueada',
      area_id: 1,
      dificuldade: 'Fácil',
      tipo: 'meta'
    });
    assert.equal(metaRes.status, 201);
    const metaId = metaRes.json.dados.id;

    const homMeta = await client.post(`/api/especialidades/${metaId}/homologar`);
    assert.equal(homMeta.status, 400);
    assert.equal(homMeta.json.sucesso, false);

    const checkMeta = await client.get(`/api/especialidades/${metaId}`);
    assert.equal(checkMeta.json.dados.no_sgc, false);
  });

  it('T1-ESP-05: mestrados evaluation counts 12 masteries and ignores meta items', async () => {
    const miltonClient = await loginMilton();
    const mestrados = await miltonClient.get('/api/mestrados');
    assert.equal(mestrados.status, 200);
    assert.equal(mestrados.json.dados.length, 12);

    for (const m of mestrados.json.dados) {
      assert.ok(m.codigo && m.nome && m.area_nome);
      assert.equal(m.requisito_qtd, 7);
      assert.equal(typeof m.concluidas, 'number');
      assert.ok([0, 1].includes(m.conquistado));
      assert.equal(typeof m.percentual, 'number');
      assert.equal(typeof m.faltam, 'number');
      assert.ok(Array.isArray(m.especialidades_validas));
    }

    const earned = mestrados.json.dados.filter(m => m.conquistado === 1);
    assert.equal(earned.length, 6);

    const saude = mestrados.json.dados.find(m => m.codigo === 'ME-011');
    assert.ok(saude);
    assert.equal(saude.nome, 'Mestrado em Saúde');
    assert.equal(saude.concluidas, 6);
    assert.equal(saude.conquistado, 0);
    assert.equal(saude.faltam, 1);

    // Fresh user: adding a meta item in Saúde must NOT count toward ME-011
    const freshClient = await registerUser('mestrado_meta_t1');
    const areasRes = await freshClient.get('/api/areas');
    const saudeArea = areasRes.json.dados.find(a => a.nome === 'Ciência e Saúde');
    assert.ok(saudeArea);

    const addMeta = await freshClient.post('/api/especialidades', {
      nome: 'Zoonoses',
      area_id: saudeArea.id,
      tipo: 'meta'
    });
    assert.equal(addMeta.status, 201);

    const freshMestrados = await freshClient.get('/api/mestrados');
    const freshSaude = freshMestrados.json.dados.find(m => m.codigo === 'ME-011');
    assert.equal(freshSaude.concluidas, 0);
    assert.equal(freshSaude.conquistado, 0);
  });

  it('T1-ESP-06: concluir-meta promotes meta to faixa and rejects double promotion', async () => {
    const localSrv = await startTestServer();
    try {
      const client = await registerUser('concluir_meta_t1', localSrv);
      const catRes = await client.get('/api/catalogo?busca=Habilidades%20em%20Matem%C3%A1tica%20I');
      assert.equal(catRes.status, 200);
      const matItem = catRes.json.dados.find(i => i.nome === 'Habilidades em Matemática I');
      assert.ok(matItem, 'Expected Habilidades em Matemática I in catalog');

      const batchRes = await client.post('/api/especialidades/lote', {
        catalogo_ids: [matItem.id],
        tipo: 'meta'
      });
      assert.equal(batchRes.status, 201);

      const listMetas = await client.get('/api/especialidades?tipo=meta');
      assert.equal(listMetas.json.total, 1);
      const metaId = listMetas.json.dados[0].id;

      const promote = await client.post(`/api/especialidades/${metaId}/concluir-meta`);
      assert.equal(promote.status, 200);
      assert.equal(promote.json.sucesso, true);
      assert.equal(promote.json.dados.tipo, 'faixa');
      assert.equal(promote.json.dados.na_faixa, true);
      assert.equal(promote.json.dados.no_sgc, false);
      assert.equal(promote.json.mestrado_desbloqueado, null);

      const stats = await client.get('/api/estatisticas');
      assert.equal(stats.json.dados.total_faixa, 1);
      assert.equal(stats.json.dados.metas_ativas, 0);

      const doublePromote = await client.post(`/api/especialidades/${metaId}/concluir-meta`);
      assert.equal(doublePromote.status, 404);
      assert.equal(doublePromote.json.sucesso, false);
    } finally {
      await localSrv.cleanup();
    }
  });

  it('T1-ESP-07: CSV export separates faixa vs metas and escapes formula injections', async () => {
    const localSrv = await startTestServer();
    try {
      const miltonClient = await loginMilton(localSrv);
      const csvRes = await miltonClient.get('/api/exportar/csv');
      assert.equal(csvRes.status, 200);
      assert.match(csvRes.headers.get('content-type') || '', /text\/csv/i);
      assert.match(csvRes.headers.get('content-disposition') || '', /attachment;\s*filename="ESPECIALIDADES_MILTON\.csv"/i);

      assert.ok(csvRes.rawText.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
      assert.ok(csvRes.rawText.includes('TABELA 1: ESPECIALIDADES NA FAIXA'));
      assert.ok(csvRes.rawText.includes('TABELA 2: METAS FUTURAS'));
      assert.ok(csvRes.rawText.includes('Total na Faixa;80'));
      assert.ok(csvRes.rawText.includes('Metas de Estudo (Separadas);5'));

      // Formula escaping check with dedicated user
      const csvUser = await registerUser('csv_escape_t1', localSrv);
      const createFormula = await csvUser.post('/api/especialidades', {
        nome: '=CMD()',
        area_id: 1,
        dificuldade: 'Fácil',
        tipo: 'faixa',
        instrutor: '+1+1',
        observacoes: '+1+1'
      });
      assert.equal(createFormula.status, 201);

      const userCsv = await csvUser.get('/api/exportar/csv');
      assert.equal(userCsv.status, 200);
      assert.ok(userCsv.rawText.includes("'=CMD()"), 'Expected =CMD() formula prefix escaped with single quote');
      assert.ok(userCsv.rawText.includes("'+1+1"), 'Expected +1+1 formula prefix escaped with single quote');
    } finally {
      await localSrv.cleanup();
    }
  });
});
