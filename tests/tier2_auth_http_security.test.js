'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const {
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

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

function rawHttpRequest(port, { method = 'GET', path = '/', headers = {}, body = '' }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve({ status: res.statusCode, headers: res.headers, rawBuffer: buf, rawText: buf.toString('utf8') });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function rawTcpSend(port, rawPayload) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    const chunks = [];
    sock.setTimeout(5000, () => {
      sock.destroy(new Error('Raw TCP timeout'));
    });
    sock.on('connect', () => {
      sock.write(rawPayload);
    });
    sock.on('data', c => chunks.push(c));
    sock.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    sock.on('error', (err) => {
      if (chunks.length > 0) {
        resolve(Buffer.concat(chunks).toString('utf8'));
      } else {
        reject(err);
      }
    });
  });
}

describe('Tier 2 — Auth, Session Hardening, HTTP Parser & Static Path Security', () => {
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

  async function registerUser(username, password = 'Password123') {
    const client = srv.createClient();
    const res = await client.post('/api/auth/registrar', {
      username,
      nome_completo: `Teste ${username}`,
      password
    });
    assert.equal(res.status, 201, `Failed registering ${username}: ${res.rawText}`);
    return { client, res };
  }

  // =========================================================================
  // Area 1: Auth & Session Hardening Boundaries (T2-AUTH-01 .. T2-AUTH-09)
  // =========================================================================

  it('T2-AUTH-01: invalid login credentials & non-string type confusion', async () => {
    const cases = [
      { username: 'milton', password: 'wrongpassword' },
      { username: 'usuario_inexistente_xyz', password: 'Password123' },
      { username: '', password: '123456' },
      { username: '   ', password: '123456' },
      { username: 'milton', password: '' },
      { username: 12345, password: '123456' },
      { username: 'milton', password: ['123456'] },
      { username: 'milton', password: { a: 1 } },
      { username: 'milton', password: null }
    ];

    for (const chunk of [cases.slice(0, 5), cases.slice(5)]) {
      const localSrv = await startTestServer();
      try {
        for (const payload of chunk) {
          const client = localSrv.createClient();
          const res = await client.post('/api/auth/login', payload);
          assertCleanErrorJson(res, [400, 401], `login ${JSON.stringify(payload)}`);
          assert.equal(client.getCookie('dvb_session'), undefined);
          assert.equal(res.json.token, undefined);
          assert.equal(res.json.usuario, undefined);
        }
      } finally {
        await localSrv.cleanup();
      }
    }
  });

  it('T2-AUTH-02: registration input & type confusion boundaries', async () => {
    const invalidPayloads = [
      { username: 'ab', nome_completo: 'Teste Valido', password: 'Password1' },
      { username: 'user name', nome_completo: 'Teste Valido', password: 'Password1' },
      { username: 'usuário', nome_completo: 'Teste Valido', password: 'Password1' },
      { username: 'milton', nome_completo: 'Teste Valido', password: 'Password1' },
      { username: 'MILTON', nome_completo: 'Teste Valido', password: 'Password1' },
      { username: 'valid_b1', nome_completo: '', password: 'Password1' },
      { username: 'valid_b2', nome_completo: '   ', password: 'Password1' },
      { username: 'valid_b3', nome_completo: 'A', password: 'Password1' },
      { username: ['abc123'], nome_completo: 'Teste', password: 'Password1' },
      { username: 'valid_u1', nome_completo: 123, password: 'Password1' },
      { username: 'valid_u2', nome_completo: 'Teste', password: ['Password1'] },
      { username: 'valid_d1', nome_completo: 'Teste Valido', password: 'Password1', data_nascimento: '2026-13-45' },
      { username: 'valid_d2', nome_completo: 'Teste Valido', password: 'Password1', data_nascimento: 'not-a-date' }
    ];

    // Split 13 payloads across 3 dedicated server instances (5 + 4 + 4 <= 5 per instance);
    // valid_u1 and valid_u2 live in the 3rd chunk so ghost-user login checks run on that same server.
    const chunks = [
      { payloads: invalidPayloads.slice(0, 5), ghostUsers: [] },
      { payloads: invalidPayloads.slice(5, 9), ghostUsers: [] },
      { payloads: invalidPayloads.slice(9), ghostUsers: ['valid_u1', 'valid_u2'] }
    ];

    for (const { payloads, ghostUsers } of chunks) {
      const localSrv = await startTestServer();
      try {
        for (const payload of payloads) {
          const client = localSrv.createClient();
          const res = await client.post('/api/auth/registrar', payload);
          assertCleanErrorJson(res, [400], `register ${JSON.stringify(payload)}`);
          assert.equal(client.getCookie('dvb_session'), undefined);
        }

        for (const ghostUser of ghostUsers) {
          const c = localSrv.createClient();
          const loginRes = await c.post('/api/auth/login', { username: ghostUser, password: 'Password1' });
          assert.equal(loginRes.status, 401);
        }
      } finally {
        await localSrv.cleanup();
      }
    }
  });

  it('T2-AUTH-03: password length lower & upper bounds (1..5, 6, 128, 129+)', async () => {
    // Dedicated server A: lower bounds (1..5 rejected, 6 accepted) -> <= 5 registrar, <= 4 senha, 1 login
    const lowSrv = await startTestServer();
    try {
      const baseClient = lowSrv.createClient();
      const baseReg = await baseClient.post('/api/auth/registrar', {
        username: 'pw_bounds_base',
        nome_completo: 'Bounds Base',
        password: 'Password123'
      });
      assert.equal(baseReg.status, 201);

      // Lengths 1, 3, 5 rejected on register & password-change
      for (const shortPw of ['a', 'abc', '12345']) {
        const rClient = lowSrv.createClient();
        const rRes = await rClient.post('/api/auth/registrar', {
          username: `short_${shortPw.length}`,
          nome_completo: 'Short Test',
          password: shortPw
        });
        assertCleanErrorJson(rRes, [400], `register short len=${shortPw.length}`);

        const cRes = await baseClient.post('/api/perfil/senha', {
          senha_atual: 'Password123',
          nova_senha: shortPw
        });
        assertCleanErrorJson(cRes, [400], `change pw short len=${shortPw.length}`);
      }

      // Length 6 accepted on register, password-change, and login
      const client6 = lowSrv.createClient();
      const reg6 = await client6.post('/api/auth/registrar', {
        username: 'pw_len6',
        nome_completo: 'Len 6',
        password: 'abc123'
      });
      assert.equal(reg6.status, 201);

      const chg6 = await client6.post('/api/perfil/senha', {
        senha_atual: 'abc123',
        nova_senha: 'xyz789'
      });
      assert.equal(chg6.status, 200);

      const login6 = await lowSrv.createClient().post('/api/auth/login', {
        username: 'pw_len6',
        password: 'xyz789'
      });
      assert.equal(login6.status, 200);
    } finally {
      await lowSrv.cleanup();
    }

    // Dedicated server B: upper bounds (128 accepted, 129 & 1000 rejected) -> <= 4 registrar, <= 3 senha, <= 3 login
    const highSrv = await startTestServer();
    try {
      const baseClient = highSrv.createClient();
      const baseReg = await baseClient.post('/api/auth/registrar', {
        username: 'pw_bounds_base2',
        nome_completo: 'Bounds Base 2',
        password: 'Password123'
      });
      assert.equal(baseReg.status, 201);

      // Length 128 accepted on register, password-change, and login
      const pw128a = 'x'.repeat(128);
      const pw128b = 'y'.repeat(128);
      const client128 = highSrv.createClient();
      const reg128 = await client128.post('/api/auth/registrar', {
        username: 'pw_len128',
        nome_completo: 'Len 128',
        password: pw128a
      });
      assert.equal(reg128.status, 201);

      const chg128 = await client128.post('/api/perfil/senha', {
        senha_atual: pw128a,
        nova_senha: pw128b
      });
      assert.equal(chg128.status, 200);

      const login128 = await highSrv.createClient().post('/api/auth/login', {
        username: 'pw_len128',
        password: pw128b
      });
      assert.equal(login128.status, 200);

      // Lengths 129 and 1000 rejected on register, password-change, and login
      for (const longLen of [129, 1000]) {
        const longPw = 'z'.repeat(longLen);
        const rRes = await highSrv.createClient().post('/api/auth/registrar', {
          username: `pw_len_${longLen}`,
          nome_completo: 'Long Pw',
          password: longPw
        });
        assertCleanErrorJson(rRes, [400], `register len=${longLen}`);

        const cRes = await baseClient.post('/api/perfil/senha', {
          senha_atual: 'Password123',
          nova_senha: longPw
        });
        assertCleanErrorJson(cRes, [400], `change pw len=${longLen}`);

        const start = Date.now();
        const lRes = await highSrv.createClient().post('/api/auth/login', {
          username: 'pw_bounds_base2',
          password: longPw
        });
        const elapsed = Date.now() - start;
        assertCleanErrorJson(lRes, [400, 401], `login len=${longLen}`);
        assert.ok(elapsed < 2000, `Login with len=${longLen} took too long (${elapsed}ms)`);
      }
    } finally {
      await highSrv.cleanup();
    }
  });

  it('T2-AUTH-04: rate limiting on POST /api/auth/login (dedicated server instance)', async () => {
    const rlSrv = await startTestServer();
    try {
      const setup = rlSrv.createClient();
      const reg = await setup.post('/api/auth/registrar', {
        username: 'rl_user',
        nome_completo: 'Rate Limit User',
        password: 'Password123'
      });
      assert.equal(reg.status, 201);

      const attacker = rlSrv.createClient();
      const statuses = [];
      let last429 = null;
      for (let i = 0; i < 20; i++) {
        const res = await attacker.post('/api/auth/login', {
          username: 'rl_user',
          password: `wrong-${i}`
        });
        statuses.push(res.status);
        if (res.status === 429) {
          last429 = res;
        }
      }

      assert.ok(
        statuses.includes(429),
        `Expected HTTP 429 during 20 bad login attempts, got statuses: ${JSON.stringify(statuses)}`
      );
      assertCleanErrorJson(last429, [429], 'login rate limit');

      // Separate clean server instance logs in normally without shared rate-limit pollution
      const cleanClient = srv.createClient();
      const cleanLogin = await cleanClient.post('/api/auth/login', {
        username: 'milton',
        password: '123456'
      });
      assert.equal(cleanLogin.status, 200);
    } finally {
      await rlSrv.cleanup();
    }
  });

  it('T2-AUTH-05: rate limiting on POST /api/perfil/senha and POST /api/auth/registrar (dedicated server instance)', async () => {
    const rlSrv = await startTestServer();
    try {
      const client = rlSrv.createClient();
      const reg = await client.post('/api/auth/registrar', {
        username: 'rl_pw_user',
        nome_completo: 'Rate Limit Pw',
        password: 'Password123'
      });
      assert.equal(reg.status, 201);

      const pwStatuses = [];
      let pw429 = null;
      for (let i = 0; i < 20; i++) {
        const res = await client.post('/api/perfil/senha', {
          senha_atual: `wrong-${i}`,
          nova_senha: 'NewPassword123'
        });
        pwStatuses.push(res.status);
        if (res.status === 429) pw429 = res;
      }
      assert.ok(
        pwStatuses.includes(429),
        `Expected HTTP 429 on /api/perfil/senha burst, got: ${JSON.stringify(pwStatuses)}`
      );
      assertCleanErrorJson(pw429, [429], 'perfil/senha rate limit');

      const regStatuses = [];
      let reg429 = null;
      for (let i = 0; i < 20; i++) {
        const c = rlSrv.createClient();
        const res = await c.post('/api/auth/registrar', {
          username: `rl_reg_${i}`,
          nome_completo: 'Rate Limit Reg',
          password: '123' // triggers fast validation/rate limit without creating extra noise
        });
        regStatuses.push(res.status);
        if (res.status === 429) reg429 = res;
      }
      assert.ok(
        regStatuses.includes(429),
        `Expected HTTP 429 on /api/auth/registrar burst, got: ${JSON.stringify(regStatuses)}`
      );
      assertCleanErrorJson(reg429, [429], 'auth/registrar rate limit');

      const health = await rlSrv.createClient().get('/api/tunel');
      assert.equal(health.status, 200);
    } finally {
      await rlSrv.cleanup();
    }
  });

  it('T2-AUTH-06: cookie flags (HttpOnly, SameSite=Lax, Secure on HTTPS, logout)', async () => {
    const cookieSrv = await startTestServer();
    try {
      // Plain HTTP register & login -> NO Secure flag
      const httpRegClient = cookieSrv.createClient();
      const regHttp = await httpRegClient.post('/api/auth/registrar', {
        username: 'cookie_flags_t2',
        nome_completo: 'Cookie Flags',
        password: 'Password123'
      });
      assert.equal(regHttp.status, 201);
      const regHttpCookie = httpRegClient.getLastSetCookies().find(c => c.startsWith('dvb_session='));
      assert.ok(regHttpCookie);
      assert.match(regHttpCookie, /HttpOnly/i);
      assert.match(regHttpCookie, /SameSite=Lax/i);
      assert.match(regHttpCookie, /Path=\//i);
      assert.ok(!/;\s*Secure\b/i.test(regHttpCookie), `Plain HTTP cookie must NOT set Secure: ${regHttpCookie}`);

      const httpLoginClient = cookieSrv.createClient();
      const loginHttp = await httpLoginClient.post('/api/auth/login', {
        username: 'cookie_flags_t2',
        password: 'Password123'
      });
      assert.equal(loginHttp.status, 200);
      const loginHttpCookie = httpLoginClient.getLastSetCookies().find(c => c.startsWith('dvb_session='));
      assert.ok(loginHttpCookie);
      assert.ok(!/;\s*Secure\b/i.test(loginHttpCookie), `Plain HTTP login cookie must NOT set Secure: ${loginHttpCookie}`);

      // HTTPS (X-Forwarded-Proto: https) register & login -> MUST include Secure
      const httpsRegClient = cookieSrv.createClient();
      const regHttps = await httpsRegClient.post(
        '/api/auth/registrar',
        { username: 'cookie_https_t2', nome_completo: 'Cookie HTTPS', password: 'Password123' },
        { headers: { 'X-Forwarded-Proto': 'https' } }
      );
      assert.equal(regHttps.status, 201);
      const regHttpsCookie = httpsRegClient.getLastSetCookies().find(c => c.startsWith('dvb_session='));
      assert.ok(regHttpsCookie);
      assert.match(regHttpsCookie, /HttpOnly/i);
      assert.match(regHttpsCookie, /SameSite=Lax/i);
      assert.match(regHttpsCookie, /;\s*Secure\b/i);

      const capturedToken = httpsRegClient.getCookie('dvb_session');
      const logoutHttps = await httpsRegClient.post('/api/auth/logout', undefined, {
        headers: { 'X-Forwarded-Proto': 'https' }
      });
      assert.equal(logoutHttps.status, 200);
      const logoutCookie = httpsRegClient.getLastSetCookies().find(c => c.startsWith('dvb_session='));
      assert.ok(logoutCookie);
      assert.match(logoutCookie, /Max-Age=0/i);
      assert.match(logoutCookie, /HttpOnly/i);
      assert.match(logoutCookie, /SameSite=Lax/i);
      assert.match(logoutCookie, /;\s*Secure\b/i);

      // Old cookie & Bearer token revoked in DB
      const replayCookie = await cookieSrv.createClient().get('/api/estatisticas', {
        headers: { Cookie: `dvb_session=${capturedToken}` }
      });
      assert.equal(replayCookie.status, 401);

      const replayBearer = await cookieSrv.createClient().get('/api/estatisticas', {
        noCookies: true,
        headers: { Authorization: `Bearer ${capturedToken}` }
      });
      assert.equal(replayBearer.status, 401);
    } finally {
      await cookieSrv.cleanup();
    }
  });

  it('T2-AUTH-07: session revocation on password change & SHA-256 hashed session token in DB', async () => {
    const revSrv = await startTestServer();
    try {
      const clientA = revSrv.createClient();
      const reg = await clientA.post('/api/auth/registrar', {
        username: 'pw_rev_user',
        nome_completo: 'Revocation User',
        password: 'Password123'
      });
      assert.equal(reg.status, 201);
      const tokenA = clientA.getCookie('dvb_session');

      const clientB = revSrv.createClient();
      const loginB = await clientB.post('/api/auth/login', {
        username: 'pw_rev_user',
        password: 'Password123'
      });
      assert.equal(loginB.status, 200);
      const tokenB = clientB.getCookie('dvb_session');

      // Inspect temp SQLite sessoes table directly (read-only)
      const roDb = new DatabaseSync(revSrv.dbPath, { readOnly: true });
      let sessionRows;
      try {
        sessionRows = roDb.prepare('SELECT token FROM sessoes').all();
      } finally {
        roDb.close();
      }
      const storedTokens = sessionRows.map(r => r.token);
      assert.ok(!storedTokens.includes(tokenA), 'sessoes.token MUST NOT store raw plaintext token A');
      assert.ok(!storedTokens.includes(tokenB), 'sessoes.token MUST NOT store raw plaintext token B');
      const hashA = crypto.createHash('sha256').update(tokenA).digest('hex');
      const hashB = crypto.createHash('sha256').update(tokenB).digest('hex');
      assert.ok(storedTokens.includes(hashA), 'Expected SHA-256 hex digest of token A in sessoes');
      assert.ok(storedTokens.includes(hashB), 'Expected SHA-256 hex digest of token B in sessoes');

      const chg = await clientA.post('/api/perfil/senha', {
        senha_atual: 'Password123',
        nova_senha: 'NewPassword456'
      });
      assert.equal(chg.status, 200);

      // Session B MUST be revoked immediately
      const statsB = await clientB.get('/api/estatisticas');
      assert.equal(statsB.status, 401);
      assert.equal(statsB.json.nao_autenticado, true);

      const oldLogin = await revSrv.createClient().post('/api/auth/login', {
        username: 'pw_rev_user',
        password: 'Password123'
      });
      assert.equal(oldLogin.status, 401);

      const newLogin = await revSrv.createClient().post('/api/auth/login', {
        username: 'pw_rev_user',
        password: 'NewPassword456'
      });
      assert.equal(newLogin.status, 200);
    } finally {
      await revSrv.cleanup();
    }
  });

  it('T2-AUTH-08: unauthenticated access rejected (401) across ALL protected /api/* endpoints', async () => {
    const protectedEndpoints = [
      ['PUT', '/api/perfil'],
      ['POST', '/api/perfil/senha'],
      ['GET', '/api/estatisticas'],
      ['GET', '/api/areas'],
      ['GET', '/api/catalogo'],
      ['POST', '/api/especialidades/lote'],
      ['GET', '/api/especialidades'],
      ['POST', '/api/especialidades'],
      ['GET', '/api/especialidades/1'],
      ['PUT', '/api/especialidades/1'],
      ['DELETE', '/api/especialidades/1'],
      ['POST', '/api/especialidades/1/homologar'],
      ['POST', '/api/especialidades/1/concluir-meta'],
      ['GET', '/api/mestrados'],
      ['GET', '/api/classes'],
      ['POST', '/api/classes/requisitos/1'],
      ['POST', '/api/classes/1/lote'],
      ['GET', '/api/classes/AMIGO'],
      ['GET', '/api/cartao-virtual'],
      ['GET', '/api/exportar/csv'],
      ['POST', '/api/reset'],
      ['GET', '/api/rota_desconhecida']
    ];

    const authVariants = [
      { label: 'no-auth', headers: {} },
      { label: 'forged-cookie', headers: { Cookie: 'dvb_session=invalidtoken123456' } },
      { label: 'forged-bearer', headers: { Authorization: 'Bearer invalidtoken123456' } }
    ];

    for (const [method, endpoint] of protectedEndpoints) {
      for (const variant of authVariants) {
        const client = srv.createClient();
        const res = await client.request(endpoint, {
          method,
          headers: variant.headers,
          body: method === 'POST' || method === 'PUT' ? {} : undefined
        });
        assert.equal(res.status, 401, `${method} ${endpoint} (${variant.label}): expected 401, got ${res.status}`);
        assert.equal(res.json.sucesso, false);
        assert.equal(res.json.nao_autenticado, true);
        assert.equal(res.json.dados, undefined);
      }
    }
  });

  it('T2-AUTH-09: unauthenticated access blocked on personal & restricted static routes', async () => {
    const restrictedStatic = [
      '/planilha',
      '/requerimento',
      '/PLANILHA_ESPECIALIDADES.csv',
      '/01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html',
      '/01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.csv',
      '/02_CADERNOS_MANUSCRITOS/CS-031_HABILIDADES_EM_MATEMATICA_I.docx',
      '/03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html',
      '/04_MODELOS_E_ANEXOS/MODELO%20BASE%20DE%20ESPECIALIDADES.docx'
    ];

    for (const p of restrictedStatic) {
      const res = await rawHttpRequest(srv.port, { path: p });
      assert.ok(
        [401, 403].includes(res.status),
        `Expected 401 or 403 for unauthenticated GET ${p}, got ${res.status}`
      );
      assert.ok(!res.rawText.includes('Acampamento 1'), `Leaked specialty data on ${p}`);
      assert.ok(!res.rawText.includes('Milton'), `Leaked user data on ${p}`);
      assert.ok(
        !(res.rawBuffer[0] === 0x50 && res.rawBuffer[1] === 0x4b && res.rawBuffer[2] === 0x03 && res.rawBuffer[3] === 0x04),
        `Leaked DOCX binary bytes on ${p}`
      );
    }
  });

  // =========================================================================
  // Area 2: HTTP Parser & Static Path Security Boundaries (T2-HTTP-01 .. T2-HTTP-07)
  // =========================================================================

  it('T2-HTTP-01: malformed Cookie headers do not crash server', async () => {
    const dedicatedSrv = await startTestServer();
    try {
      const sess1 = await rawHttpRequest(dedicatedSrv.port, { path: '/api/auth/sessao', headers: { Cookie: 'bad=%ZZ' } });
      assert.equal(sess1.status, 200);
      assert.equal(JSON.parse(sess1.rawText).autenticado, false);

      const stats1 = await rawHttpRequest(dedicatedSrv.port, { path: '/api/estatisticas', headers: { Cookie: 'bad=%ZZ' } });
      assert.equal(stats1.status, 401);

      const home1 = await rawHttpRequest(dedicatedSrv.port, { path: '/', headers: { Cookie: 'bad=%ZZ' } });
      assert.equal(home1.status, 200);

      const stats2 = await rawHttpRequest(dedicatedSrv.port, {
        path: '/api/estatisticas',
        headers: { Cookie: 'dvb_session=%E0%A4%A; other=1' }
      });
      assert.equal(stats2.status, 401);

      const sess2 = await rawHttpRequest(dedicatedSrv.port, { path: '/api/auth/sessao', headers: { Cookie: ';;;===;' } });
      assert.equal(sess2.status, 200);
      assert.equal(JSON.parse(sess2.rawText).autenticado, false);

      const health = await dedicatedSrv.createClient().get('/api/tunel');
      assert.equal(health.status, 200);
    } finally {
      await dedicatedSrv.cleanup();
    }
  });

  it('T2-HTTP-02: malformed Host headers & invalid URL percent-encoding do not crash server', async () => {
    const dedicatedSrv = await startTestServer();
    try {
      const rawPayloads = [
        'GET /api/tunel HTTP/1.1\r\nHost: bad host:abc\r\nConnection: close\r\n\r\n',
        'GET /api/estatisticas HTTP/1.1\r\nHost: bad host:99999\r\nConnection: close\r\n\r\n',
        'GET /api/%ZZ HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n',
        'GET /%ZZ HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'
      ];

      for (const rawReq of rawPayloads) {
        const rawResp = await rawTcpSend(dedicatedSrv.port, rawReq);
        const statusMatch = rawResp.match(/^HTTP\/1\.[01]\s+(\d{3})/i);
        assert.ok(statusMatch, `Expected valid HTTP status line for malformed request, got: ${rawResp.slice(0, 120)}`);
        const code = Number(statusMatch[1]);
        assert.ok([400, 401, 403, 404].includes(code), `Expected 400/401/403/404, got ${code}`);
      }

      const health = await dedicatedSrv.createClient().get('/api/tunel');
      assert.equal(health.status, 200);
    } finally {
      await dedicatedSrv.cleanup();
    }
  });

  it('T2-HTTP-03: non-object, invalid, and oversized (>2MB) JSON request bodies', async () => {
    const invalidBodies = ['null', '[]', '[1, 2, 3]', '"string"', '123', 'true', '{invalid json'];

    const dedicatedSrv = await startTestServer();
    try {
      const client = dedicatedSrv.createClient();
      const regRes = await client.post('/api/auth/registrar', {
        username: 'http_json_t2',
        nome_completo: 'Teste http_json_t2',
        password: 'Password123'
      });
      assert.equal(regRes.status, 201, `Failed registering http_json_t2: ${regRes.rawText}`);

      const authEndpoints = [
        '/api/especialidades',
        '/api/especialidades/lote',
        '/api/perfil'
      ];

      for (const ep of authEndpoints) {
        const method = ep === '/api/perfil' ? 'PUT' : 'POST';
        for (const rawBody of invalidBodies) {
          const res = await client.request(ep, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: rawBody
          });
          assertCleanErrorJson(res, [400], `${method} ${ep} body=${rawBody}`);
        }
      }

      // First 4 invalidBodies on /api/auth/login (<= 5 POST /api/auth/login on dedicatedSrv)
      const loginClientA = dedicatedSrv.createClient();
      for (const rawBody of invalidBodies.slice(0, 4)) {
        const res = await loginClientA.request('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: rawBody
        });
        assertCleanErrorJson(res, [400], `POST /api/auth/login body=${rawBody}`);
      }

      // Oversized > 2MB payload
      const hugeBody = `{"nome":"${'a'.repeat(2_100_000)}"}`;
      try {
        const res = await client.request('/api/especialidades', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: hugeBody
        });
        assert.ok([400, 413].includes(res.status), `Expected 400 or 413 for >2MB body, got ${res.status}`);
      } catch {
        // Clean socket destruction on oversized payload is also acceptable
      }

      const health = await dedicatedSrv.createClient().get('/api/tunel');
      assert.equal(health.status, 200);
    } finally {
      await dedicatedSrv.cleanup();
    }

    // Remaining 3 invalidBodies on /api/auth/login on a second dedicated server (<= 5 POST /api/auth/login)
    const loginBodiesSrv = await startTestServer();
    try {
      const loginClientB = loginBodiesSrv.createClient();
      for (const rawBody of invalidBodies.slice(4)) {
        const res = await loginClientB.request('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: rawBody
        });
        assertCleanErrorJson(res, [400], `POST /api/auth/login body=${rawBody}`);
      }

      const health = await loginBodiesSrv.createClient().get('/api/tunel');
      assert.equal(health.status, 200);
    } finally {
      await loginBodiesSrv.cleanup();
    }
  });

  it('T2-HTTP-04: Windows %5C backslash & encoded static bypasses blocked unauthenticated & authenticated', async () => {
    const { client } = await registerUser('http_backslash_t2');
    const cookieHeader = `dvb_session=${client.getCookie('dvb_session')}`;

    const strictlyForbidden = [
      '/%5Cservidor.js',
      '/%5Cdatabase%5Cauth.js',
      '/%5Cdatabase%5Cespecialidades.sqlite',
      '/%5Cdatabase%5Cespecialidades.sqlite-wal',
      '/%5Cdatabase%5Cespecialidades.sqlite-shm',
      '/%5Cbin%5Ccloudflared.exe',
      '/database%5Cdatabase.js'
    ];

    for (const p of strictlyForbidden) {
      const unauth = await rawHttpRequest(srv.port, { path: p });
      assert.equal(unauth.status, 403, `Unauth GET ${p} expected 403, got ${unauth.status}`);

      const auth = await rawHttpRequest(srv.port, { path: p, headers: { Cookie: cookieHeader } });
      assert.equal(auth.status, 403, `Auth GET ${p} expected 403, got ${auth.status}`);
    }

    const personalBackslash = [
      '/%5C01_PLANILHAS_E_CONTROLE%5CPLANILHA_ESPECIALIDADES.html',
      '/%5C03_SECRETARIA_E_SGC%5CREQUERIMENTO_SECRETARIA_SGC.html'
    ];
    for (const p of personalBackslash) {
      const unauth = await rawHttpRequest(srv.port, { path: p });
      assert.ok([401, 403].includes(unauth.status), `Unauth GET ${p} expected 401/403, got ${unauth.status}`);
      assert.ok(!unauth.rawText.includes('Milton'));
    }
  });

  it('T2-HTTP-05: directory traversal & path.relative boundary enforcement', async () => {
    const { client } = await registerUser('http_trav_t2');
    const cookieHeader = `dvb_session=${client.getCookie('dvb_session')}`;

    const traversalPaths = [
      '/../servidor.js',
      '/../../package.json',
      '/%2e%2e/servidor.js',
      '/%2e%2e%5cservidor.js',
      '/01_PLANILHAS_E_CONTROLE/../../servidor.js',
      '/01_PLANILHAS_E_CONTROLE/..%5C..%5Cdatabase%5Cauth.js'
    ];

    for (const p of traversalPaths) {
      const unauth = await rawHttpRequest(srv.port, { path: p });
      assert.ok([403, 404].includes(unauth.status), `Unauth traversal ${p} expected 403/404, got ${unauth.status}`);
      assert.ok(!unauth.rawText.includes('require('));

      const auth = await rawHttpRequest(srv.port, { path: p, headers: { Cookie: cookieHeader } });
      assert.ok([403, 404].includes(auth.status), `Auth traversal ${p} expected 403/404, got ${auth.status}`);
      assert.ok(!auth.rawText.includes('require('));
    }
  });

  it('T2-HTTP-06: sensitive extensions (.sqlite*, .js, .bat, .exe, .md, .csv) blocked even when authenticated', async () => {
    const milton = srv.createClient();
    const login = await milton.post('/api/auth/login', { username: 'milton', password: '123456' });
    assert.equal(login.status, 200);
    const cookieHeader = `dvb_session=${milton.getCookie('dvb_session')}`;

    const blocked = [
      '/servidor.js',
      '/database/database.js',
      '/database/auth.js',
      '/database/seedData.js',
      '/database/especialidades.sqlite',
      '/database/especialidades.sqlite-wal',
      '/database/especialidades.sqlite-shm',
      '/INICIAR_SISTEMA.bat',
      '/INICIAR_NO_CELULAR.bat',
      '/bin/cloudflared.exe',
      '/ARQUITETURA_DO_SISTEMA.md',
      '/MAPA_DA_PASTA.md',
      '/01_PLANILHAS_E_CONTROLE/CONTROLE_DE_ESPECIALIDADES.md',
      '/02_CADERNOS_MANUSCRITOS/_fontes_markdown/CS-031_HABILIDADES_EM_MATEMATICA_I.md',
      '/03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.md',
      '/PLANILHA_ESPECIALIDADES.csv',
      '/01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.csv'
    ];

    for (const p of blocked) {
      const res = await rawHttpRequest(srv.port, { path: p, headers: { Cookie: cookieHeader } });
      assert.equal(res.status, 403, `Authenticated GET ${p} expected 403, got ${res.status}`);
    }
  });

  it('T2-HTTP-07: security headers & no wildcard/reflected CORS on sensitive routes', async () => {
    const { client } = await registerUser('http_headers_t2');

    const home = await srv.createClient().get('/');
    assert.equal(home.status, 200);
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(['DENY', 'SAMEORIGIN'].includes((home.headers.get('x-frame-options') || '').toUpperCase()));

    const qr = await srv.createClient().get('/qrcode');
    assert.equal(qr.status, 200);
    assert.equal(qr.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(['DENY', 'SAMEORIGIN'].includes((qr.headers.get('x-frame-options') || '').toUpperCase()));

    const unauthStats = await srv.createClient().get('/api/estatisticas', {
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(unauthStats.status, 401);
    assert.equal(unauthStats.headers.get('x-content-type-options'), 'nosniff');
    assert.notEqual(unauthStats.headers.get('access-control-allow-origin'), '*');
    assert.notEqual(unauthStats.headers.get('access-control-allow-origin'), 'https://evil.example');

    const authStats = await client.get('/api/estatisticas', {
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(authStats.status, 200);
    assert.equal(authStats.headers.get('x-content-type-options'), 'nosniff');
    assert.notEqual(authStats.headers.get('access-control-allow-origin'), '*');
    assert.notEqual(authStats.headers.get('access-control-allow-origin'), 'https://evil.example');

    const csv = await client.get('/api/exportar/csv');
    assert.equal(csv.status, 200);
    assert.equal(csv.headers.get('x-content-type-options'), 'nosniff');
    assert.notEqual(csv.headers.get('access-control-allow-origin'), '*');

    const opt = await client.request('/api/especialidades', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example' }
    });
    assert.notEqual(opt.headers.get('access-control-allow-origin'), '*');
    assert.notEqual(opt.headers.get('access-control-allow-origin'), 'https://evil.example');
  });

  it('T2-HTTP-08: dotfiles blocked, remote /api/tunel/reconectar rejected, and cross-origin API mutations blocked', async () => {
    const { client } = await registerUser('http_csrf_t2');
    const cookieHeader = `dvb_session=${client.getCookie('dvb_session')}`;

    // Dotfiles & hidden dirs blocked unauthenticated and authenticated
    const hiddenPaths = [
      '/.agents/rules/tech_stack.md',
      '/.env',
      '/.git/config',
      '/%2eagents/secret.txt'
    ];
    for (const p of hiddenPaths) {
      const u = await rawHttpRequest(srv.port, { path: p });
      assert.equal(u.status, 403, `Unauth hidden path ${p} expected 403, got ${u.status}`);
      const a = await rawHttpRequest(srv.port, { path: p, headers: { Cookie: cookieHeader } });
      assert.equal(a.status, 403, `Auth hidden path ${p} expected 403, got ${a.status}`);
    }

    // Remote proxy headers rejected on POST /api/tunel/reconectar
    const remoteCf = await srv.createClient().post('/api/tunel/reconectar', {}, {
      headers: { 'CF-Connecting-IP': '198.51.100.25' }
    });
    assert.equal(remoteCf.status, 403);
    assert.equal(remoteCf.json.sucesso, false);

    const remoteXff = await srv.createClient().post('/api/tunel/reconectar', {}, {
      headers: { 'X-Forwarded-For': '198.51.100.25' }
    });
    assert.equal(remoteXff.status, 403);
    assert.equal(remoteXff.json.sucesso, false);

    // Direct localhost allowed on POST /api/tunel/reconectar (under --no-tunnel stays disconnected)
    const localReconn = await srv.createClient().post('/api/tunel/reconectar', {});
    assert.equal(localReconn.status, 200);
    assert.equal(localReconn.json.sucesso, true);
    assert.equal(localReconn.json.dados.ativo, false);

    // Cross-origin mutating API request rejected (CSRF defense-in-depth)
    const crossOriginPost = await client.post(
      '/api/especialidades',
      { nome: 'CSRF Probe', area_id: 1, tipo: 'faixa', dificuldade: 'Fácil' },
      { headers: { Origin: 'https://evil.example' } }
    );
    assert.equal(crossOriginPost.status, 403);
    assert.equal(crossOriginPost.json.sucesso, false);

    // Same-origin mutating API request succeeds
    const sameOriginPost = await client.post(
      '/api/especialidades',
      { nome: 'Same Origin OK', area_id: 1, tipo: 'faixa', dificuldade: 'Fácil' },
      { headers: { Origin: srv.baseUrl } }
    );
    assert.equal(sameOriginPost.status, 201);
    assert.equal(sameOriginPost.json.sucesso, true);
  });
});
