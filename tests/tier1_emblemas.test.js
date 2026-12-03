'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

const ROOT = path.resolve(__dirname, '..');

describe('Tier 1 — Emblemas Oficiais DSA (Catalogo, Minhas Especialidades e Assets)', () => {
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

  it('T1-EMB-01: 100% dos 254 itens de GET /api/catalogo retornam emblema_url com imagem valida no disco', async () => {
    const client = await loginMilton();
    const res = await client.get('/api/catalogo');
    assert.equal(res.status, 200);
    assert.equal(res.json.dados.length, 254);

    for (const item of res.json.dados) {
      assert.match(
        item.emblema_url || '',
        /^\/assets\/emblemas\/[A-Z]{2}-\d{3}\.(png|jpg)$/i,
        `Emblema ausente ou invalido para ${item.codigo_dsa} (${item.nome})`
      );
      const diskPath = path.join(ROOT, item.emblema_url.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(diskPath), `Arquivo nao encontrado: ${diskPath}`);
      const buf = fs.readFileSync(diskPath);
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
      assert.ok(isPng || isJpg, `Assinatura de imagem invalida em ${item.emblema_url}`);
    }
  });

  it('T1-EMB-02: GET /api/especialidades puxa automaticamente emblema_url para todas as especialidades existentes (faixa e metas)', async () => {
    const client = await loginMilton();
    const faixaRes = await client.get('/api/especialidades?tipo=faixa');
    assert.equal(faixaRes.status, 200);
    assert.ok(faixaRes.json.dados.length >= 80);
    for (const esp of faixaRes.json.dados) {
      assert.match(
        esp.emblema_url || '',
        /^\/assets\/emblemas\/[A-Z]{2}-\d{3}\.(png|jpg)$/i,
        `Especialidade na faixa sem emblema automatico: ${esp.nome}`
      );
    }

    const metasRes = await client.get('/api/especialidades?tipo=meta');
    assert.equal(metasRes.status, 200);
    assert.ok(metasRes.json.dados.length >= 5);
    for (const meta of metasRes.json.dados) {
      assert.match(
        meta.emblema_url || '',
        /^\/assets\/emblemas\/[A-Z]{2}-\d{3}\.(png|jpg)$/i,
        `Meta sem emblema automatico: ${meta.nome}`
      );
    }
  });

  it('T1-EMB-03: especialidade cadastrada manualmente apenas pelo nome (sem codigo_dsa) resolve emblema automaticamente', async () => {
    const client = srv.createClient();
    const reg = await client.post('/api/auth/registrar', {
      username: 'emblema_auto_user',
      nome_completo: 'Desbravador Emblema',
      password: 'Password123'
    });
    assert.equal(reg.status, 201);

    const areasRes = await client.get('/api/areas');
    const adraArea = areasRes.json.dados.find(a => a.codigo === 'AD');
    assert.ok(adraArea);

    const createRes = await client.post('/api/especialidades', {
      nome: 'Alívio da fome',
      area_id: adraArea.id,
      dificuldade: 'Fácil',
      tipo: 'faixa',
      no_sgc: false
    });
    assert.equal(createRes.status, 201);

    const listRes = await client.get('/api/especialidades?tipo=faixa');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.dados.length, 1);
    assert.equal(listRes.json.dados[0].emblema_url, '/assets/emblemas/AD-001.png');
  });

  it('T1-EMB-04: servidor serve /assets/emblemas/*.png e *.jpg com Content-Type correto e Cache-Control public', async () => {
    const client = srv.createClient();
    const getHeader = (res, name) => (typeof res.headers.get === 'function' ? res.headers.get(name) : res.headers[name]);

    const pngRes = await client.get('/assets/emblemas/AD-001.png');
    assert.equal(pngRes.status, 200);
    assert.equal(getHeader(pngRes, 'content-type'), 'image/png');
    assert.equal(getHeader(pngRes, 'x-content-type-options'), 'nosniff');
    assert.match(getHeader(pngRes, 'cache-control') || '', /public,\s*max-age=86400/);

    const jpgRes = await client.get('/assets/emblemas/HM-050.jpg');
    assert.equal(jpgRes.status, 200);
    assert.equal(getHeader(jpgRes, 'content-type'), 'image/jpeg');
    assert.equal(getHeader(jpgRes, 'x-content-type-options'), 'nosniff');
    assert.match(getHeader(jpgRes, 'cache-control') || '', /public,\s*max-age=86400/);
  });

  it('T1-EMB-05: PAINEL_VISUAL.html e index.html estao sincronizados e possuem componentes responsivos de emblema', () => {
    const painel = fs.readFileSync(path.join(ROOT, 'PAINEL_VISUAL.html'), 'utf8');
    const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(painel, index, 'index.html deve estar sincronizado com PAINEL_VISUAL.html');
    assert.ok(painel.includes('catalog-emblem-btn'));
    assert.ok(painel.includes('esp-table-emblem-btn'));
    assert.ok(painel.includes('id="modalEmblema"'));
    assert.ok(painel.includes('renderEmblemaButton('));
  });
});
