'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

function assertCleanErrorJson(res, allowedStatuses, context) {
  assert.ok(
    allowedStatuses.includes(res.status),
    `${context}: expected status in ${JSON.stringify(allowedStatuses)}, got ${res.status} body=${res.rawText}`
  );
  assert.match(res.headers.get('content-type') || '', /application\/json/i, `${context}: expected JSON content-type`);
  assert.ok(res.json && res.json.sucesso === false, `${context}: expected sucesso=false`);
  assert.ok(typeof res.json.erro === 'string' && res.json.erro.length > 0, `${context}: expected non-empty erro string`);
  assert.ok(
    !/(SQLITE_CONSTRAINT|FOREIGN KEY|CHECK constraint|TypeError|at Server\.)/i.test(res.json.erro),
    `${context}: erro leaked internal details: ${res.json.erro}`
  );
}

describe('Tier 2 — Domain Validation, CSV Escaping, Classes/Investiture & Offline QR/Tunnel', () => {
  let liveSnap;

  before(() => {
    liveSnap = snapshotLiveDb();
  });

  after(() => {
    if (liveSnap) assertLiveDbUnchanged(liveSnap);
  });

  async function registerUserOn(targetSrv, username) {
    const client = targetSrv.createClient();
    const res = await client.post('/api/auth/registrar', {
      username,
      nome_completo: `Teste ${username}`,
      password: 'Password123'
    });
    assert.equal(res.status, 201);
    return client;
  }

  // =========================================================================
  // Area 3: Specialty, Catalog & CSV Input Validation Boundaries (T2-VAL-01 .. T2-VAL-07)
  // =========================================================================
  describe('Area 3: Specialty, Catalog & CSV Input Validation Boundaries', () => {
    let srvVal;
    const sharedClients = new Map();

    before(async () => {
      srvVal = await startTestServer();
    });

    after(async () => {
      if (srvVal) await srvVal.cleanup();
    });

    async function getOrRegisterValClient(username) {
      if (!sharedClients.has(username)) {
        sharedClients.set(username, await registerUserOn(srvVal, username));
      }
      return sharedClients.get(username);
    }

    it('T2-VAL-01: invalid dificuldade, non-existent area_id, empty/duplicate nome on Create & Update', async () => {
      const client = await getOrRegisterValClient('val_shared_t2');

    const invalidCreates = [
      { nome: 'Esp Diff 1', area_id: 1, dificuldade: 'Extrema' },
      { nome: 'Esp Diff 2', area_id: 1, dificuldade: 'Facil' },
      { nome: 'Esp Diff 3', area_id: 1, dificuldade: 123 },
      { nome: 'Esp Area 1', area_id: 999999, dificuldade: 'Médio' },
      { nome: 'Esp Area 2', area_id: 0, dificuldade: 'Médio' },
      { nome: 'Esp Area 3', area_id: -1, dificuldade: 'Médio' },
      { nome: 'Esp Area 4', area_id: 'abc', dificuldade: 'Médio' },
      { nome: '', area_id: 1, dificuldade: 'Médio' },
      { nome: '   ', area_id: 1, dificuldade: 'Médio' },
      { nome: 123, area_id: 1, dificuldade: 'Médio' }
    ];

    for (const payload of invalidCreates) {
      const res = await client.post('/api/especialidades', payload);
      assertCleanErrorJson(res, [400], `create ${JSON.stringify(payload)}`);
    }

    const valid1 = await client.post('/api/especialidades', {
      nome: 'Especialidade Base A',
      area_id: 1,
      dificuldade: 'Fácil',
      tipo: 'faixa'
    });
    assert.equal(valid1.status, 201);
    const id1 = valid1.json.dados.id;

    const valid2 = await client.post('/api/especialidades', {
      nome: 'Especialidade Base B',
      area_id: 1,
      dificuldade: 'Médio',
      tipo: 'faixa'
    });
    assert.equal(valid2.status, 201);

    // Duplicate name on create (case-insensitive)
    const dupCreate = await client.post('/api/especialidades', {
      nome: 'especialidade base a',
      area_id: 1,
      dificuldade: 'Fácil'
    });
    assertCleanErrorJson(dupCreate, [400], 'duplicate create');

    // Invalid updates must return 400 and leave item unchanged
    const invalidUpdates = [
      { dificuldade: 'Extrema' },
      { area_id: 999999 },
      { nome: '   ' },
      { nome: 'especialidade base b' }
    ];
    for (const payload of invalidUpdates) {
      const res = await client.put(`/api/especialidades/${id1}`, payload);
      assertCleanErrorJson(res, [400], `update ${JSON.stringify(payload)}`);
    }

    const verifyAfter = await client.get(`/api/especialidades/${id1}`);
    assert.equal(verifyAfter.status, 200);
    assert.equal(verifyAfter.json.dados.nome, 'Especialidade Base A');
    assert.equal(verifyAfter.json.dados.area_id, 1);
    assert.equal(verifyAfter.json.dados.dificuldade, 'Fácil');
  });

  it('T2-VAL-02: invalid YYYY-MM-DD date validation on specialties and profile', async () => {
    const client = await getOrRegisterValClient('val_shared_t2');
    const invalidDates = ['2026-13-45', '2026-02-30', 'not-a-date', '27/11/2026'];

    for (const badDate of invalidDates) {
      const res = await client.post('/api/especialidades', {
        nome: `Esp Data ${badDate}`,
        area_id: 1,
        dificuldade: 'Fácil',
        data_conclusao: badDate
      });
      assertCleanErrorJson(res, [400], `create data_conclusao=${badDate}`);
    }

    const validEsp = await client.post('/api/especialidades', {
      nome: 'Esp Data Valida',
      area_id: 1,
      dificuldade: 'Fácil',
      data_conclusao: '2026-11-27'
    });
    assert.equal(validEsp.status, 201);
    const id = validEsp.json.dados.id;

    for (const badDate of invalidDates) {
      const res = await client.put(`/api/especialidades/${id}`, { data_conclusao: badDate });
      assertCleanErrorJson(res, [400], `update data_conclusao=${badDate}`);
    }

    const clearDate = await client.put(`/api/especialidades/${id}`, { data_conclusao: '' });
    assert.equal(clearDate.status, 200);
    const nullDate = await client.put(`/api/especialidades/${id}`, { data_conclusao: null });
    assert.equal(nullDate.status, 200);

    for (const badBirth of ['2026-13-45', 'not-a-date']) {
      const res = await client.put('/api/perfil', { data_nascimento: badBirth });
      assertCleanErrorJson(res, [400], `perfil data_nascimento=${badBirth}`);
    }

    const okBirth = await client.put('/api/perfil', { data_nascimento: '2006-03-14' });
    assert.equal(okBirth.status, 200);
  });

  it('T2-VAL-03: dangerous arquivo_docx URI & path traversal blocking', async () => {
    const client = await getOrRegisterValClient('val_shared_t2');
    const dangerousDocx = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://evil.example/payload.docx',
      '../../servidor.js',
      '02_CADERNOS_MANUSCRITOS/../servidor.js'
    ];

    const baseEsp = await client.post('/api/especialidades', {
      nome: 'Esp Docx Base',
      area_id: 1,
      dificuldade: 'Fácil'
    });
    assert.equal(baseEsp.status, 201);
    const baseId = baseEsp.json.dados.id;

    for (let i = 0; i < dangerousDocx.length; i++) {
      const badPath = dangerousDocx[i];
      const createRes = await client.post('/api/especialidades', {
        nome: `Esp Docx Bad ${i}`,
        area_id: 1,
        dificuldade: 'Fácil',
        arquivo_docx: badPath
      });
      assertCleanErrorJson(createRes, [400], `create arquivo_docx=${badPath}`);

      const updateRes = await client.put(`/api/especialidades/${baseId}`, {
        arquivo_docx: badPath
      });
      assertCleanErrorJson(updateRes, [400], `update arquivo_docx=${badPath}`);
    }

    const safePath = '02_CADERNOS_MANUSCRITOS/CS-031_HABILIDADES_EM_MATEMATICA_I.docx';
    const safeCreate = await client.post('/api/especialidades', {
      nome: 'Esp Docx Segura',
      area_id: 1,
      dificuldade: 'Fácil',
      arquivo_docx: safePath
    });
    assert.equal(safeCreate.status, 201);
    assert.equal(safeCreate.json.dados.arquivo_docx, safePath);

    const safeUpdate = await client.put(`/api/especialidades/${baseId}`, {
      arquivo_docx: safePath
    });
    assert.equal(safeUpdate.status, 200);
    assert.equal(safeUpdate.json.dados.arquivo_docx, safePath);
  });

  it('T2-VAL-04: meta specialty invariants (no_sgc=0, na_faixa=0, reject homologation)', async () => {
    const client = await registerUserOn(srvVal, 'val_meta_t2');

    // Step 1: Create meta attempting no_sgc=true & na_faixa=true
    const createMeta = await client.post('/api/especialidades', {
      nome: 'Meta Teste 1',
      area_id: 1,
      tipo: 'meta',
      no_sgc: true,
      na_faixa: true
    });
    assert.ok(
      (createMeta.status === 400 && createMeta.json.sucesso === false) ||
      (createMeta.status === 201 &&
        createMeta.json.dados.tipo === 'meta' &&
        createMeta.json.dados.no_sgc === false &&
        createMeta.json.dados.na_faixa === false),
      `Expected 400 or forced meta invariants, got ${createMeta.status}: ${createMeta.rawText}`
    );

    // Step 2: Create faixa with no_sgc: true, then convert to meta
    const createFaixa = await client.post('/api/especialidades', {
      nome: 'Faixa Para Meta',
      area_id: 1,
      tipo: 'faixa',
      no_sgc: true
    });
    assert.equal(createFaixa.status, 201);
    const id = createFaixa.json.dados.id;

    const putWithSgc = await client.put(`/api/especialidades/${id}`, {
      tipo: 'meta',
      no_sgc: true
    });
    assert.ok(
      (putWithSgc.status === 400 && putWithSgc.json.sucesso === false) ||
      (putWithSgc.status === 200 &&
        putWithSgc.json.dados.tipo === 'meta' &&
        putWithSgc.json.dados.no_sgc === false &&
        putWithSgc.json.dados.na_faixa === false)
    );

    const putOmitSgc = await client.put(`/api/especialidades/${id}`, {
      tipo: 'meta'
    });
    assert.equal(putOmitSgc.status, 200);
    assert.equal(putOmitSgc.json.dados.tipo, 'meta');
    assert.equal(putOmitSgc.json.dados.no_sgc, false);
    assert.equal(putOmitSgc.json.dados.na_faixa, false);

    // Step 3: POST .../homologar on meta MUST strictly return 400
    const statsBefore = await client.get('/api/estatisticas');
    const homMeta = await client.post(`/api/especialidades/${id}/homologar`);
    assertCleanErrorJson(homMeta, [400], 'homologar meta');

    const statsAfter = await client.get('/api/estatisticas');
    assert.equal(statsAfter.json.dados.homologadas_sgc, statsBefore.json.dados.homologadas_sgc);
    assert.equal(statsAfter.json.dados.total_faixa, statsBefore.json.dados.total_faixa);
  });

  it('T2-VAL-05: batch import (POST /api/especialidades/lote) ID & type boundaries', async () => {
    const client = await registerUserOn(srvVal, 'val_lote_t2');

    const invalidBatches = [
      { catalogo_ids: [] },
      { catalogo_ids: [-1, -5] },
      { catalogo_ids: [1.5, 2.7] },
      { catalogo_ids: ['abc', null, null] },
      { catalogo_ids: [999999] }
    ];

    for (const payload of invalidBatches) {
      const res = await client.post('/api/especialidades/lote', payload);
      assertCleanErrorJson(res, [400], `lote ${JSON.stringify(payload)}`);
    }

    const cat = await client.get('/api/catalogo');
    const validId = cat.json.dados[0].id;

    const metaLote = await client.post('/api/especialidades/lote', {
      catalogo_ids: [validId],
      tipo: 'meta',
      no_sgc: true
    });
    assert.ok(
      (metaLote.status === 400 && metaLote.json.sucesso === false) ||
      (metaLote.status === 201 && metaLote.json.dados.inseridas === 1)
    );

    if (metaLote.status === 201) {
      const list = await client.get('/api/especialidades?tipo=meta');
      assert.equal(list.json.total, 1);
      assert.equal(list.json.dados[0].no_sgc, false);
      assert.equal(list.json.dados[0].na_faixa, false);
    }
  });

  it('T2-VAL-06: catalog name trimming (Sexualidade humana CS-030)', async () => {
    const client = await registerUserOn(srvVal, 'val_trim_t2');
    const res = await client.get('/api/catalogo?busca=Sexualidade');
    assert.equal(res.status, 200);

    const cs030 = res.json.dados.find(i => i.codigo_dsa === 'CS-030');
    assert.ok(cs030, 'Expected CS-030 in catalog search');
    assert.equal(cs030.nome, 'Sexualidade humana');
    assert.equal(cs030.nome, cs030.nome.trim());

    const lote = await client.post('/api/especialidades/lote', {
      catalogo_ids: [cs030.id],
      tipo: 'faixa'
    });
    assert.equal(lote.status, 201);
    assert.equal(lote.json.dados.inseridas, 1);

    const esp = await client.get('/api/especialidades');
    assert.equal(esp.json.dados[0].nome, 'Sexualidade humana');
  });

  it('T2-VAL-07: CSV formula injection neutralization & double-quote escaping', async () => {
    const client = await getOrRegisterValClient('val_shared_t2');

    const payloads = [
      {
        nome: '=CMD|"/C calc"!A0',
        area_id: 1,
        dificuldade: 'Fácil',
        instrutor: '+SUM(1,2)',
        observacoes: '-2+3'
      },
      {
        nome: '@HYPERLINK("http://evil","x")',
        area_id: 1,
        dificuldade: 'Fácil',
        instrutor: '\t=1+1',
        observacoes: '\r=1+1'
      },
      {
        nome: 'Teste "Aspas" & ;PontoVirgula',
        area_id: 1,
        dificuldade: 'Fácil'
      }
    ];

    for (const p of payloads) {
      const r = await client.post('/api/especialidades', p);
      assert.equal(r.status, 201, `Failed creating CSV test item ${p.nome}: ${r.rawText}`);
    }

    const csvRes = await client.get('/api/exportar/csv');
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv;\s*charset=utf-8/i);

    const text = csvRes.rawText.replace(/^\uFEFF/, '');
    assert.ok(text.includes('"Teste ""Aspas"" & ;PontoVirgula"'), 'Embedded double quotes must be escaped as ""');

    // Parse CSV cells respecting quoted fields (semicolon delimiter)
    const lines = text.split(/\r?\n/).filter(l => l.length > 0);
    for (const line of lines) {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
          if (ch === '"' && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            cur += ch;
          }
        } else if (ch === '"') {
          inQuotes = true;
        } else if (ch === ';') {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);

      for (const cell of cells) {
        assert.ok(
          !/^[=+\-@\t\r]/.test(cell),
          `Unescaped formula/control prefix detected in CSV cell: ${JSON.stringify(cell)} on line: ${line}`
        );
      }
    }
  });

  });

  // =========================================================================
  // Area 4: Classes, Investiture & QR/Tunnel Corner Cases (T2-CLS-01 .. T2-QR-03)
  // =========================================================================
  describe('Area 4: Classes, Investiture & QR/Tunnel Corner Cases', () => {
    let srvCls;

    before(async () => {
      srvCls = await startTestServer();
    });

    after(async () => {
      if (srvCls) await srvCls.cleanup();
    });

    it('T2-CLS-01: unmarking requirement clears data_conclusao (both individual and batch)', async () => {
      const client = await registerUserOn(srvCls, 'cls_unmark_t2');

    const signOne = await client.post('/api/classes/requisitos/1', {
      concluido: true,
      data_conclusao: '2026-10-15'
    });
    assert.equal(signOne.status, 200);

    const unmarkOne = await client.post('/api/classes/requisitos/1', {
      concluido: false
    });
    assert.equal(unmarkOne.status, 200);
    const req1 = unmarkOne.json.dados.secoes.flatMap(s => s.itens).find(r => r.id === 1);
    assert.equal(req1.concluido, false);
    assert.equal(req1.data_conclusao, null);

    const markBatch = await client.post('/api/classes/1/lote', {
      marcar_requisitos: true,
      categoria: 'I. Geral',
      concluido: true
    });
    assert.equal(markBatch.status, 200);
    const geralAfterMark = markBatch.json.dados.secoes.find(s => s.categoria === 'I. Geral').itens;
    for (const item of geralAfterMark) {
      assert.equal(item.concluido, true);
      assert.match(item.data_conclusao, /^\d{4}-\d{2}-\d{2}$/);
    }

    const unmarkBatch = await client.post('/api/classes/1/lote', {
      marcar_requisitos: true,
      categoria: 'I. Geral',
      concluido: false
    });
    assert.equal(unmarkBatch.status, 200);

    const detail = await client.get('/api/classes/AMIGO');
    assert.equal(detail.status, 200);
    const geralAfterUnmark = detail.json.dados.secoes.find(s => s.categoria === 'I. Geral').itens;
    for (const item of geralAfterUnmark) {
      assert.equal(item.concluido, false);
      assert.equal(item.data_conclusao, null, `Batch unmark failed to clear data_conclusao for req ${item.id}`);
    }
  });

  it('T2-CLS-02: investiture with investido_*: true and empty "" date string defaults/preserves valid dates', async () => {
    const client = await registerUserOn(srvCls, 'cls_emptydate_t2');

    // Step 1: investido=true with "" date -> defaults to today YYYY-MM-DD (never null or "")
    const step1 = await client.post('/api/classes/1/lote', {
      investido_regular: true,
      data_investidura_regular: '',
      investido_avancada: true,
      data_investidura_avancada: ''
    });
    assert.equal(step1.status, 200);
    assert.equal(step1.json.dados.investidura.investido_regular, true);
    assert.match(step1.json.dados.investidura.data_investidura_regular, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(step1.json.dados.investidura.investido_avancada, true);
    assert.match(step1.json.dados.investidura.data_investidura_avancada, /^\d{4}-\d{2}-\d{2}$/);

    // Step 2: Set explicit dates
    const step2 = await client.post('/api/classes/1/lote', {
      investido_regular: true,
      data_investidura_regular: '2026-05-10',
      investido_avancada: true,
      data_investidura_avancada: '2026-05-11'
    });
    assert.equal(step2.status, 200);
    assert.equal(step2.json.dados.investidura.data_investidura_regular, '2026-05-10');
    assert.equal(step2.json.dados.investidura.data_investidura_avancada, '2026-05-11');

    // Step 3: Send "" again with investido_*: true -> preserves existing '2026-05-10' / '2026-05-11'
    const step3 = await client.post('/api/classes/1/lote', {
      investido_regular: true,
      data_investidura_regular: '',
      investido_avancada: true,
      data_investidura_avancada: ''
    });
    assert.equal(step3.status, 200);
    assert.equal(step3.json.dados.investidura.data_investidura_regular, '2026-05-10');
    assert.equal(step3.json.dados.investidura.data_investidura_avancada, '2026-05-11');

    // Step 4: Clear investiture (false) -> clears dates
    const step4 = await client.post('/api/classes/1/lote', {
      investido_regular: false,
      data_investidura_regular: '',
      investido_avancada: false,
      data_investidura_avancada: ''
    });
    assert.equal(step4.status, 200);
    assert.equal(step4.json.dados.investidura.investido_regular, false);
    assert.equal(step4.json.dados.investidura.data_investidura_regular, '');
    assert.equal(step4.json.dados.investidura.investido_avancada, false);
    assert.equal(step4.json.dados.investidura.data_investidura_avancada, '');
  });

  it('T2-CLS-03: invalid requirement/class IDs and invalid date formats rejected cleanly', async () => {
    const client = await registerUserOn(srvCls, 'cls_badinputs_t2');

    for (const badReqUrl of ['/api/classes/requisitos/999999', '/api/classes/requisitos/0', '/api/classes/requisitos/abc']) {
      const r = await client.post(badReqUrl, { concluido: true });
      assertCleanErrorJson(r, [400, 404], `POST ${badReqUrl}`);
    }

    const badClassLote = await client.post('/api/classes/999999/lote', { investido_regular: true });
    assertCleanErrorJson(badClassLote, [400, 404], 'POST /api/classes/999999/lote');

    const badClassGet = await client.get('/api/classes/CLASSE_FAKE');
    assertCleanErrorJson(badClassGet, [404], 'GET /api/classes/CLASSE_FAKE');

    for (const badDate of ['2026-13-45', 'not-a-date']) {
      const r = await client.post('/api/classes/requisitos/1', {
        concluido: true,
        data_conclusao: badDate
      });
      assertCleanErrorJson(r, [400], `req data_conclusao=${badDate}`);
    }

    const badInvReg = await client.post('/api/classes/1/lote', {
      investido_regular: true,
      data_investidura_regular: '2026-99-99'
    });
    assertCleanErrorJson(badInvReg, [400], 'lote bad data_investidura_regular');

    const badInvAva = await client.post('/api/classes/1/lote', {
      investido_avancada: true,
      data_investidura_avancada: 'bad-date'
    });
    assertCleanErrorJson(badInvAva, [400], 'lote bad data_investidura_avancada');

    // Confirm DB state was not modified by failed requests
    const amigo = await client.get('/api/classes/AMIGO');
    assert.equal(amigo.json.dados.regular.concluidos, 0);
    assert.equal(amigo.json.dados.investidura.investido_regular, false);
  });

  it('T2-QR-01: --no-tunnel state on GET /api/tunel is disconnected/inactive (never conectando)', async () => {
    const res = await srvCls.createClient().get('/api/tunel');
    assert.equal(res.status, 200);
    assert.equal(res.json.sucesso, true);

    const dados = res.json.dados;
    assert.equal(dados.ativo, false);
    assert.equal(dados.url, null);
    assert.notEqual(dados.status, 'conectando');
    assert.ok(
      ['desconectado', 'inativo', 'desativado', 'erro'].includes(dados.status),
      `Unexpected --no-tunnel status: ${dados.status}`
    );
    assert.match(dados.url_local, /^http:\/\/[^:]+:\d+\/$/);
  });

  it('T2-QR-02: offline self-contained SVG QR code on GET /qrcode with zero external QR API and zero emojis', async () => {
    const res = await srvCls.createClient().get('/qrcode');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html;\s*charset=utf-8/i);

    const html = res.rawText;
    assert.ok(!html.includes('api.qrserver.com'), 'Must not reference api.qrserver.com');
    assert.ok(!/https?:\/\/[^"'\s]*qr[^"'\s]*/i.test(html), 'Must not reference external QR image API');
    assert.equal((html.match(EMOJI_REGEX) || []).length, 0, 'Must contain zero emoji characters');
    assert.ok(
      html.includes('<svg') || html.includes('createElementNS') || html.includes('/api/qrcode.svg'),
      'Expected self-contained SVG QR generation or local SVG endpoint'
    );
  });

  it('T2-QR-03: /qrcode client script falls back gracefully to url_local on desconectado and erro states', async () => {
    const res = await srvCls.createClient().get('/qrcode');
    assert.equal(res.status, 200);
    const html = res.rawText;
    const scriptMatches = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(scriptMatches.length >= 1, 'Expected inline script in /qrcode');
    const scriptBody = scriptMatches.map(m => m[1]).join('\n');

    for (const tunnelStatus of ['desconectado', 'erro']) {
      const elements = new Map();
      const makeEl = (id) => {
        if (!elements.has(id)) {
          const el = {
            id,
            className: '',
            innerText: '',
            textContent: '',
            _innerHTML: '',
            href: '',
            disabled: false,
            style: {},
            children: [],
            attributes: {},
            setAttribute(k, v) { this.attributes[k] = String(v); },
            appendChild(child) { this.children.push(child); return child; },
            replaceChildren(...kids) { this.children = kids; },
            get innerHTML() { return this._innerHTML; },
            set innerHTML(val) { this._innerHTML = String(val); }
          };
          elements.set(id, el);
        }
        return elements.get(id);
      };

      const sandbox = {
        console,
        TextEncoder,
        encodeURIComponent,
        setTimeout: () => 0,
        clearTimeout: () => {},
        navigator: { clipboard: { writeText: async () => {} } },
        document: {
          getElementById: (id) => makeEl(id),
          createElement: (tag) => ({
            tagName: tag.toUpperCase(),
            attributes: {},
            children: [],
            setAttribute(k, v) { this.attributes[k] = String(v); },
            appendChild(c) { this.children.push(c); return c; }
          }),
          createElementNS: (_ns, tag) => ({
            tagName: tag.toUpperCase(),
            attributes: {},
            children: [],
            setAttribute(k, v) { this.attributes[k] = String(v); },
            appendChild(c) { this.children.push(c); return c; }
          })
        },
        fetch: async () => ({
          ok: true,
          json: async () => ({
            sucesso: true,
            dados: {
              ativo: false,
              status: tunnelStatus,
              url: null,
              url_local: 'http://192.168.1.10:8080/'
            }
          })
        })
      };

      vm.runInNewContext(scriptBody, sandbox);
      await new Promise(resolve => setImmediate(resolve));

      const urlBox = makeEl('urlBox');
      const qrBox = makeEl('qrBox');
      const statusBadge = makeEl('statusBadge');
      const btnWpp = makeEl('btnWpp');

      assert.equal(
        urlBox.innerText || urlBox.textContent,
        'http://192.168.1.10:8080/',
        `status=${tunnelStatus}: #urlBox must show url_local`
      );

      const hasSvgHtml = /<svg[\s>]/i.test(qrBox.innerHTML);
      const hasSvgChild = qrBox.children.some(c => c.tagName === 'SVG');
      assert.ok(
        (hasSvgHtml || hasSvgChild) && !/<img/i.test(qrBox.innerHTML),
        `status=${tunnelStatus}: #qrBox must render SVG (no external <img>), got innerHTML=${qrBox.innerHTML}`
      );

      assert.match(
        statusBadge.innerText || statusBadge.textContent,
        /wi-fi|local/i,
        `status=${tunnelStatus}: #statusBadge must indicate local Wi-Fi mode`
      );
      assert.ok(
        btnWpp.href.includes(encodeURIComponent('http://192.168.1.10:8080/')),
        `status=${tunnelStatus}: #btnWpp href must encode url_local`
      );
    }
  });
  });
});
