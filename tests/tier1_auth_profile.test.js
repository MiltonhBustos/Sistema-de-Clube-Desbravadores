'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

describe('Tier 1 — Area 1: Auth, Session, Login, Register, Logout & Profile', () => {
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

  it('T1-AUTH-01: unauthenticated baseline & protected route rejection', async () => {
    const client = srv.createClient();

    const sessao = await client.get('/api/auth/sessao');
    assert.equal(sessao.status, 200);
    assert.equal(sessao.json.sucesso, true);
    assert.equal(sessao.json.autenticado, false);
    assert.equal(sessao.json.usuario, null);

    const stats = await client.get('/api/estatisticas');
    assert.equal(stats.status, 401);
    assert.equal(stats.json.sucesso, false);
    assert.equal(stats.json.nao_autenticado, true);
    assert.ok(typeof stats.json.erro === 'string' && stats.json.erro.length > 0);

    const putPerfil = await client.put('/api/perfil', { nome_completo: 'Teste' });
    assert.equal(putPerfil.status, 401);
    assert.equal(putPerfil.json.sucesso, false);

    const postSenha = await client.post('/api/perfil/senha', {
      senha_atual: '123456',
      nova_senha: 'abcdef'
    });
    assert.equal(postSenha.status, 401);
    assert.equal(postSenha.json.sucesso, false);
  });

  it('T1-AUTH-02: register new user sets HttpOnly SameSite=Lax cookie and authenticates session', async () => {
    const client = srv.createClient();
    const res = await client.post('/api/auth/registrar', {
      username: 'desbravador_t1',
      nome_completo: 'Ana Paula',
      password: 'Password123',
      clube: 'Pioneiros',
      unidade: 'Águia',
      cargo: 'Conselheira',
      data_nascimento: '2008-05-10',
      codigo_sgc: 'SGC-100'
    });

    assert.equal(res.status, 201);
    assert.equal(res.json.sucesso, true);
    assert.equal(res.json.usuario.username, 'desbravador_t1');
    assert.equal(res.json.usuario.nome_completo, 'Ana Paula');
    assert.equal(res.json.usuario.clube, 'Pioneiros');
    assert.equal(res.json.usuario.unidade, 'Águia');
    assert.equal(res.json.usuario.cargo, 'Conselheira');
    assert.equal(res.json.usuario.data_nascimento, '2008-05-10');
    assert.equal(res.json.usuario.codigo_sgc, 'SGC-100');
    assert.equal(res.json.usuario.senha_hash, undefined);
    assert.equal(res.json.usuario.senha_salt, undefined);

    const cookies = client.getLastSetCookies();
    assert.ok(cookies.length >= 1, 'Expected Set-Cookie header on register');
    const sessionCookie = cookies.find(c => c.startsWith('dvb_session='));
    assert.ok(sessionCookie, 'Expected dvb_session cookie');
    assert.match(sessionCookie, /HttpOnly/i);
    assert.match(sessionCookie, /SameSite=Lax/i);
    assert.match(sessionCookie, /Path=\//i);
    assert.match(sessionCookie, /Max-Age=604800/i);

    const sessao = await client.get('/api/auth/sessao');
    assert.equal(sessao.status, 200);
    assert.equal(sessao.json.autenticado, true);
    assert.equal(sessao.json.usuario.username, 'desbravador_t1');
  });

  it('T1-AUTH-03: register rejects invalid inputs and case-insensitive duplicate usernames', async () => {
    const invalidCases = [
      { username: 'ab', nome_completo: 'Nome Valido', password: 'Password123' },
      { username: 'user com espaco', nome_completo: 'Nome Valido', password: 'Password123' },
      { username: 'user!', nome_completo: 'Nome Valido', password: 'Password123' },
      { username: 'valid_user_a', nome_completo: 'A', password: 'Password123' },
      { username: 'valid_user_b', nome_completo: 'Nome Valido', password: '12345' },
      { username: 'valid_user_c', nome_completo: 'Nome Valido', password: 'x'.repeat(129) }
    ];

    // Server A: first 5 invalidCases (<= 5 POST /api/auth/registrar)
    const regSrvA = await startTestServer();
    try {
      const clientA = regSrvA.createClient();
      for (const payload of invalidCases.slice(0, 5)) {
        const res = await clientA.post('/api/auth/registrar', payload);
        assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
        assert.equal(res.json.sucesso, false);
        assert.ok(typeof res.json.erro === 'string' && res.json.erro.length > 0);
      }
    } finally {
      await regSrvA.cleanup();
    }

    // Server B: 1 valid + 1 invalid + 2 duplicate checks = 4 POST /api/auth/registrar
    const regSrvB = await startTestServer();
    try {
      const setupClient = regSrvB.createClient();
      const reg = await setupClient.post('/api/auth/registrar', {
        username: 'dup_check_t1',
        nome_completo: 'Carlos Silva',
        password: 'Password123'
      });
      assert.equal(reg.status, 201);

      const clientB = regSrvB.createClient();
      for (const payload of invalidCases.slice(5)) {
        const res = await clientB.post('/api/auth/registrar', payload);
        assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(payload)}`);
        assert.equal(res.json.sucesso, false);
        assert.ok(typeof res.json.erro === 'string' && res.json.erro.length > 0);
      }

      for (const dupUsername of ['DUP_CHECK_T1', 'MILTON']) {
        const dupRes = await clientB.post('/api/auth/registrar', {
          username: dupUsername,
          nome_completo: 'Outro Desbravador',
          password: 'Password123'
        });
        assert.ok([400, 409].includes(dupRes.status), `Expected 400/409 for duplicate ${dupUsername}, got ${dupRes.status}`);
        assert.equal(dupRes.json.sucesso, false);
        assert.ok(typeof dupRes.json.erro === 'string' && dupRes.json.erro.length > 0);
      }
    } finally {
      await regSrvB.cleanup();
    }
  });

  it('T1-AUTH-04: login supports case-insensitive username and rejects wrong password or unknown user', async () => {
    const loginSrv = await startTestServer();
    try {
      const client = loginSrv.createClient();

      const badPass = await client.post('/api/auth/login', {
        username: 'milton',
        password: 'wrong-password'
      });
      assert.equal(badPass.status, 401);
      assert.equal(badPass.json.sucesso, false);
      assert.equal(client.getCookie('dvb_session'), undefined);

      const unknownUser = await client.post('/api/auth/login', {
        username: 'usuario_que_nao_existe_999',
        password: 'Password123'
      });
      assert.equal(unknownUser.status, 401);
      assert.equal(unknownUser.json.sucesso, false);

      const okLogin = await client.post('/api/auth/login', {
        username: 'MILTON',
        password: '123456'
      });
      assert.equal(okLogin.status, 200);
      assert.equal(okLogin.json.sucesso, true);
      assert.equal(okLogin.json.usuario.username, 'milton');
      assert.ok(client.getCookie('dvb_session'), 'Expected dvb_session cookie on login');
    } finally {
      await loginSrv.cleanup();
    }
  });

  it('T1-AUTH-05: logout clears cookie and deletes DB session so replaying old cookie fails', async () => {
    const client = srv.createClient();
    const reg = await client.post('/api/auth/registrar', {
      username: 'logout_user_t1',
      nome_completo: 'Logout Teste',
      password: 'Password123'
    });
    assert.equal(reg.status, 201);

    const capturedSession = client.getCookie('dvb_session');
    assert.ok(capturedSession, 'Expected captured dvb_session value');

    const logoutRes = await client.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.json.sucesso, true);
    const clearCookie = client.getLastSetCookies().find(c => c.startsWith('dvb_session='));
    assert.ok(clearCookie, 'Expected Set-Cookie clearing dvb_session');
    assert.match(clearCookie, /Max-Age=0/i);

    const sessaoAfter = await client.get('/api/auth/sessao');
    assert.equal(sessaoAfter.status, 200);
    assert.equal(sessaoAfter.json.autenticado, false);
    assert.equal(sessaoAfter.json.usuario, null);

    // Replay captured cookie manually to prove server deleted the session row in SQLite
    const replayClient = srv.createClient();
    const replayRes = await replayClient.get('/api/estatisticas', {
      headers: { Cookie: `dvb_session=${capturedSession}` }
    });
    assert.equal(replayRes.status, 401);
    assert.equal(replayRes.json.sucesso, false);
    assert.equal(replayRes.json.nao_autenticado, true);
  });

  it('T1-AUTH-06: profile update (PUT /api/perfil) updates fields and rejects invalid nome_completo', async () => {
    const client = srv.createClient();
    const reg = await client.post('/api/auth/registrar', {
      username: 'perfil_user_t1',
      nome_completo: 'Ana Paula',
      password: 'Password123'
    });
    assert.equal(reg.status, 201);

    const updateRes = await client.put('/api/perfil', {
      nome_completo: 'Ana Paula Silva',
      clube: 'Estrela',
      unidade: 'Leão',
      cargo: 'Instrutora',
      data_nascimento: '2007-01-15',
      codigo_sgc: '998877'
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.sucesso, true);
    assert.equal(updateRes.json.usuario.nome_completo, 'Ana Paula Silva');
    assert.equal(updateRes.json.usuario.clube, 'Estrela');
    assert.equal(updateRes.json.usuario.unidade, 'Leão');
    assert.equal(updateRes.json.usuario.cargo, 'Instrutora');
    assert.equal(updateRes.json.usuario.data_nascimento, '2007-01-15');
    assert.equal(updateRes.json.usuario.codigo_sgc, '998877');

    const badUpdate = await client.put('/api/perfil', { nome_completo: 'X' });
    assert.equal(badUpdate.status, 400);
    assert.equal(badUpdate.json.sucesso, false);
  });

  it('T1-AUTH-07: password change validates current & new password and rotates login credentials', async () => {
    const client = srv.createClient();
    const reg = await client.post('/api/auth/registrar', {
      username: 'pw_change_t1',
      nome_completo: 'Troca Senha',
      password: 'Password123'
    });
    assert.equal(reg.status, 201);

    const wrongCurrent = await client.post('/api/perfil/senha', {
      senha_atual: 'WrongPass',
      nova_senha: 'NewPassword456'
    });
    assert.equal(wrongCurrent.status, 400);
    assert.equal(wrongCurrent.json.sucesso, false);

    const shortNew = await client.post('/api/perfil/senha', {
      senha_atual: 'Password123',
      nova_senha: '123'
    });
    assert.equal(shortNew.status, 400);
    assert.equal(shortNew.json.sucesso, false);

    const okChange = await client.post('/api/perfil/senha', {
      senha_atual: 'Password123',
      nova_senha: 'NewPassword456'
    });
    assert.equal(okChange.status, 200);
    assert.equal(okChange.json.sucesso, true);

    const freshClient = srv.createClient();
    const oldLogin = await freshClient.post('/api/auth/login', {
      username: 'pw_change_t1',
      password: 'Password123'
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await freshClient.post('/api/auth/login', {
      username: 'pw_change_t1',
      password: 'NewPassword456'
    });
    assert.equal(newLogin.status, 200);
    assert.equal(newLogin.json.sucesso, true);
  });

  it('T1-AUTH-08: HTTPS Secure cookie flag, Bearer auth support, and malformed JSON resilience', async () => {
    const httpsClient = srv.createClient();
    const loginHttps = await httpsClient.post(
      '/api/auth/login',
      { username: 'milton', password: '123456' },
      { headers: { 'X-Forwarded-Proto': 'https' } }
    );
    assert.equal(loginHttps.status, 200);
    const httpsCookie = httpsClient.getLastSetCookies().find(c => c.startsWith('dvb_session='));
    assert.ok(httpsCookie, 'Expected dvb_session cookie');
    assert.match(httpsCookie, /Secure/i);
    assert.match(httpsCookie, /HttpOnly/i);
    assert.match(httpsCookie, /SameSite=Lax/i);

    const token = loginHttps.json.token || httpsClient.getCookie('dvb_session');
    assert.ok(token, 'Expected session token for Bearer check');
    const bearerClient = srv.createClient();
    const statsRes = await bearerClient.get('/api/estatisticas', {
      noCookies: true,
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.json.sucesso, true);

    const badJsonClient = srv.createClient();
    const malformedRes = await badJsonClient.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid'
    });
    assert.equal(malformedRes.status, 400);
    assert.equal(malformedRes.json.sucesso, false);

    // Server still healthy after malformed JSON
    const health = await badJsonClient.get('/api/tunel');
    assert.equal(health.status, 200);
  });
});
