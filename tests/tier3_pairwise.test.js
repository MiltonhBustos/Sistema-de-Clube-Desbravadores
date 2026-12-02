'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

describe('Tier 3 — Cross-Feature Pairwise Integration & Isolation Scenarios', () => {
  let liveSnap;

  before(() => {
    liveSnap = snapshotLiveDb();
  });

  after(() => {
    if (liveSnap) assertLiveDbUnchanged(liveSnap);
  });

  it('T3-PAIR-01: strict multi-user isolation across specialties, shared catalog, classes, cartão virtual & personal docs', async () => {
    const srv = await startTestServer();
    try {
      const clientM = srv.createClient();
      const loginM = await clientM.post('/api/auth/login', { username: 'milton', password: '123456' });
      assert.equal(loginM.status, 200);

      const clientA = srv.createClient();
      const regA = await clientA.post('/api/auth/registrar', {
        username: 'user_alpha',
        nome_completo: 'Desbravador Alpha',
        password: 'Password123'
      });
      assert.equal(regA.status, 201);

      const clientB = srv.createClient();
      const regB = await clientB.post('/api/auth/registrar', {
        username: 'user_beta',
        nome_completo: 'Desbravador Beta',
        password: 'Password123'
      });
      assert.equal(regB.status, 201);

      // 1. Specialties & Shared Catalog Isolation (F10)
      const createA = await clientA.post('/api/especialidades', {
        nome: 'Especialidade Privada Alpha',
        area_id: 1,
        dificuldade: 'Médio',
        tipo: 'faixa',
        no_sgc: false
      });
      assert.equal(createA.status, 201);
      const idA = createA.json.dados.id;

      const listB = await clientB.get('/api/especialidades');
      assert.equal(listB.status, 200);
      assert.ok(!listB.json.dados.some(e => e.nome === 'Especialidade Privada Alpha'));

      const catB = await clientB.get('/api/catalogo?busca=Privada');
      assert.equal(catB.status, 200);
      assert.equal(catB.json.total, 0, 'Custom specialty MUST NOT pollute shared catalogo_especialidades');

      const getB = await clientB.get(`/api/especialidades/${idA}`);
      assert.equal(getB.status, 404);
      const putB = await clientB.put(`/api/especialidades/${idA}`, { nome: 'Hacked' });
      assert.equal(putB.status, 404);
      const delB = await clientB.delete(`/api/especialidades/${idA}`);
      assert.equal(delB.status, 404);
      const homB = await clientB.post(`/api/especialidades/${idA}/homologar`);
      assert.equal(homB.status, 404);
      const metaB = await clientB.post(`/api/especialidades/${idA}/concluir-meta`);
      assert.equal(metaB.status, 404);

      const checkA = await clientA.get(`/api/especialidades/${idA}`);
      assert.equal(checkA.status, 200);
      assert.equal(checkA.json.dados.nome, 'Especialidade Privada Alpha');

      // 2. Classes, Requirements & Cartão Virtual Isolation
      const reqSignA = await clientA.post('/api/classes/requisitos/1', {
        concluido: true,
        data_conclusao: '2026-11-10',
        assinatura: 'Cons. Alpha'
      });
      assert.equal(reqSignA.status, 200);

      const invA = await clientA.post('/api/classes/1/lote', {
        investido_regular: true,
        data_investidura_regular: '2026-11-11'
      });
      assert.equal(invA.status, 200);

      const amigoB = await clientB.get('/api/classes/AMIGO');
      assert.equal(amigoB.status, 200);
      assert.equal(amigoB.json.dados.regular.concluidos, 0);
      assert.equal(amigoB.json.dados.investidura.investido_regular, false);
      const req1B = amigoB.json.dados.secoes.flatMap(s => s.itens).find(r => r.id === 1);
      assert.equal(req1B.concluido, false);

      const cartaoB = await clientB.get('/api/cartao-virtual');
      assert.equal(cartaoB.status, 200);
      assert.equal(cartaoB.json.dados.total_requisitos_assinados, 0);
      assert.equal(cartaoB.json.dados.especialidades_faixa.length, 0);
      assert.equal(cartaoB.json.dados.perfil.username, 'user_beta');

      // 3. Personal Static Docs Isolation (/planilha & /requerimento)
      const personalDocPaths = [
        '/planilha',
        '/requerimento',
        '/01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html',
        '/03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html'
      ];

      const unauth = srv.createClient();
      for (const p of personalDocPaths) {
        const resUnauth = await unauth.get(p);
        assert.equal(resUnauth.status, 401, `Unauth ${p} expected 401`);

        const resB = await clientB.get(p);
        assert.equal(resB.status, 403, `Non-owner user_beta ${p} expected 403`);

        const resM = await clientM.get(p);
        assert.equal(resM.status, 200, `Owner milton ${p} expected 200`);
      }
    } finally {
      await srv.cleanup();
    }
  });

  it('T3-PAIR-02: password change revokes all active sessions across concurrent clients', async () => {
    const srv = await startTestServer();
    try {
      const client1 = srv.createClient();
      const reg = await client1.post('/api/auth/registrar', {
        username: 'user_sessions',
        nome_completo: 'Multi Session User',
        password: 'OldPassword123'
      });
      assert.equal(reg.status, 201);

      const client2 = srv.createClient();
      const login2 = await client2.post('/api/auth/login', {
        username: 'user_sessions',
        password: 'OldPassword123'
      });
      assert.equal(login2.status, 200);

      const client3 = srv.createClient();
      const login3 = await client3.post('/api/auth/login', {
        username: 'user_sessions',
        password: 'OldPassword123'
      });
      assert.equal(login3.status, 200);

      for (const c of [client1, client2, client3]) {
        const stats = await c.get('/api/estatisticas');
        assert.equal(stats.status, 200);
        const sess = await c.get('/api/auth/sessao');
        assert.equal(sess.json.autenticado, true);
      }

      const pwChange = await client1.post('/api/perfil/senha', {
        senha_atual: 'OldPassword123',
        nova_senha: 'NewPassword456'
      });
      assert.equal(pwChange.status, 200);

      for (const staleClient of [client2, client3]) {
        const stats = await staleClient.get('/api/estatisticas');
        assert.equal(stats.status, 401);
        const createEsp = await staleClient.post('/api/especialidades', {
          nome: 'Should Fail',
          area_id: 1
        });
        assert.equal(createEsp.status, 401);
        const sess = await staleClient.get('/api/auth/sessao');
        assert.equal(sess.status, 200);
        assert.equal(sess.json.autenticado, false);
        assert.equal(sess.json.usuario, null);
      }

      const oldLogin = await srv.createClient().post('/api/auth/login', {
        username: 'user_sessions',
        password: 'OldPassword123'
      });
      assert.equal(oldLogin.status, 401);

      const client4 = srv.createClient();
      const newLogin = await client4.post('/api/auth/login', {
        username: 'user_sessions',
        password: 'NewPassword456'
      });
      assert.equal(newLogin.status, 200);
      const stats4 = await client4.get('/api/estatisticas');
      assert.equal(stats4.status, 200);
    } finally {
      await srv.cleanup();
    }
  });

  it('T3-PAIR-03: concluir-meta promotes Zoonoses -> faixa, unlocks Mestrado em Saúde, and updates 4 downstream views', async () => {
    const srv = await startTestServer();
    try {
      const milton = srv.createClient();
      const login = await milton.post('/api/auth/login', { username: 'milton', password: '123456' });
      assert.equal(login.status, 200);

      const metas = await milton.get('/api/especialidades?tipo=meta');
      assert.equal(metas.status, 200);
      const zoonoses = metas.json.dados.find(m => m.codigo_dsa === 'CS-043' || m.nome === 'Zoonoses');
      assert.ok(zoonoses, 'Expected Zoonoses (CS-043) in milton metas');

      const promote = await milton.post(`/api/especialidades/${zoonoses.id}/concluir-meta`);
      assert.equal(promote.status, 200);
      assert.equal(promote.json.dados.tipo, 'faixa');
      assert.equal(promote.json.dados.na_faixa, true);
      assert.equal(promote.json.dados.no_sgc, false);
      assert.equal(promote.json.mestrado_desbloqueado, 'Mestrado em Saúde');

      // 1. /api/estatisticas
      const stats = await milton.get('/api/estatisticas');
      assert.equal(stats.status, 200);
      assert.equal(stats.json.dados.total_faixa, 81);
      assert.equal(stats.json.dados.metas_ativas, 4);
      assert.equal(stats.json.dados.pendentes_sgc, 11);
      assert.equal(stats.json.dados.mestrados_conquistados, 7);

      // 2. /api/mestrados
      const mestrados = await milton.get('/api/mestrados');
      assert.equal(mestrados.status, 200);
      const saude = mestrados.json.dados.find(m => m.codigo === 'ME-011');
      assert.equal(saude.nome, 'Mestrado em Saúde');
      assert.equal(saude.conquistado, 1);
      assert.equal(saude.concluidas, 7);
      assert.equal(saude.faltam, 0);

      // 3. /api/catalogo?busca=Zoonoses
      const cat = await milton.get('/api/catalogo?busca=Zoonoses');
      assert.equal(cat.status, 200);
      const zCat = cat.json.dados.find(i => i.nome === 'Zoonoses');
      assert.ok(zCat);
      assert.equal(zCat.ja_possui, true);
      assert.equal(zCat.status_usuario, 'faixa');

      // 4. /api/cartao-virtual
      const cartao = await milton.get('/api/cartao-virtual');
      assert.equal(cartao.status, 200);
      assert.equal(cartao.json.dados.especialidades_faixa.length, 81);
      assert.equal(cartao.json.dados.mestrados_conquistados.length, 7);
    } finally {
      await srv.cleanup();
    }
  });

  it('T3-PAIR-04: server restart persistence on isolated temp DB preserves user data and avoids duplicate re-seeding', async () => {
    let srv = await startTestServer();
    try {
      const client = srv.createClient();
      const reg = await client.post('/api/auth/registrar', {
        username: 'user_persist',
        nome_completo: 'Persist Teste',
        password: 'Password123'
      });
      assert.equal(reg.status, 201);

      const customEsp = await client.post('/api/especialidades', {
        nome: 'Sobrevivência Teste',
        area_id: 1,
        dificuldade: 'Difícil',
        tipo: 'faixa',
        no_sgc: true
      });
      assert.equal(customEsp.status, 201);

      const cat = await client.get('/api/catalogo');
      const [c1, c2] = cat.json.dados;
      const lote = await client.post('/api/especialidades/lote', {
        catalogo_ids: [c1.id, c2.id],
        tipo: 'meta'
      });
      assert.equal(lote.status, 201);

      const amigoBefore = await client.get('/api/classes/AMIGO');
      const reqId = amigoBefore.json.dados.secoes[0].itens[0].id;
      const signReq = await client.post(`/api/classes/requisitos/${reqId}`, {
        concluido: true,
        data_conclusao: '2026-11-20',
        assinatura: 'Cons. Persist'
      });
      assert.equal(signReq.status, 200);

      const inv = await client.post('/api/classes/1/lote', {
        investido_regular: true,
        data_investidura_regular: '2026-11-20'
      });
      assert.equal(inv.status, 200);

      // Restart server on same isolated temp DB
      srv = await srv.restart();

      const clientAfter = srv.createClient();
      const loginAfter = await clientAfter.post('/api/auth/login', {
        username: 'user_persist',
        password: 'Password123'
      });
      assert.equal(loginAfter.status, 200);

      const espAfter = await clientAfter.get('/api/especialidades');
      assert.equal(espAfter.status, 200);
      assert.equal(espAfter.json.total, 3);
      assert.equal(espAfter.json.dados.filter(e => e.tipo === 'faixa').length, 1);
      assert.equal(espAfter.json.dados.filter(e => e.tipo === 'meta').length, 2);

      const amigoAfter = await clientAfter.get('/api/classes/AMIGO');
      assert.equal(amigoAfter.status, 200);
      assert.equal(amigoAfter.json.dados.investidura.investido_regular, true);
      assert.equal(amigoAfter.json.dados.investidura.data_investidura_regular, '2026-11-20');
      const reqAfter = amigoAfter.json.dados.secoes.flatMap(s => s.itens).find(r => r.id === reqId);
      assert.equal(reqAfter.concluido, true);
      assert.equal(reqAfter.assinatura, 'Cons. Persist');

      // Milton must still have exact 80 faixa + 5 meta (no duplicate re-seeding)
      const miltonAfter = srv.createClient();
      const mLogin = await miltonAfter.post('/api/auth/login', { username: 'milton', password: '123456' });
      assert.equal(mLogin.status, 200);
      const mStats = await miltonAfter.get('/api/estatisticas');
      assert.equal(mStats.json.dados.total_faixa, 80);
      assert.equal(mStats.json.dados.metas_ativas, 5);
    } finally {
      await srv.cleanup();
    }
  });
});
