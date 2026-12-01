'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { execSync } = require('node:child_process');
const {
  ROOT_DIR,
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

function rawHttpGet(port, rawPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: rawPath,
        method: 'GET',
        headers
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk.toString(); });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

function getPort8080ListenersWin() {
  if (process.platform !== 'win32') return [];
  try {
    const out = execSync('netstat -ano | findstr :8080', { encoding: 'utf8' });
    return out
      .split(/\r?\n/)
      .filter(l => l.includes('LISTENING'))
      .map(l => l.trim().split(/\s+/).pop())
      .filter(Boolean)
      .sort();
  } catch {
    return [];
  }
}

describe('Tier 1 — Area 5: /api/tunel, Offline /qrcode, Static Security, .bat Launchers & Crash Resistance', () => {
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

  it('T1-INF-01: GET /api/tunel under --no-tunnel reports inactive non-connecting state and ephemeral port', async () => {
    const client = srv.createClient();
    const res = await client.get('/api/tunel');
    assert.equal(res.status, 200);
    assert.equal(res.json.sucesso, true);

    const dados = res.json.dados;
    assert.equal(dados.ativo, false);
    assert.equal(dados.url, null);
    assert.ok(
      ['desconectado', 'desativado', 'inativo', 'erro'].includes(dados.status),
      `Expected non-connecting status under --no-tunnel, got ${JSON.stringify(dados.status)}`
    );
    assert.ok(
      typeof dados.url_local === 'string' && dados.url_local.includes(`:${srv.port}/`),
      `Expected url_local to include bound ephemeral port :${srv.port}/, got ${dados.url_local}`
    );
  });

  it('T1-INF-02: GET /qrcode renders offline self-contained SVG QR and local fallback without api.qrserver.com', async () => {
    const client = srv.createClient();
    const res = await client.get('/qrcode');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/i);

    const html = res.rawText;
    assert.match(html, /<meta\s+name="viewport"/i);
    assert.ok(!html.includes('api.qrserver.com'), 'QR page must NOT depend on external api.qrserver.com');
    assert.ok(
      html.includes('<svg') || html.includes('createElementNS') || html.includes('/api/qrcode.svg'),
      'QR page must contain self-contained SVG QR generation or local SVG endpoint'
    );
    assert.ok(
      html.includes('fallbackLocalUrl') &&
      (html.includes('desconectado') || html.includes('desativado') || html.includes('!json.dados.ativo')),
      'QR page script must fall back to local URL when tunnel is disconnected/inactive'
    );
  });

  it('T1-INF-03: static file security gate blocks sensitive files and encoded traversal/backslash bypasses', async () => {
    const blockedPaths = [
      '/database/especialidades.sqlite',
      '/database/especialidades.sqlite-wal',
      '/database/especialidades.sqlite-shm',
      '/servidor.js',
      '/INICIAR_SISTEMA.bat',
      '/bin/cloudflared.exe',
      '/..%2fservidor.js',
      '/%5Cdatabase%5Cespecialidades.sqlite'
    ];

    for (const p of blockedPaths) {
      const res = await rawHttpGet(srv.port, p);
      assert.equal(res.status, 403, `Expected 403 for ${p}, got ${res.status}`);
    }
  });

  it('T1-INF-04: INICIAR_SISTEMA.bat structure, Node >= 22 check, v3.0 banner, and no blind double-launch', () => {
    const batPath = path.join(ROOT_DIR, 'INICIAR_SISTEMA.bat');
    assert.ok(fs.existsSync(batPath), 'INICIAR_SISTEMA.bat must exist');
    const content = fs.readFileSync(batPath, 'utf8');

    assert.match(content, /@echo off/i);
    assert.match(content, /cd\s+\/d\s+"%~dp0"/i);
    assert.match(content, /servidor\.js\s+--open/i);
    assert.match(content, /3\.0/, 'Expected v3.0.0 banner in INICIAR_SISTEMA.bat');
    assert.ok(
      /(22|NODE_MAJOR|vers[aã]o.*22|>=?\s*22)/i.test(content),
      'INICIAR_SISTEMA.bat must enforce Node >= 22 check'
    );
    // Must not blindly fall back to ProgramFiles node.exe after PATH node already ran and failed
    assert.ok(
      !(/node\s+servidor\.js\s+--open[\s\S]*if\s+%ERRORLEVEL%\s+NEQ\s+0[\s\S]*%ProgramFiles%\\nodejs\\node\.exe"?\s+servidor\.js\s+--open/i.test(content)),
      'INICIAR_SISTEMA.bat still has blind double-launch fallback on non-zero server exit'
    );
  });

  it('T1-INF-05: INICIAR_NO_CELULAR.bat structure, Node >= 22 check, and no blind double-launch', () => {
    const batPath = path.join(ROOT_DIR, 'INICIAR_NO_CELULAR.bat');
    assert.ok(fs.existsSync(batPath), 'INICIAR_NO_CELULAR.bat must exist');
    const content = fs.readFileSync(batPath, 'utf8');

    assert.match(content, /@echo off/i);
    assert.match(content, /cd\s+\/d\s+"%~dp0"/i);
    assert.match(content, /servidor\.js\s+--open-qr/i);
    assert.ok(
      /(22|NODE_MAJOR|vers[aã]o.*22|>=?\s*22)/i.test(content),
      'INICIAR_NO_CELULAR.bat must enforce Node >= 22 check'
    );
    assert.ok(
      !(/node\s+servidor\.js\s+--open-qr[\s\S]*if\s+%ERRORLEVEL%\s+NEQ\s+0[\s\S]*%ProgramFiles%\\nodejs\\node\.exe"?\s+servidor\.js\s+--open-qr/i.test(content)),
      'INICIAR_NO_CELULAR.bat still has blind double-launch fallback on non-zero server exit'
    );
  });

  it('T1-INF-06: crash resistance (malformed Cookie & non-object JSON) and port 8080 non-interference', async () => {
    // 1. Port 8080 non-interference check FIRST (M1 invariant must run independently of M2 parseCookies crash probe)
    let dummyServer = null;
    let boundDummy = false;
    let initialPids = [];

    await new Promise((resolve) => {
      const testBind = net.createServer((sock) => sock.end('OK'));
      testBind.once('error', () => {
        initialPids = getPort8080ListenersWin();
        resolve();
      });
      testBind.listen(8080, '127.0.0.1', () => {
        dummyServer = testBind;
        boundDummy = true;
        resolve();
      });
    });

    let secondarySrv = null;
    try {
      secondarySrv = await startTestServer();
      assert.ok(secondarySrv.port > 0 && secondarySrv.port !== 8080);

      if (boundDummy) {
        assert.equal(dummyServer.listening, true, 'Dummy server on port 8080 must remain listening');
        const probeResult = await new Promise((resolve, reject) => {
          const sock = net.connect(8080, '127.0.0.1');
          let out = '';
          sock.on('data', d => { out += d.toString(); });
          sock.on('end', () => resolve(out));
          sock.on('error', reject);
        });
        assert.equal(probeResult, 'OK');
      } else {
        const afterPids = getPort8080ListenersWin();
        assert.deepEqual(afterPids, initialPids, 'Existing port 8080 listener PIDs must not be killed');
      }
    } finally {
      if (secondarySrv) await secondarySrv.cleanup();
      if (dummyServer) {
        await new Promise(resolve => dummyServer.close(resolve));
      }
    }

    // 2. Crash resistance checks on dedicated server instance (never kills shared srv)
    const crashSrv = await startTestServer();
    try {
      const sessRes = await rawHttpGet(crashSrv.port, '/api/auth/sessao', {
        Cookie: 'dvb_session=%E0%A4%A'
      });
      assert.equal(sessRes.status, 200);
      const sessJson = JSON.parse(sessRes.body);
      assert.equal(sessJson.autenticado, false);

      const statsRes = await rawHttpGet(crashSrv.port, '/api/estatisticas', {
        Cookie: 'dvb_session=%E0%A4%A'
      });
      assert.equal(statsRes.status, 401);

      const client = crashSrv.createClient();
      for (const badBody of ['[]', '"string"', '123']) {
        const res = await client.request('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: badBody
        });
        assert.equal(res.status, 400, `Expected 400 for non-object body ${badBody}`);
        assert.equal(res.json.sucesso, false);
      }

      const healthy = await client.get('/api/tunel');
      assert.equal(healthy.status, 200);
    } finally {
      await crashSrv.cleanup();
    }
  });
});
