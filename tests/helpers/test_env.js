'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const LIVE_DB_FILES = [
  path.join(ROOT_DIR, 'database', 'especialidades.sqlite'),
  path.join(ROOT_DIR, 'database', 'especialidades.sqlite-wal'),
  path.join(ROOT_DIR, 'database', 'especialidades.sqlite-shm')
];

function assertIsolationSupported() {
  const dbSourcePath = path.join(ROOT_DIR, 'database', 'database.js');
  const serverSourcePath = path.join(ROOT_DIR, 'servidor.js');

  const dbSource = fs.readFileSync(dbSourcePath, 'utf8');
  const serverSource = fs.readFileSync(serverSourcePath, 'utf8');

  const hasDbPathHook = dbSource.includes('process.env.DB_PATH');
  const hasPortHook = serverSource.includes('process.env.PORT');
  const hasDisablePortKillHook = serverSource.includes('process.env.DISABLE_PORT_KILL');
  const hasNoTunnelFlag = serverSource.includes('--no-tunnel');

  if (!hasDbPathHook || !hasPortHook || !hasDisablePortKillHook || !hasNoTunnelFlag) {
    throw new Error(
      'ERR_M1_ISOLATION_CONTRACT_MISSING: servidor.js/database.js lack DB_PATH, PORT, DISABLE_PORT_KILL, or --no-tunnel hooks. Refusing to spawn to protect live database and port 8080.'
    );
  }
}

function fileHash(filePath) {
  if (!fs.existsSync(filePath)) {
    return { exists: false, size: 0, sha256: null };
  }
  const buf = fs.readFileSync(filePath);
  return {
    exists: true,
    size: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex')
  };
}

function snapshotLiveDb() {
  const snapshot = {};
  for (const filePath of LIVE_DB_FILES) {
    snapshot[filePath] = fileHash(filePath);
  }
  return snapshot;
}

function assertLiveDbUnchanged(snapshot) {
  if (!snapshot) {
    throw new Error('assertLiveDbUnchanged requires a snapshot from snapshotLiveDb().');
  }
  for (const filePath of LIVE_DB_FILES) {
    const before = snapshot[filePath];
    const after = fileHash(filePath);
    if (
      before.exists !== after.exists ||
      before.size !== after.size ||
      before.sha256 !== after.sha256
    ) {
      throw new Error(
        `LIVE_DB_MUTATION_DETECTED: ${path.basename(filePath)} changed during test run! ` +
        `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`
      );
    }
  }
}

