'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

describe('Tier 1 — Area 4: Classes (7), Requirements (157), Investiture & Cartão Virtual', () => {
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

  it('T1-CLS-01: GET /api/classes returns 7 official classes totaling 157 requirements', async () => {
    const client = await registerUser('cls_counts_t1');
    const res = await client.get('/api/classes');
    assert.equal(res.status, 200);
    assert.equal(res.json.sucesso, true);
    assert.equal(res.json.dados.length, 7);

    const expected = [
      { codigo: 'AMIGO', reg: 22, ava: 4 },
      { codigo: 'COMPANHEIRO', reg: 21, ava: 4 },
      { codigo: 'PESQUISADOR', reg: 18, ava: 4 },
      { codigo: 'PIONEIRO', reg: 19, ava: 4 },
      { codigo: 'EXCURSIONISTA', reg: 19, ava: 4 },
      { codigo: 'GUIA', reg: 21, ava: 4 },
      { codigo: 'LIDER', reg: 10, ava: 3 }
    ];

    let grandTotal = 0;
    for (let i = 0; i < expected.length; i++) {
      const cls = res.json.dados[i];
      const exp = expected[i];
      assert.equal(cls.codigo, exp.codigo);
      assert.equal(cls.ordem, i + 1);
      assert.equal(cls.regular.total, exp.reg, `${exp.codigo} regular total`);
      assert.equal(cls.avancada.total, exp.ava, `${exp.codigo} avancada total`);
      grandTotal += cls.regular.total + cls.avancada.total;
    }
    assert.equal(grandTotal, 157);
  });

  it('T1-CLS-02: class detail lookup by uppercase/lowercase code and numeric ID, and 404 on unknown', async () => {
    const client = await registerUser('cls_lookup_t1');

    for (const ident of ['AMIGO', 'amigo', '1']) {
      const res = await client.get(`/api/classes/${ident}`);
      assert.equal(res.status, 200);
      assert.equal(res.json.dados.codigo, 'AMIGO');
      assert.ok(Array.isArray(res.json.dados.secoes));
      assert.ok(res.json.dados.secoes.some(s => s.tipo_classe === 'regular'));
      assert.ok(res.json.dados.secoes.some(s => s.tipo_classe === 'avancada'));
      assert.ok(res.json.dados.investidura && typeof res.json.dados.investidura === 'object');
    }

    const notFound = await client.get('/api/classes/INEXISTENTE');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json.sucesso, false);
  });

  it('T1-CLS-03: individual requirement toggle & signature for regular and advanced items', async () => {
    const client = await registerUser('cls_req_t1');
    const detail = await client.get('/api/classes/AMIGO');
    assert.equal(detail.status, 200);

    const regSec = detail.json.dados.secoes.find(s => s.tipo_classe === 'regular');
    const avaSec = detail.json.dados.secoes.find(s => s.tipo_classe === 'avancada');
    const regReqId = regSec.itens[0].id;
    const avaReqId = avaSec.itens[0].id;

    const signReg = await client.post(`/api/classes/requisitos/${regReqId}`, {
      concluido: true,
      data_conclusao: '2026-10-15',
      assinatura: 'Cons. Marcos',
      observacao: 'Aprovado'
    });
    assert.equal(signReg.status, 200);
    assert.equal(signReg.json.dados.regular.concluidos, 1);

    const signAva = await client.post(`/api/classes/requisitos/${avaReqId}`, {
      concluido: true,
      data_conclusao: '2026-10-16',
      assinatura: 'Cons. Marcos'
    });
    assert.equal(signAva.status, 200);
    assert.equal(signAva.json.dados.regular.concluidos, 1);
    assert.equal(signAva.json.dados.avancada.concluidos, 1);

    const reqItem = signAva.json.dados.secoes
      .flatMap(s => s.itens)
      .find(r => r.id === regReqId);
    assert.equal(reqItem.concluido, true);
    assert.equal(reqItem.assinatura, 'Cons. Marcos');
    assert.equal(reqItem.data_conclusao, '2026-10-15');

    const uncheckReg = await client.post(`/api/classes/requisitos/${regReqId}`, {
      concluido: false
    });
    assert.equal(uncheckReg.status, 200);
    assert.equal(uncheckReg.json.dados.regular.concluidos, 0);
    const uncheckedItem = uncheckReg.json.dados.secoes
      .flatMap(s => s.itens)
      .find(r => r.id === regReqId);
    assert.equal(uncheckedItem.concluido, false);
    assert.equal(uncheckedItem.data_conclusao, null);

    const missingReq = await client.post('/api/classes/requisitos/999999', { concluido: true });
    assert.ok([400, 404].includes(missingReq.status));
    assert.equal(missingReq.json.sucesso, false);
  });

  it('T1-CLS-04: batch requirement signing by tipo_classe & unchecking clears data_conclusao', async () => {
    const client = await registerUser('cls_batch_t1');

    const markAva = await client.post('/api/classes/1/lote', {
      marcar_requisitos: true,
      tipo_classe: 'avancada',
      concluido: true,
      assinatura: 'Dir. Lucas'
    });
    assert.equal(markAva.status, 200);
    assert.equal(markAva.json.dados.avancada.concluidos, 4);
    assert.equal(markAva.json.dados.avancada.percentual, 100);
    assert.equal(markAva.json.dados.regular.concluidos, 0);

    const unmarkAva = await client.post('/api/classes/1/lote', {
      marcar_requisitos: true,
      tipo_classe: 'avancada',
      concluido: false
    });
    assert.equal(unmarkAva.status, 200);
    assert.equal(unmarkAva.json.dados.avancada.concluidos, 0);

    const avaItems = unmarkAva.json.dados.secoes
      .filter(s => s.tipo_classe === 'avancada')
      .flatMap(s => s.itens);
    assert.equal(avaItems.length, 4);
    for (const item of avaItems) {
      assert.equal(item.concluido, false);
      assert.equal(item.data_conclusao, null);
    }
  });

  it('T1-CLS-05: regular and advanced investiture across all 7 classes & clearing investiture', async () => {
    const localSrv = await startTestServer();
    try {
      const client = await registerUser('cls_invest_t1', localSrv);
      const classesRes = await client.get('/api/classes');
      const classIds = classesRes.json.dados.map(c => c.id);
      assert.equal(classIds.length, 7);

      for (const classId of classIds) {
        const inv = await client.post(`/api/classes/${classId}/lote`, {
          investido_regular: true,
          data_investidura_regular: '2026-11-01',
          investido_avancada: true,
          data_investidura_avancada: '2026-11-02',
          instrutor_avaliador: 'Dir. Geral'
        });
        assert.equal(inv.status, 200);
      }

      const updatedClasses = await client.get('/api/classes');
      assert.equal(updatedClasses.status, 200);
      for (const cls of updatedClasses.json.dados) {
        assert.equal(cls.regular.investido, true);
        assert.equal(cls.regular.data_investidura, '2026-11-01');
        assert.equal(cls.avancada.investido, true);
        assert.equal(cls.avancada.data_investidura, '2026-11-02');
      }

      const stats = await client.get('/api/estatisticas');
      assert.equal(stats.json.dados.classes_investidas, 7);

      // Clear regular investiture on class 1
      const clearInv = await client.post('/api/classes/1/lote', {
        investido_regular: false,
        data_investidura_regular: ''
      });
      assert.equal(clearInv.status, 200);
      assert.equal(clearInv.json.dados.investidura.investido_regular, false);
      assert.ok(
        clearInv.json.dados.investidura.data_investidura_regular === '' ||
        clearInv.json.dados.investidura.data_investidura_regular === null
      );
    } finally {
      await localSrv.cleanup();
    }
  });

  it('T1-CLS-06: Cartão Virtual aggregation for milton and fresh user', async () => {
    const localSrv = await startTestServer();
    try {
      const milton = await loginMilton(localSrv);
      const mCard = await milton.get('/api/cartao-virtual');
      assert.equal(mCard.status, 200);
      assert.equal(mCard.json.dados.perfil.username, 'milton');
      assert.equal(mCard.json.dados.classes.length, 7);
      assert.equal(mCard.json.dados.mestrados_conquistados.length, 6);
      assert.equal(mCard.json.dados.especialidades_faixa.length, 80);
      assert.equal(mCard.json.dados.total_requisitos_assinados, 144);
      assert.ok(!Number.isNaN(Date.parse(mCard.json.dados.emitido_em)));

      const fresh = await registerUser('cls_cartao_t1', localSrv);
      const detail = await fresh.get('/api/classes/AMIGO');
      const reqIds = detail.json.dados.secoes[0].itens.slice(0, 2).map(r => r.id);
      for (const rId of reqIds) {
        const rRes = await fresh.post(`/api/classes/requisitos/${rId}`, {
          concluido: true,
          data_conclusao: '2026-11-05',
          assinatura: 'Cons. Ana'
        });
        assert.equal(rRes.status, 200);
      }
      const inv = await fresh.post('/api/classes/1/lote', {
        investido_regular: true,
        data_investidura_regular: '2026-11-06'
      });
      assert.equal(inv.status, 200);

      const fCard = await fresh.get('/api/cartao-virtual');
      assert.equal(fCard.status, 200);
      assert.equal(fCard.json.dados.total_requisitos_assinados, 2);
      assert.equal(fCard.json.dados.classes[0].regular.investido, true);
    } finally {
      await localSrv.cleanup();
    }
  });

  it('T1-CLS-07: /api/classes/:id/lote rejects invalid classeId and invalid date format', async () => {
    const localSrv = await startTestServer();
    try {
      const client = await registerUser('cls_invalid_t1', localSrv);

      const badClass = await client.post('/api/classes/999/lote', {
        investido_regular: true
      });
      assert.ok([400, 404].includes(badClass.status));
      assert.equal(badClass.json.sucesso, false);

      const badDate = await client.post('/api/classes/1/lote', {
        investido_regular: true,
        data_investidura_regular: '31-13-2026'
      });
      assert.equal(badDate.status, 400);
      assert.equal(badDate.json.sucesso, false);
    } finally {
      await localSrv.cleanup();
    }
  });
});