function createCookieClient(baseUrl, defaultOpts = {}) {
  const jar = new Map();
  let lastSetCookies = [];

  function buildCookieHeader() {
    const parts = [];
    for (const [name, entry] of jar.entries()) {
      parts.push(`${name}=${entry.value}`);
    }
    return parts.join('; ');
  }

  function ingestSetCookies(setCookies) {
    for (const raw of setCookies) {
      const segments = raw.split(';').map(s => s.trim()).filter(Boolean);
      if (segments.length === 0) continue;
      const first = segments[0];
      const eqIdx = first.indexOf('=');
      if (eqIdx === -1) continue;
      const name = first.slice(0, eqIdx).trim();
      const value = first.slice(eqIdx + 1).trim();
      const attributes = {};
      for (let i = 1; i < segments.length; i++) {
        const seg = segments[i];
        const attrEq = seg.indexOf('=');
        if (attrEq === -1) {
          attributes[seg.toLowerCase()] = true;
        } else {
          attributes[seg.slice(0, attrEq).trim().toLowerCase()] = seg.slice(attrEq + 1).trim();
        }
      }
      if (attributes['max-age'] === '0' || value === '') {
        jar.delete(name);
      } else {
        jar.set(name, { value, attributes });
      }
    }
  }

  async function request(reqPath, opts = {}) {
    const targetUrl = /^https?:\/\//i.test(reqPath)
      ? reqPath
      : `${baseUrl}${reqPath.startsWith('/') ? reqPath : `/${reqPath}`}`;

    const mergedHeaders = new Headers(defaultOpts.headers || {});
    if (opts.headers) {
      for (const [k, v] of Object.entries(opts.headers)) {
        mergedHeaders.set(k, v);
      }
    }

    if (!opts.noCookies && !mergedHeaders.has('cookie') && jar.size > 0) {
      mergedHeaders.set('cookie', buildCookieHeader());
    }

    let bodyToSend = opts.body;
    const isPlainObj =
      bodyToSend !== undefined &&
      bodyToSend !== null &&
      typeof bodyToSend === 'object' &&
      !Buffer.isBuffer(bodyToSend) &&
      !(bodyToSend instanceof Uint8Array);

    if (isPlainObj) {
      bodyToSend = JSON.stringify(bodyToSend);
      if (!mergedHeaders.has('content-type')) {
        mergedHeaders.set('content-type', 'application/json');
      }
    }

    const res = await fetch(targetUrl, {
      method: opts.method || 'GET',
      headers: mergedHeaders,
      body: bodyToSend,
      redirect: opts.redirect || 'manual'
    });

    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [];
    lastSetCookies = setCookies;
    if (!opts.noCookies) {
      ingestSetCookies(setCookies);
    }

    const rawBuffer = Buffer.from(await res.arrayBuffer());
    const rawText = rawBuffer.toString('utf8');
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    let json = null;
    if (contentType.includes('application/json')) {
      try {
        json = JSON.parse(rawText);
      } catch {
        json = null;
      }
    }

    return {
      status: res.status,
      ok: res.ok,
      headers: res.headers,
      setCookies,
      rawText,
      json
    };
  }

  return {
    request,
    get: (p, opts = {}) => request(p, { ...opts, method: 'GET' }),
    post: (p, body, opts = {}) => request(p, { ...opts, method: 'POST', body }),
    put: (p, body, opts = {}) => request(p, { ...opts, method: 'PUT', body }),
    delete: (p, opts = {}) => request(p, { ...opts, method: 'DELETE' }),
    getCookie: (name) => {
      const entry = jar.get(name);
      return entry ? entry.value : undefined;
    },
    getLastSetCookies: () => [...lastSetCookies],
    clearCookies: () => {
      jar.clear();
      lastSetCookies = [];
    }
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForPortFromChild(child, getLogs, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  const primaryRe = /Servidor ativo na porta\s+([1-9]\d*)/i;
  const fallbackRe = /http:\/\/(?:localhost|127\.0\.0\.1):([1-9]\d*)\//i;

  while (Date.now() < deadline) {
    const { stdout, stderr } = getLogs();
    const m1 = stdout.match(primaryRe);
    if (m1) return Number(m1[1]);
    const m2 = stdout.match(fallbackRe);
    if (m2) return Number(m2[1]);

    if (child.exitCode !== null) {
      throw new Error(
        `Test server exited prematurely (code=${child.exitCode}).\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
      );
    }
    await sleep(30);
  }

  const { stdout, stderr } = getLogs();
  throw new Error(
    `Timed out waiting for ephemeral port from servidor.js.\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
  );
}

async function pollServerReady(baseUrl, child, getLogs, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      const { stdout, stderr } = getLogs();
      throw new Error(
        `Test server exited before becoming ready (code=${child.exitCode}).\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
      );
    }
    try {
      const res = await fetch(`${baseUrl}/api/tunel`);
      if (res.status === 200) {
        return;
      }
      lastErr = new Error(`Unexpected /api/tunel status: ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    await sleep(50);
  }
  const { stdout, stderr } = getLogs();
  throw new Error(
    `Server failed readiness poll at ${baseUrl}/api/tunel: ${lastErr ? lastErr.message : 'timeout'}\nSTDOUT:\n${stdout}\nSTDERR:\n${stderr}`
  );
}

async function stopChildProcess(child) {
  if (!child || child.exitCode !== null) {
    return;
  }

  const waitExit = (ms) => new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve(true);
      return;
    }
    const timer = setTimeout(() => {
      child.removeListener('exit', onExit);
      resolve(false);
    }, ms);
    function onExit() {
      clearTimeout(timer);
      resolve(true);
    }
    child.once('exit', onExit);
  });

  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore kill errors if already exited
  }

  const exitedGracefully = await waitExit(3000);
  if (!exitedGracefully && child.exitCode === null) {
    if (process.platform === 'win32') {
      try {
        execSync(`taskkill /F /PID ${child.pid} /T`, { stdio: 'ignore' });
      } catch {
        try { child.kill('SIGKILL'); } catch {}
      }
    } else {
      try { child.kill('SIGKILL'); } catch {}
    }
    await waitExit(1500);
  }
}

async function startTestServer(options = {}) {
  assertIsolationSupported();

  const ownedTempDir = options._ownedTempDir !== undefined ? options._ownedTempDir : !options.tempDir;
  const tempDir = options.tempDir || fs.mkdtempSync(path.join(os.tmpdir(), 'desbravadores-e2e-'));
  const dbPath = options.dbPath || path.join(tempDir, 'test.sqlite');

  const child = spawn(
    process.execPath,
    [path.join(ROOT_DIR, 'servidor.js'), '--no-tunnel', ...(options.args || [])],
    {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: '0',
        DB_PATH: dbPath,
        DISABLE_PORT_KILL: '1',
        ...(options.env || {})
      },
      stdio: ['ignore', 'pipe', 'pipe']
    }
  );

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const getLogs = () => ({ stdout, stderr });

  let port;
  let baseUrl;
  try {
    port = await waitForPortFromChild(child, getLogs, 10000);
    baseUrl = `http://127.0.0.1:${port}`;
    await pollServerReady(baseUrl, child, getLogs, 5000);

    if (!fs.existsSync(dbPath) || fs.statSync(dbPath).size === 0) {
      throw new Error(`Expected isolated SQLite database at ${dbPath} to exist and be non-empty.`);
    }
  } catch (err) {
    await stopChildProcess(child);
    if (ownedTempDir && fs.existsSync(tempDir)) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {}
    }
    throw err;
  }

  const stop = async () => {
    await stopChildProcess(child);
  };

  const cleanup = async () => {
    await stop();
    if (ownedTempDir && tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };

  const restart = async () => {
    await stop();
    return startTestServer({
      ...options,
      dbPath,
      tempDir,
      _ownedTempDir: ownedTempDir
    });
  };

  return {
    port,
    baseUrl,
    dbPath,
    tempDir,
    process: child,
    getLogs,
    createClient: (opts = {}) => createCookieClient(baseUrl, opts),
    stop,
    cleanup,
    restart
  };
}

module.exports = {
  ROOT_DIR,
  assertIsolationSupported,
  snapshotLiveDb,
  assertLiveDbUnchanged,
  startTestServer,
  createCookieClient
};
