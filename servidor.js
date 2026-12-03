// servidor.js
// Servidor Backend Full Stack Multi-usuário do Clube de Desbravadores
// Node.js REST API + Autenticação Criptografada + SQLite Nativo (node:sqlite)

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { URL } = require('url');
const { exec, execSync, spawn } = require('child_process');
const db = require('./database/database');

const DEFAULT_PORT = 8080;
const TUNNEL_TIMEOUT_MS_DEFAULT = 15000;
const BASE_DIR = __dirname;

const runtimeState = {
  server: null,
  port: null,
  noTunnel: false,
  tunnelTimeoutMs: TUNNEL_TIMEOUT_MS_DEFAULT,
  exitListener: null
};

function resolvePort(explicitPort) {
  if (explicitPort !== undefined && explicitPort !== null && explicitPort !== '') {
    const n = Number(explicitPort);
    if (Number.isInteger(n) && n >= 0 && n <= 65535) return n;
    throw new Error(`Porta invalida: ${explicitPort}`);
  }
  if (process.env.PORT !== undefined && process.env.PORT !== '') {
    const n = Number(process.env.PORT);
    if (Number.isInteger(n) && n >= 0 && n <= 65535) return n;
    throw new Error(`process.env.PORT invalida: ${process.env.PORT}`);
  }
  return DEFAULT_PORT;
}

function resolveTunnelTimeoutMs(explicitMs) {
  const raw = explicitMs !== undefined ? explicitMs : process.env.TUNNEL_TIMEOUT_MS;
  if (raw !== undefined && raw !== null && raw !== '') {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return TUNNEL_TIMEOUT_MS_DEFAULT;
}

function getActivePort(fallbackPort = DEFAULT_PORT, req = null) {
  if (runtimeState.port !== null && runtimeState.port !== undefined) return runtimeState.port;
  if (req && req.socket && typeof req.socket.localPort === 'number') return req.socket.localPort;
  return fallbackPort;
}

// Estado do Túnel HTTPS Público (acesso de qualquer internet / 4G / 5G)
const tunnelState = {
  ativo: false,
  status: 'desconectado',
  url: null,
  provedor: null,
  erro: null,
  processo: null,
  timer: null,
  generation: 0
};

function clearTunnelTimer() {
  if (tunnelState.timer) {
    clearTimeout(tunnelState.timer);
    tunnelState.timer = null;
  }
}

function killTunnelProcess(proc) {
  if (!proc) return;
  if (tunnelState.processo === proc) {
    tunnelState.processo = null;
  }
  try {
    proc.kill();
  } catch (e) {}
  if (process.platform === 'win32' && proc.pid && proc.exitCode === null) {
    try {
      execSync(`taskkill /T /F /PID ${proc.pid}`, { stdio: 'ignore', timeout: 2000 });
    } catch (e) {}
  }
}

function encerrarTunelPublico(nextStatus = 'desconectado', errorMsg = null) {
  tunnelState.generation += 1;
  clearTunnelTimer();
  if (tunnelState.processo) {
    const proc = tunnelState.processo;
    tunnelState.processo = null;
    try {
      proc.kill();
    } catch (e) {}
    if (process.platform === 'win32' && proc.pid && proc.exitCode === null) {
      try {
        execSync(`taskkill /T /F /PID ${proc.pid}`, { stdio: 'ignore', timeout: 2000 });
      } catch (e) {}
    }
  }
  tunnelState.ativo = false;
  tunnelState.url = null;
  tunnelState.status = nextStatus;
  tunnelState.erro = errorMsg;
  if (nextStatus === 'desconectado') {
    tunnelState.provedor = null;
  }
}

function iniciarTunelSSHFallback(port, gen) {
  if (tunnelState.generation !== gen) return;

  clearTunnelTimer();
  tunnelState.status = 'conectando';
  tunnelState.provedor = 'SSH Tunnel (localhost.run)';
  tunnelState.erro = null;

  let settled = false;
  let wonUrl = false;
  let localTimer = null;
  const clearLocalTimer = () => {
    if (localTimer) {
      clearTimeout(localTimer);
      if (tunnelState.timer === localTimer) tunnelState.timer = null;
      localTimer = null;
    }
  };

  const proc = spawn('ssh', [
    '-o', 'BatchMode=yes',
    '-o', 'ConnectTimeout=10',
    '-o', 'StrictHostKeyChecking=no',
    '-o', 'ServerAliveInterval=30',
    '-o', 'ExitOnForwardFailure=yes',
    '-R', `80:localhost:${port}`,
    'nokey@localhost.run'
  ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

  tunnelState.processo = proc;

  localTimer = setTimeout(() => {
    if (tunnelState.generation !== gen || settled || tunnelState.url) return;
    settled = true;
    clearLocalTimer();
    killTunnelProcess(proc);
    tunnelState.ativo = false;
    tunnelState.url = null;
    tunnelState.status = 'erro';
    tunnelState.erro = 'Tempo esgotado ao conectar túnel público. Verifique sua internet ou use o link Wi-Fi local.';
  }, runtimeState.tunnelTimeoutMs);
  tunnelState.timer = localTimer;
  if (typeof localTimer.unref === 'function') localTimer.unref();

  const parseOutput = (chunk) => {
    if (tunnelState.generation !== gen) return;
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-z0-9.-]+\.lhr\.life/i);
    if (match && !tunnelState.url) {
      settled = true;
      wonUrl = true;
      clearLocalTimer();
      tunnelState.ativo = true;
      tunnelState.status = 'ativo';
      tunnelState.url = match[0];
      tunnelState.erro = null;
      console.log('========================================================================');
      console.log(' LINK PUBLICO DA INTERNET ATIVO (QUALQUER WI-FI, 4G OU 5G):');
      console.log(` ${tunnelState.url}`);
      console.log('========================================================================\n');
    }
  };

  proc.stdout.on('data', parseOutput);
  proc.stderr.on('data', parseOutput);
  proc.on('error', (err) => {
    if (tunnelState.generation !== gen) return;
    clearLocalTimer();
    if (tunnelState.processo === proc) tunnelState.processo = null;
    if (settled && tunnelState.status === 'erro') return;
    settled = true;
    tunnelState.ativo = false;
    tunnelState.url = null;
    tunnelState.status = 'erro';
    tunnelState.erro = 'Falha ao iniciar túnel público: ' + err.message;
  });
  proc.on('exit', () => {
    if (tunnelState.generation !== gen) return;
    clearLocalTimer();
    if (tunnelState.processo === proc) tunnelState.processo = null;
    tunnelState.ativo = false;
    if (wonUrl) {
      tunnelState.url = null;
      tunnelState.status = 'desconectado';
      tunnelState.erro = 'O túnel público SSH foi desconectado.';
    } else if (!settled && tunnelState.status !== 'erro') {
      settled = true;
      tunnelState.status = 'erro';
      tunnelState.erro = 'Não foi possível estabelecer o túnel público SSH.';
    }
  });
}

function iniciarTunelPublico(port = getActivePort()) {
  if (runtimeState.noTunnel) {
    encerrarTunelPublico('desconectado', 'Túnel público desativado (--no-tunnel).');
    return;
  }

  encerrarTunelPublico('conectando', null);
  const gen = tunnelState.generation;

  const localBin = path.join(BASE_DIR, 'bin', 'cloudflared.exe');
  const hasLocalBin = fs.existsSync(localBin);

  if (!hasLocalBin) {
    iniciarTunelSSHFallback(port, gen);
    return;
  }

  let settled = false;
  let wonUrl = false;
  let localTimer = null;
  const clearLocalTimer = () => {
    if (localTimer) {
      clearTimeout(localTimer);
      if (tunnelState.timer === localTimer) tunnelState.timer = null;
      localTimer = null;
    }
  };

  tunnelState.provedor = 'Cloudflare Tunnel (HTTPS)';
  const proc = spawn(localBin, ['tunnel', '--url', `http://localhost:${port}`, '--no-autoupdate'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });

  tunnelState.processo = proc;

  localTimer = setTimeout(() => {
    if (tunnelState.generation !== gen || settled || tunnelState.url) return;
    settled = true;
    clearLocalTimer();
    killTunnelProcess(proc);
    iniciarTunelSSHFallback(port, gen);
  }, runtimeState.tunnelTimeoutMs);
  tunnelState.timer = localTimer;
  if (typeof localTimer.unref === 'function') localTimer.unref();

  const parseCloudflare = (chunk) => {
    if (tunnelState.generation !== gen) return;
    const text = chunk.toString();
    const matches = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi) || [];
    const validUrl = matches.find(u => !u.toLowerCase().startsWith('https://api.trycloudflare.com'));
    if (validUrl && !tunnelState.url) {
      settled = true;
      wonUrl = true;
      clearLocalTimer();
      tunnelState.ativo = true;
      tunnelState.status = 'ativo';
      tunnelState.url = validUrl;
      tunnelState.erro = null;
      console.log('========================================================================');
      console.log(' LINK PUBLICO DA INTERNET ATIVO (QUALQUER WI-FI, 4G OU 5G):');
      console.log(` ${tunnelState.url}`);
      console.log('========================================================================\n');
    }
  };

  proc.stdout.on('data', parseCloudflare);
  proc.stderr.on('data', parseCloudflare);

  proc.on('error', () => {
    if (tunnelState.generation !== gen) return;
    if (!settled && !tunnelState.url) {
      settled = true;
      clearLocalTimer();
      if (tunnelState.processo === proc) tunnelState.processo = null;
      iniciarTunelSSHFallback(port, gen);
    }
  });

  proc.on('exit', () => {
    if (tunnelState.generation !== gen) return;
    clearLocalTimer();
    if (tunnelState.processo === proc) tunnelState.processo = null;

    if (wonUrl) {
      tunnelState.ativo = false;
      tunnelState.url = null;
      tunnelState.status = 'desconectado';
      tunnelState.erro = 'O túnel Cloudflare foi encerrado.';
      return;
    }
    if (settled) return;
    settled = true;
    tunnelState.ativo = false;
    iniciarTunelSSHFallback(port, gen);
  });
}

// Detectar IP local para acesso mobile na mesma rede Wi-Fi
function getLocalIPs() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push({ name, address: iface.address });
      }
    }
  }
  return ips;
}

function getPrimaryIP() {
  const localIPs = getLocalIPs();
  return localIPs.find(i => i.name.toLowerCase().includes('wi-fi') || i.name.toLowerCase().includes('wireless'))?.address
    || localIPs.find(i => i.address.startsWith('192.168.'))?.address
    || (localIPs[0] ? localIPs[0].address : 'localhost');
}

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin'
};

const HTML_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.expose = true;
  }
}

const MAX_BODY_BYTES = 2e6;
const MAX_DRAIN_BYTES = 16 * 1024 * 1024;
const DRAIN_TIMEOUT_MS = 2000;

function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let finished = false;
    let tooLarge = false;
    let drainTimer = null;

    function cleanupTimer() {
      if (drainTimer) {
        clearTimeout(drainTimer);
        drainTimer = null;
      }
    }

    function rejectTooLarge() {
      if (finished) return;
      finished = true;
      cleanupTimer();
      reject(new HttpError(413, 'Corpo da requisição excede o limite permitido.'));
    }

    req.on('data', chunk => {
      if (finished) return;
      totalBytes += chunk.length;
      if (!tooLarge && totalBytes > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        drainTimer = setTimeout(() => {
          if (finished) return;
          req.pause();
          rejectTooLarge();
        }, DRAIN_TIMEOUT_MS);
        if (typeof drainTimer.unref === 'function') drainTimer.unref();
        req.resume();
      }
      if (tooLarge) {
        if (totalBytes > MAX_DRAIN_BYTES) {
          req.pause();
          rejectTooLarge();
        }
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (finished) return;
      cleanupTimer();
      if (tooLarge) {
        rejectTooLarge();
        return;
      }
      finished = true;
      const body = Buffer.concat(chunks).toString('utf8');
      if (!body) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(body);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new HttpError(400, 'O corpo da requisição deve ser um objeto JSON válido.'));
          return;
        }
        resolve(parsed);
      } catch (err) {
        reject(new HttpError(400, 'Formato JSON inválido.'));
      }
    });
    req.on('error', (err) => {
      if (finished) return;
      finished = true;
      cleanupTimer();
      reject(err);
    });
    req.on('close', () => {
      if (finished) return;
      cleanupTimer();
      if (tooLarge) {
        rejectTooLarge();
      }
    });
  });
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const cookies = {};
  if (!header || typeof header !== 'string') return cookies;
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      if (!k) return;
      try {
        const v = decodeURIComponent(part.slice(idx + 1).trim());
        cookies[k] = v;
      } catch (e) {
        // Ignorar cookie com percent-encoding inválido sem interromper a requisição
      }
    }
  });
  return cookies;
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req);
  if (cookies.dvb_session) {
    return cookies.dvb_session;
  }
  return null;
}

function isLoopbackSocket(req) {
  const remote = String((req && req.socket && req.socket.remoteAddress) || '');
  return remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
}

function isDirectLocalhost(req) {
  if (!isLoopbackSocket(req)) return false;
  const h = (req && req.headers) || {};
  if (
    h['cf-connecting-ip'] ||
    h['cf-ray'] ||
    h['x-forwarded-for'] ||
    h['x-forwarded-host'] ||
    h['x-forwarded-proto']
  ) {
    return false;
  }
  return true;
}

function isLocalNetworkRequest(req) {
  const h = (req && req.headers) || {};
  if (
    h['cf-connecting-ip'] ||
    h['cf-ray'] ||
    h['x-forwarded-for'] ||
    h['x-forwarded-host'] ||
    h['x-forwarded-proto']
  ) {
    return false;
  }
  const hostHeader = String(h.host || '').trim().toLowerCase();
  if (hostHeader.includes('trycloudflare.com') || hostHeader.includes('.loca.lt')) {
    return false;
  }
  if (isLoopbackSocket(req)) return true;
  const raw = String((req && req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, '');
  if (
    /^10\./.test(raw) ||
    /^192\.168\./.test(raw) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(raw) ||
    /^f[cd][0-9a-f]{2}:/i.test(raw) ||
    /^fe80:/i.test(raw)
  ) {
    return true;
  }
  return false;
}

function isAllowedMutationOrigin(req) {
  const origin = req && req.headers && req.headers.origin;
  if (!origin) return true;
  if (typeof origin !== 'string') return false;
  const host = req.headers.host;
  if (!host || typeof host !== 'string') return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === host.toLowerCase();
  } catch (e) {
    return false;
  }
}

function isHttpsRequest(req) {
  if (req && req.socket && req.socket.encrypted) return true;
  if (!isLoopbackSocket(req)) return false;
  const forwardedProto = String((req.headers && req.headers['x-forwarded-proto']) || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

function buildSessionCookie(req, token, maxAgeSeconds = 604800) {
  const secureAttr = isHttpsRequest(req) ? '; Secure' : '';
  return `dvb_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureAttr}`;
}

function csvCell(value) {
  let str = value === undefined || value === null ? '' : String(value);
  str = str.replace(/\r\n|\r|\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...BASE_SECURITY_HEADERS,
    ...extraHeaders
  });
  res.end(JSON.stringify(data, null, 2));
}

function isInternalError(err) {
  if (!err) return true;
  if (
    err instanceof TypeError ||
    err instanceof ReferenceError ||
    err instanceof RangeError ||
    err instanceof SyntaxError ||
    err instanceof URIError
  ) {
    return true;
  }
  const code = String(err.code || '');
  const msg = String(err.message || '');
  if (code.startsWith('SQLITE_')) return true;
  if (/SQLITE_|constraint|TypeError|Cannot read|Cannot set|at\s+\S+\s+\(/i.test(msg)) return true;
  return false;
}

function sendApiError(res, err, req = null) {
  if (!isInternalError(err) && err.expose === true && Number.isInteger(err.statusCode)) {
    if (err.statusCode === 413) {
      const payload = JSON.stringify({ sucesso: false, erro: err.message }, null, 2);
      const headers = {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
        'Cache-Control': 'no-store',
        ...BASE_SECURITY_HEADERS
      };
      if (!req || !req.complete) {
        headers.Connection = 'close';
      }
      res.writeHead(413, headers);
      res.end(payload);
      return;
    }
    sendJson(res, err.statusCode, { sucesso: false, erro: err.message });
    return;
  }
  console.error('[API ERROR]', err);
  sendJson(res, 500, { sucesso: false, erro: 'Erro interno do servidor.' });
}

function requireAuth(req, res) {
  const token = extractToken(req);
  const usuario = db.obterUsuarioPorToken(token);
  if (!usuario) {
    sendJson(res, 401, {
      sucesso: false,
      nao_autenticado: true,
      erro: 'Acesso restrito. Faça login com seu usuário e senha para acessar seu perfil.'
    });
    return null;
  }
  return { usuario, token };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createQrSvg(text, quietZone = 4) {
  const bytes = new TextEncoder().encode(String(text));
  // ISO/IEC 18004 ECC Level M: [version, totalDataCw, ecPerBlock, g1Count, g1Data, g2Count, g2Data, alignCoords]
  const VERSIONS_M = [
    null,
    [1,  16, 10, 1, 16, 0,  0, []],
    [2,  28, 16, 1, 28, 0,  0, [6, 18]],
    [3,  44, 26, 1, 44, 0,  0, [6, 22]],
    [4,  64, 18, 2, 32, 0,  0, [6, 26]],
    [5,  86, 24, 2, 43, 0,  0, [6, 30]],
    [6, 108, 16, 4, 27, 0,  0, [6, 34]],
    [7, 124, 18, 4, 31, 0,  0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [10,216, 26, 4, 43, 1, 44, [6, 28, 50]],
    [11,254, 30, 1, 50, 4, 51, [6, 30, 54]],
    [12,290, 22, 6, 36, 2, 37, [6, 32, 58]]
  ];

  let spec = null;
  for (let v = 1; v < VERSIONS_M.length; v++) {
    const s = VERSIONS_M[v];
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= s[1] * 8) {
      spec = s;
      break;
    }
  }
  if (!spec) {
    throw new Error('Conteudo excede a capacidade maxima do QR Code (287 bytes).');
  }

  const [version, totalDataCw, ecPerBlock, g1Count, g1Data, g2Count, g2Data, alignCoords] = spec;
  const countBits = version <= 9 ? 8 : 16;

  // 1. Byte mode (0100) bit stream + terminator + byte alignment + pad codewords (0xEC, 0x11)
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

  const maxDataBits = totalDataCw * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxDataBits) {
    pushBits(pads[padIdx & 1], 8);
    padIdx++;
  }

  const dataBytes = new Uint8Array(totalDataCw);
  for (let i = 0; i < totalDataCw; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    dataBytes[i] = b;
  }

  // 2. GF(256) with primitive polynomial 0x11D and Reed-Solomon EC computation
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  const rsGen = (ecLen) => {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  };
  const rsEc = (block, ecLen) => {
    const gen = rsGen(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < block.length; i++) {
      const factor = block[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
      rem[ecLen - 1] = gfMul(gen[ecLen], factor);
    }
    return rem;
  };

  // 3. Block splitting and interleaving
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1Count; i++) {
    const blk = dataBytes.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsEc(blk, ecPerBlock));
  }
  for (let i = 0; i < g2Count; i++) {
    const blk = dataBytes.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsEc(blk, ecPerBlock));
  }

  const finalCws = [];
  const maxBlockData = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxBlockData; i++) {
    for (let b = 0; b < dataBlocks.length; b++) {
      if (i < dataBlocks[b].length) finalCws.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < ecBlocks.length; b++) {
      finalCws.push(ecBlocks[b][i]);
    }
  }

  const remBitsCount = (version >= 2 && version <= 6) ? 7 : 0;
  const finalBits = [];
  for (let i = 0; i < finalCws.length; i++) {
    for (let b = 7; b >= 0; b--) finalBits.push((finalCws[i] >>> b) & 1);
  }
  for (let i = 0; i < remBitsCount; i++) finalBits.push(0);

  // 4. Function patterns: finders + separators, alignment, timing, dark module, format & version info
  const size = 17 + 4 * version;
  const base = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      base[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const d = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFunc(r0 + dr, c0 + dc, d === 3 || d <= 1 ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 0; i < alignCoords.length; i++) {
    for (let j = 0; j < alignCoords.length; j++) {
      const cr = alignCoords[i], cc = alignCoords[j];
      if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const d = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, d === 2 || d === 0 ? 1 : 0);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, (i & 1) === 0 ? 1 : 0);
    if (!isFunc[i][6]) setFunc(i, 6, (i & 1) === 0 ? 1 : 0);
  }

  setFunc(size - 8, 8, 1);

  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, 0);
      setFunc(i, 8, 0);
    }
  }
  for (let i = size - 8; i < size; i++) setFunc(8, i, 0);
  for (let i = size - 7; i < size; i++) setFunc(i, 8, 0);

  if (version >= 7) {
    let vrem = version << 12;
    for (let b = 17; b >= 12; b--) {
      if ((vrem >>> b) & 1) vrem ^= 0x1f25 << (b - 12);
    }
    const vbits = (version << 12) | vrem;
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // 5. Zig-zag data placement
  let bitIdx = 0;
  let dir = -1;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = dir === -1 ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!isFunc[row][c]) {
          base[row][c] = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
        }
      }
    }
    dir = -dir;
  }

  // 6. Evaluate all 8 masks with BCH(15,5) format info + penalty N1..N4
  const maskCond = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  const writeFormat = (mat, mask) => {
    const data = (0b00 << 3) | mask; // ECC M = 00
    let rem = data << 10;
    for (let b = 14; b >= 10; b--) {
      if ((rem >>> b) & 1) rem ^= 0x537 << (b - 10);
    }
    const fmt = ((data << 10) | rem) ^ 0x5412;
    const c1r = [8,8,8,8,8,8,8,8,7,5,4,3,2,1,0];
    const c1c = [0,1,2,3,4,5,7,8,8,8,8,8,8,8,8];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> (14 - i)) & 1;
      mat[c1r[i]][c1c[i]] = bit;
      if (i < 7) mat[size - 1 - i][8] = bit;
      else mat[8][size - 15 + i] = bit;
    }
  };

  const calcPenalty = (mat) => {
    let score = 0;
    for (let r = 0; r < size; r++) {
      let runR = 1, runC = 1;
      for (let c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) runR++;
        else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
        if (mat[c][r] === mat[c - 1][r]) runC++;
        else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
      }
      if (runR >= 5) score += 3 + (runR - 5);
      if (runC >= 5) score += 3 + (runC - 5);
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    const matchPat = (arr) => {
      let cnt = 0;
      for (let i = 0; i <= size - 11; i++) {
        const p1 = arr[i]===1 && arr[i+1]===0 && arr[i+2]===1 && arr[i+3]===1 && arr[i+4]===1 && arr[i+5]===0 && arr[i+6]===1 && arr[i+7]===0 && arr[i+8]===0 && arr[i+9]===0 && arr[i+10]===0;
        const p2 = arr[i]===0 && arr[i+1]===0 && arr[i+2]===0 && arr[i+3]===0 && arr[i+4]===1 && arr[i+5]===0 && arr[i+6]===1 && arr[i+7]===1 && arr[i+8]===1 && arr[i+9]===0 && arr[i+10]===1;
        if (p1 || p2) cnt++;
      }
      return cnt * 40;
    };
    const colArr = new Uint8Array(size);
    for (let r = 0; r < size; r++) {
      score += matchPat(mat[r]);
      for (let c = 0; c < size; c++) colArr[c] = mat[c][r];
      score += matchPat(colArr);
    }
    let dark = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += mat[r][c];
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  };

  let bestMat = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const cand = base.map((row, r) => {
      const nr = new Uint8Array(row);
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCond[m](r, c)) nr[c] ^= 1;
      }
      return nr;
    });
    writeFormat(cand, m);
    const sc = calcPenalty(cand);
    if (sc < bestScore) {
      bestScore = sc;
      bestMat = cand;
    }
  }

  // 7. Render crisp SVG with quiet zone >= 4 modules (merged horizontal runs)
  const qz = Math.max(4, quietZone | 0);
  const total = size + qz * 2;
  const parts = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (bestMat[r][c]) {
        const start = c;
        while (c < size && bestMat[r][c]) c++;
        parts.push(`M${start + qz} ${r + qz}h${c - start}v1h-${c - start}z`);
      } else {
        c++;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" aria-label="QR Code de acesso ao sistema" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${parts.join('')}" fill="#000000"/></svg>`;
}

function renderQrPage(localUrl, { showLocalAlt = true } = {}) {
  const effectiveLocalUrl = showLocalAlt && localUrl ? localUrl : '';
  const safeLocalHtml = escapeHtml(effectiveLocalUrl);
  const safeLocalJs = JSON.stringify(effectiveLocalUrl).replace(/</g, '\\u003c');
  const localAltSection = effectiveLocalUrl
    ? `\n    <div class="local-alt">\n      Link alternativo para rede Wi-Fi local: <code>${safeLocalHtml}</code>\n    </div>\n`
    : '';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Link Público e QR Code - Plataforma do Clube de Desbravadores</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      padding: 20px 12px; background: #0f172a; color: #f8fafc;
      display: flex; justify-content: center; align-items: center;
      min-height: 100vh; min-height: 100dvh;
    }
    .card {
      background: #1e293b; border: 1px solid #334155; padding: 28px 24px; border-radius: 12px;
      max-width: 520px; width: 100%; min-width: 0; text-align: center;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    }
    .badge {
      display: inline-block; padding: 5px 12px; border-radius: 4px; font-size: 0.75rem;
      line-height: 1.35; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
      margin-bottom: 14px; max-width: 100%; overflow-wrap: break-word;
    }
    .badge-ok { background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
    .badge-wait { background: rgba(245, 158, 11, 0.18); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); }
    h1 { font-size: 1.4rem; margin-bottom: 8px; color: #ffffff; font-weight: 700; }
    p.desc { color: #cbd5e1; font-size: 0.875rem; line-height: 1.5; margin-bottom: 20px; }
    .qr-container {
      background: #ffffff; padding: 14px; border-radius: 8px; display: inline-flex;
      align-items: center; justify-content: center; width: min(268px, 100%);
      min-width: 0; max-width: 100%; aspect-ratio: 1 / 1; margin-bottom: 18px;
      box-sizing: border-box;
    }
    .qr-container svg { display: block; width: 100%; max-width: 240px; height: auto; }
    .qr-loading { color: #334155; font-size: 0.875rem; font-weight: 600; padding: 16px; }
    .url-box {
      background: #0f172a; border: 1px solid #38bdf8; border-radius: 6px; padding: 12px;
      font-family: monospace; font-size: 0.875rem; line-height: 1.4; font-weight: 700;
      color: #38bdf8; overflow-wrap: anywhere; word-break: break-word;
      min-width: 0; max-width: 100%; margin-bottom: 12px; user-select: all;
    }
    .tunnel-notice {
      font-size: 0.8125rem; line-height: 1.4; color: #cbd5e1; margin-bottom: 12px;
      overflow-wrap: break-word; display: none;
    }
    .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      min-height: 44px; padding: 11px 16px; border-radius: 6px; font-weight: 700;
      font-size: 0.875rem; width: 100%; box-sizing: border-box;
      text-decoration: none; border: none; cursor: pointer; transition: background 0.15s;
    }
    .btn:disabled, .btn-disabled { opacity: 0.6; cursor: wait; }
    .btn-copy { background: #2563eb; color: #ffffff; }
    .btn-copy:hover { background: #1d4ed8; }
    .btn-wpp { background: #047857; color: #ffffff; }
    .btn-wpp:hover { background: #065f46; }
    .btn-retry { background: #0369a1; color: #ffffff; margin-bottom: 12px; display: none; }
    .btn-retry:hover { background: #075985; }
    .btn-back { width: 100%; background: #334155; color: #e2e8f0; margin-top: 6px; }
    .btn-back:hover { background: #475569; color: #ffffff; }
    .info-box {
      text-align: left; background: #0f172a; padding: 14px 16px; border-radius: 6px;
      font-size: 0.8125rem; color: #cbd5e1; margin-bottom: 16px; border: 1px solid #334155;
      line-height: 1.5; overflow-wrap: break-word;
    }
    .info-box ol { padding-left: 18px; margin-top: 6px; }
    .info-box li { margin-bottom: 5px; }
    .local-alt {
      font-size: 0.8125rem; color: #cbd5e1; border-top: 1px solid #334155;
      padding-top: 12px; margin-bottom: 12px; overflow-wrap: break-word;
    }
    .local-alt code {
      color: #e2e8f0; font-family: monospace;
      overflow-wrap: anywhere; word-break: break-word;
    }
    @media (max-width: 480px) {
      .card { padding: 20px 16px; }
      .btn-row { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div id="statusBadge" class="badge badge-wait">Conectando Túnel Público HTTPS...</div>
    <h1>Acesso de Qualquer Internet</h1>
    <p class="desc">Envie o link ou apresente o QR Code para os desbravadores acessarem pelo 4G, 5G ou qualquer Wi-Fi. Todas as alterações ficam salvas automaticamente no banco de dados deste computador.</p>

    <div class="qr-container" id="qrBox">
      <div class="qr-loading">Gerando QR Code e verificando link...</div>
    </div>

    <div class="url-box" id="urlBox">Aguardando endereço HTTPS público...</div>
    <div class="tunnel-notice" id="tunnelNotice"></div>
    <button type="button" class="btn btn-retry" id="btnRetry" onclick="reconectarTunel()">Reconectar Túnel</button>

    <div class="btn-row">
      <button type="button" class="btn btn-copy" id="btnCopy" onclick="copiarLink()" disabled>Aguardando link...</button>
      <a href="https://api.whatsapp.com/send" target="_blank" rel="noopener noreferrer" class="btn btn-wpp btn-disabled" id="btnWpp" aria-disabled="true" onclick="return abrirWhatsApp(event)">Aguardando link...</a>
    </div>

    <div class="info-box">
      <strong>Como funciona o acesso externo:</strong>
      <ol>
        <li>O desbravador <strong>não precisa</strong> estar no mesmo Wi-Fi — funciona em 4G, 5G ou outra rede.</li>
        <li>Cada pessoa cria sua conta ou faz login com usuário e senha próprios e gerencia suas especialidades e cartão virtual.</li>
        <li>Mantenha a janela do servidor aberta neste computador enquanto o clube estiver acessando o link.</li>
      </ol>
    </div>

${localAltSection}
    <a href="/" class="btn btn-back">Voltar ao Sistema</a>
  </div>

  <script>
    ${createQrSvg.toString()}

    let currentPublicUrl = '';
    const fallbackLocalUrl = ${safeLocalJs} || (window.location.origin + '/');
    const MAX_POLL_ATTEMPTS = 12;
    let pollAttempts = 0;
    let pollErrors = 0;
    let pollTimer = null;

    function normalizarUrlSistema(rawUrl) {
      if (!rawUrl) return '';
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        return parsed.origin + '/';
      } catch (e) {
        return String(rawUrl).trim();
      }
    }

    function montarUrlWhatsApp(urlSistema) {
      const msgWpp = 'Acesse a Plataforma do Clube de Desbravadores para cadastrar suas especialidades e preencher seu Cartão Virtual:\\n' + urlSistema;
      return 'https://api.whatsapp.com/send?text=' + encodeURIComponent(msgWpp);
    }

    function abrirWhatsApp(ev) {
      if (!currentPublicUrl) {
        if (ev) ev.preventDefault();
        const btnWpp = document.getElementById('btnWpp');
        if (btnWpp) {
          btnWpp.innerText = 'Aguarde gerar o link...';
          setTimeout(() => {
            if (!currentPublicUrl) btnWpp.innerText = 'Aguardando link...';
          }, 2000);
        }
        return false;
      }
      const btnWpp = document.getElementById('btnWpp');
      if (btnWpp) {
        btnWpp.href = montarUrlWhatsApp(currentPublicUrl);
      }
      return true;
    }

    function aplicarUrl(url, isPublic, provedor, erroMsg) {
      const targetUrl = normalizarUrlSistema(url);
      currentPublicUrl = targetUrl;
      const badge = document.getElementById('statusBadge');
      const notice = document.getElementById('tunnelNotice');
      const btnRetry = document.getElementById('btnRetry');

      if (isPublic) {
        badge.className = 'badge badge-ok';
        badge.innerText = 'Link Público Ativo (' + (provedor || 'HTTPS') + ')';
        notice.style.display = 'none';
        notice.innerText = '';
        btnRetry.style.display = 'none';
      } else {
        badge.className = 'badge badge-wait';
        badge.innerText = 'Modo Somente Wi-Fi Local (Sem Túnel Externo)';
        if (erroMsg) {
          notice.innerText = erroMsg;
          notice.style.display = 'block';
        } else {
          notice.style.display = 'none';
          notice.innerText = '';
        }
        btnRetry.style.display = 'inline-flex';
      }
      btnRetry.disabled = false;
      btnRetry.innerText = 'Reconectar Túnel';

      document.getElementById('urlBox').innerText = targetUrl;
      try {
        document.getElementById('qrBox').innerHTML = createQrSvg(targetUrl);
      } catch (err) {
        document.getElementById('qrBox').innerHTML = '<div class="qr-loading">Não foi possível gerar o QR Code para este endereço.</div>';
      }

      const btnCopy = document.getElementById('btnCopy');
      if (btnCopy) {
        btnCopy.disabled = false;
        btnCopy.innerText = 'Copiar Link';
      }
      const btnWpp = document.getElementById('btnWpp');
      if (btnWpp) {
        btnWpp.href = montarUrlWhatsApp(targetUrl);
        btnWpp.classList.remove('btn-disabled');
        btnWpp.setAttribute('aria-disabled', 'false');
        btnWpp.innerText = 'Enviar pelo WhatsApp';
      }
    }

    async function copiarLink() {
      if (!currentPublicUrl) return;
      try {
        await navigator.clipboard.writeText(currentPublicUrl);
        const btn = document.getElementById('btnCopy');
        btn.innerText = 'Link Copiado!';
        setTimeout(() => { btn.innerText = 'Copiar Link'; }, 2500);
      } catch (e) {
        prompt('Copie o link abaixo:', currentPublicUrl);
      }
    }

    async function verificarTunel() {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      try {
        const res = await fetch('/api/tunel');
        const json = await res.json();
        pollErrors = 0;
        if (json.sucesso && json.dados) {
          const d = json.dados;
          const localTarget = d.url_local || fallbackLocalUrl;
          if (d.ativo && d.url) {
            aplicarUrl(d.url, true, d.provedor, null);
            return;
          }
          if (d.status === 'erro' || d.status === 'desconectado' || (!d.ativo && d.status !== 'conectando')) {
            aplicarUrl(localTarget, false, null, d.erro || null);
            return;
          }
          pollAttempts++;
          if (pollAttempts >= MAX_POLL_ATTEMPTS) {
            aplicarUrl(localTarget, false, null, 'Tempo limite ao conectar túnel público. Usando acesso Wi-Fi local.');
            return;
          }
        }
      } catch (e) {
        pollErrors++;
        if (pollErrors >= 3) {
          aplicarUrl(fallbackLocalUrl, false, null, 'Não foi possível consultar o status do túnel. Usando acesso Wi-Fi local.');
          return;
        }
      }
      pollTimer = setTimeout(verificarTunel, 1500);
    }

    async function reconectarTunel() {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      const btnRetry = document.getElementById('btnRetry');
      const badge = document.getElementById('statusBadge');
      const notice = document.getElementById('tunnelNotice');

      btnRetry.disabled = true;
      btnRetry.innerText = 'Reconectando...';
      badge.className = 'badge badge-wait';
      badge.innerText = 'Reconectando Túnel Público HTTPS...';
      notice.style.display = 'none';
      notice.innerText = '';
      pollAttempts = 0;
      pollErrors = 0;

      try {
        const res = await fetch('/api/tunel/reconectar', { method: 'POST' });
        const json = await res.json();
        if (!res.ok || !json.sucesso) {
          aplicarUrl(fallbackLocalUrl, false, null, (json && json.erro) || 'Reconexão do túnel não autorizada neste acesso.');
          return;
        }
        if (json.sucesso && json.dados) {
          const d = json.dados;
          const localTarget = d.url_local || fallbackLocalUrl;
          if (d.ativo && d.url) {
            aplicarUrl(d.url, true, d.provedor, null);
            return;
          }
          if (d.status === 'erro' || d.status === 'desconectado') {
            aplicarUrl(localTarget, false, null, d.erro || null);
            return;
          }
        }
      } catch (e) {
        aplicarUrl(fallbackLocalUrl, false, null, 'Erro ao solicitar reconexão do túnel. Usando acesso Wi-Fi local.');
        return;
      }
      pollTimer = setTimeout(verificarTunel, 800);
    }

    verificarTunel();
  </script>
</body>
</html>`;
}

function getTunnelPayload(req, fallbackPort) {
  const port = getActivePort(fallbackPort, req);
  const allowLocal = isLocalNetworkRequest(req);
  return {
    ativo: tunnelState.ativo,
    status: tunnelState.status,
    url: tunnelState.url,
    provedor: tunnelState.provedor,
    erro: tunnelState.erro,
    url_local: allowLocal ? `http://${getPrimaryIP()}:${port}/` : null
  };
}

function createRequestHandler(options = {}) {
  db.getDb();
  const fallbackPort = options.port !== undefined ? resolvePort(options.port) : resolvePort();
  const rateLimitStore = new Map();
  const parsedMax = Number(process.env.RATE_LIMIT_MAX);
  const parsedWin = Number(process.env.RATE_LIMIT_WINDOW_MS);
  const rateLimitMax = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 15;
  const rateLimitWindowMs = Number.isFinite(parsedWin) && parsedWin > 0 ? parsedWin : 60000;

  function getClientIp(req) {
    const remote = String((req.socket && req.socket.remoteAddress) || 'unknown');
    const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    const isCloudflareTunnel = Boolean(
      tunnelState.ativo &&
      String(tunnelState.provedor || '').toLowerCase().includes('cloudflare')
    );
    if (isLoopback && isCloudflareTunnel) {
      const cfIp = req.headers['cf-connecting-ip'];
      if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
    }
    return remote;
  }

  function checkRateLimit(req, res, bucket, customKey = null) {
    const now = Date.now();
    const cutoff = now - rateLimitWindowMs;
    const key = customKey || `${bucket}:${getClientIp(req)}`;
    if (rateLimitStore.size >= 5000) {
      for (const [k, timestamps] of rateLimitStore.entries()) {
        const fresh = timestamps.filter(t => t > cutoff);
        if (fresh.length === 0) rateLimitStore.delete(k);
        else rateLimitStore.set(k, fresh);
      }
      while (rateLimitStore.size >= 5000) {
        const oldestKey = rateLimitStore.keys().next().value;
        if (oldestKey === undefined) break;
        rateLimitStore.delete(oldestKey);
      }
    }
    const existing = (rateLimitStore.get(key) || []).filter(t => t > cutoff);
    if (existing.length >= rateLimitMax) {
      rateLimitStore.delete(key);
      rateLimitStore.set(key, existing);
      const retryAfterSec = Math.max(1, Math.ceil((existing[0] + rateLimitWindowMs - now) / 1000));
      sendJson(
        res,
        429,
        {
          sucesso: false,
          erro: 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.'
        },
        { 'Retry-After': String(retryAfterSec) }
      );
      return false;
    }
    existing.push(now);
    rateLimitStore.delete(key);
    rateLimitStore.set(key, existing);
    return true;
  }

  return async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { ...BASE_SECURITY_HEADERS });
        res.end();
        return;
      }

      if (req.headers.host !== undefined && (typeof req.headers.host !== 'string' || /[\s\\/]/.test(req.headers.host))) {
        sendJson(res, 400, { sucesso: false, erro: 'Cabeçalho Host inválido.' });
        return;
      }

      const rawReqUrl = typeof req.url === 'string' ? req.url : '/';
      if (rawReqUrl.includes('\0') || /%00/i.test(rawReqUrl) || rawReqUrl.startsWith('//') || rawReqUrl.startsWith('/\\')) {
        sendJson(res, 400, { sucesso: false, erro: 'URL da requisição inválida.' });
        return;
      }

      let reqUrl;
      try {
        reqUrl = new URL(rawReqUrl, 'http://localhost');
      } catch (e) {
        sendJson(res, 400, { sucesso: false, erro: 'URL da requisição inválida.' });
        return;
      }

      const pathname = reqUrl.pathname;
      const method = req.method;

      if (
        pathname.startsWith('/api/') &&
        (method === 'POST' || method === 'PUT' || method === 'DELETE' || method === 'PATCH') &&
        !isAllowedMutationOrigin(req)
      ) {
        sendJson(res, 403, {
          sucesso: false,
          erro: 'Origem da requisição não permitida.'
        });
        return;
      }

      // =========================================================================
      // 1. ROTAS PÚBLICAS DE AUTENTICAÇÃO E TÚNEL (/api/auth/*, /api/tunel)
      // =========================================================================

      if (pathname === '/api/tunel' && method === 'GET') {
        sendJson(res, 200, {
          sucesso: true,
          dados: getTunnelPayload(req, fallbackPort)
        });
        return;
      }

      if (pathname === '/api/tunel/reconectar' && method === 'POST') {
        if (!isDirectLocalhost(req)) {
          sendJson(res, 403, {
            sucesso: false,
            erro: 'A reconexão do túnel público só pode ser solicitada a partir do computador hospedeiro (localhost).'
          });
          return;
        }
        if (!checkRateLimit(req, res, 'tunel:reconectar')) return;
        if (runtimeState.noTunnel) {
          encerrarTunelPublico('desconectado', 'Túnel público desativado (--no-tunnel).');
        } else if (tunnelState.status !== 'conectando') {
          iniciarTunelPublico(getActivePort(fallbackPort, req));
        }
        sendJson(res, 200, {
          sucesso: true,
          dados: getTunnelPayload(req, fallbackPort)
        });
        return;
      }

      if (pathname === '/api/auth/sessao' && method === 'GET') {
        const token = extractToken(req);
        const usuario = db.obterUsuarioPorToken(token);
        sendJson(res, 200, {
          sucesso: true,
          autenticado: Boolean(usuario),
          usuario: usuario || null
        });
        return;
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        if (!checkRateLimit(req, res, 'login')) return;
        try {
          const body = await parseRequestBody(req);
          if (typeof body.username === 'string' && body.username.trim()) {
            const userBucketKey = `login:user:${body.username.trim().toLowerCase()}`;
            if (!checkRateLimit(req, res, 'login:user', userBucketKey)) return;
          }
          const resultado = db.autenticarUsuario(body.username, body.password);
          if (!resultado) {
            sendJson(res, 401, {
              sucesso: false,
              erro: 'Usuário ou senha inválidos. Verifique suas credenciais.'
            });
            return;
          }

          const cookieHeader = buildSessionCookie(req, resultado.token, 604800);
          sendJson(res, 200, {
            sucesso: true,
            mensagem: `Bem-vindo(a), ${resultado.usuario.nome_completo}!`,
            usuario: resultado.usuario,
            token: resultado.token
          }, { 'Set-Cookie': cookieHeader });
        } catch (err) {
          sendApiError(res, err, req);
        }
        return;
      }

      if (pathname === '/api/auth/registrar' && method === 'POST') {
        if (!checkRateLimit(req, res, 'registrar')) return;
        try {
          const body = await parseRequestBody(req);
          const resultado = db.registrarUsuario(body);
          const cookieHeader = buildSessionCookie(req, resultado.token, 604800);
          sendJson(res, 201, {
            sucesso: true,
            mensagem: 'Conta de desbravador criada com sucesso!',
            usuario: resultado.usuario,
            token: resultado.token
          }, { 'Set-Cookie': cookieHeader });
        } catch (err) {
          sendApiError(res, err, req);
        }
        return;
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const token = extractToken(req);
        db.encerrarSessao(token);
        const clearCookie = buildSessionCookie(req, '', 0);
        sendJson(res, 200, {
          sucesso: true,
          mensagem: 'Sessão encerrada com segurança.'
        }, { 'Set-Cookie': clearCookie });
        return;
      }

      // =========================================================================
      // 2. TODAS AS DEMAIS ROTAS /api/* EXIGEM AUTENTICAÇÃO E ISOLAM DADOS POR USUÁRIO
      // =========================================================================
      if (pathname.startsWith('/api/')) {
        const auth = requireAuth(req, res);
        if (!auth) return;
        const usuarioId = auth.usuario.id;

        try {
          // Perfil e Senha
          if (pathname === '/api/perfil' && method === 'PUT') {
            const body = await parseRequestBody(req);
            const atualizado = db.atualizarPerfilUsuario(usuarioId, body);
            sendJson(res, 200, {
              sucesso: true,
              mensagem: 'Dados do perfil atualizados com sucesso.',
              usuario: atualizado
            });
            return;
          }

          if (pathname === '/api/perfil/senha' && method === 'POST') {
            if (!checkRateLimit(req, res, 'senha')) return;
            const body = await parseRequestBody(req);
            db.alterarSenhaUsuario(usuarioId, body.senha_atual, body.nova_senha);
            const clearCookie = buildSessionCookie(req, '', 0);
            sendJson(res, 200, {
              sucesso: true,
              mensagem: 'Sua senha foi alterada com segurança.'
            }, { 'Set-Cookie': clearCookie });
            return;
          }

          // Estatísticas individuais do desbravador logado
          if (pathname === '/api/estatisticas' && method === 'GET') {
            const stats = db.getEstatisticas(usuarioId);
            sendJson(res, 200, {
              sucesso: true,
              dados: stats,
              timestamp: new Date().toISOString()
            });
            return;
          }

          // Áreas oficiais com contadores individuais
          if (pathname === '/api/areas' && method === 'GET') {
            const areas = db.getAreas(usuarioId);
            sendJson(res, 200, { sucesso: true, dados: areas });
            return;
          }

          // Catálogo completo do clube separado por Áreas e Divisões
          if (pathname === '/api/catalogo' && method === 'GET') {
            const filtros = {
              area: reqUrl.searchParams.get('area') || undefined,
              divisao: reqUrl.searchParams.get('divisao') || undefined,
              dificuldade: reqUrl.searchParams.get('dificuldade') || undefined,
              busca: reqUrl.searchParams.get('busca') || undefined
            };
            const itens = db.getCatalogoEspecialidades(usuarioId, filtros);
            sendJson(res, 200, {
              sucesso: true,
              total: itens.length,
              dados: itens
            });
            return;
          }

          // Adição Múltipla em Lote de Especialidades
          if (pathname === '/api/especialidades/lote' && method === 'POST') {
            const body = await parseRequestBody(req);
            const resLote = db.adicionarEspecialidadesEmLote(usuarioId, body);
            const partes = [];
            if (resLote.inseridas > 0) partes.push(`${resLote.inseridas} adicionada(s)`);
            if (resLote.promovidas > 0) partes.push(`${resLote.promovidas} promovida(s) das metas`);
            if (resLote.ignoradas > 0) partes.push(`${resLote.ignoradas} já existente(s) ignorada(s)`);

            sendJson(res, 201, {
              sucesso: true,
              mensagem: `Cadastro em lote concluído: ${partes.join(', ')}.`,
              dados: resLote
            });
            return;
          }

          // Listagem individual de especialidades
          if (pathname === '/api/especialidades' && method === 'GET') {
            const filtros = {
              tipo: reqUrl.searchParams.get('tipo') || undefined,
              sgc: reqUrl.searchParams.get('sgc') !== null ? reqUrl.searchParams.get('sgc') : undefined,
              area: reqUrl.searchParams.get('area') || undefined,
              dificuldade: reqUrl.searchParams.get('dificuldade') || undefined,
              busca: reqUrl.searchParams.get('busca') || undefined
            };
            const lista = db.getEspecialidades(usuarioId, filtros);
            sendJson(res, 200, {
              sucesso: true,
              total: lista.length,
              dados: lista
            });
            return;
          }

          // Cadastrar uma especialidade individual
          if (pathname === '/api/especialidades' && method === 'POST') {
            const dados = await parseRequestBody(req);
            const nova = db.createEspecialidade(usuarioId, dados);
            sendJson(res, 201, {
              sucesso: true,
              mensagem: 'Especialidade adicionada ao seu repertório.',
              dados: nova
            });
            return;
          }

          // Operações por ID de especialidade do usuário
          const matchId = pathname.match(/^\/api\/especialidades\/(\d+)$/);
          if (matchId) {
            const id = parseInt(matchId[1], 10);
            if (method === 'GET') {
              const item = db.getEspecialidadeById(usuarioId, id);
              if (!item) {
                sendJson(res, 404, { sucesso: false, erro: 'Especialidade não encontrada em seu perfil.' });
                return;
              }
              sendJson(res, 200, { sucesso: true, dados: item });
              return;
            }
            if (method === 'PUT') {
              const dados = await parseRequestBody(req);
              const atualizada = db.updateEspecialidade(usuarioId, id, dados);
              if (!atualizada) {
                sendJson(res, 404, { sucesso: false, erro: 'Especialidade não encontrada em seu perfil.' });
                return;
              }
              sendJson(res, 200, {
                sucesso: true,
                mensagem: 'Especialidade atualizada com sucesso.',
                dados: atualizada
              });
              return;
            }
            if (method === 'DELETE') {
              const removida = db.deleteEspecialidade(usuarioId, id);
              if (!removida) {
                sendJson(res, 404, { sucesso: false, erro: 'Especialidade não encontrada em seu perfil.' });
                return;
              }
              sendJson(res, 200, {
                sucesso: true,
                mensagem: 'Especialidade removida do seu repertório.',
                dados: removida
              });
              return;
            }
          }

          // Alternar homologação SGC
          const matchHomologar = pathname.match(/^\/api\/especialidades\/(\d+)\/homologar$/);
          if (matchHomologar && method === 'POST') {
            const id = parseInt(matchHomologar[1], 10);
            const atualizada = db.homologarSGC(usuarioId, id);
            if (!atualizada) {
              sendJson(res, 404, { sucesso: false, erro: 'Especialidade não encontrada em seu perfil.' });
              return;
            }
            sendJson(res, 200, {
              sucesso: true,
              mensagem: atualizada.no_sgc
                ? `Especialidade '${atualizada.nome}' marcada como homologada no SGC.`
                : `Homologação no SGC desfeita para '${atualizada.nome}'.`,
              dados: atualizada
            });
            return;
          }

          // Concluir Meta e mover para Faixa
          const matchConcluir = pathname.match(/^\/api\/especialidades\/(\d+)\/concluir-meta$/);
          if (matchConcluir && method === 'POST') {
            const id = parseInt(matchConcluir[1], 10);
            const resConcluir = db.concluirMeta(usuarioId, id);
            if (!resConcluir) {
              sendJson(res, 404, { sucesso: false, erro: 'Meta não encontrada em seu perfil.' });
              return;
            }
            const msgExtra = resConcluir.mestrado_desbloqueado
              ? ` Novo Mestrado desbloqueado: ${resConcluir.mestrado_desbloqueado}!`
              : '';
            sendJson(res, 200, {
              sucesso: true,
              mensagem: `A especialidade '${resConcluir.especialidade.nome}' foi concluída e promovida para sua Faixa!${msgExtra}`,
              dados: resConcluir.especialidade,
              mestrado_desbloqueado: resConcluir.mestrado_desbloqueado
            });
            return;
          }

          // Mestrados calculados dinamicamente para o desbravador logado
          if (pathname === '/api/mestrados' && method === 'GET') {
            const mestrados = db.getMestrados(usuarioId);
            sendJson(res, 200, { sucesso: true, dados: mestrados });
            return;
          }

          // Classes Oficiais - Resumo
          if (pathname === '/api/classes' && method === 'GET') {
            const classes = db.getClassesResumo(usuarioId);
            sendJson(res, 200, { sucesso: true, dados: classes });
            return;
          }

          // Alternar ou assinar requisito individual de classe
          const matchReq = pathname.match(/^\/api\/classes\/requisitos\/(\d+)$/);
          if (matchReq && method === 'POST') {
            const reqId = parseInt(matchReq[1], 10);
            const body = await parseRequestBody(req);
            const detalhe = db.alternarRequisitoClasse(usuarioId, reqId, body);
            sendJson(res, 200, {
              sucesso: true,
              mensagem: 'Requisito do cartão atualizado.',
              dados: detalhe
            });
            return;
          }

          // Atualização em lote de requisitos / investidura da classe
          const matchClasseLote = pathname.match(/^\/api\/classes\/(\d+)\/lote$/);
          if (matchClasseLote && method === 'POST') {
            const classeId = parseInt(matchClasseLote[1], 10);
            const body = await parseRequestBody(req);
            const detalhe = db.atualizarClasseEmLote(usuarioId, classeId, body);
            sendJson(res, 200, {
              sucesso: true,
              mensagem: 'Progresso e investidura da classe atualizados com sucesso.',
              dados: detalhe
            });
            return;
          }

          // Detalhe de uma Classe específica (por ID ou código, ex: AMIGO)
          const matchClasseDet = pathname.match(/^\/api\/classes\/([a-zA-Z0-9_-]+)$/);
          if (matchClasseDet && method === 'GET') {
            const ident = matchClasseDet[1];
            const detalhe = db.getClasseDetalhe(usuarioId, ident);
            if (!detalhe) {
              sendJson(res, 404, { sucesso: false, erro: 'Classe não encontrada.' });
              return;
            }
            sendJson(res, 200, { sucesso: true, dados: detalhe });
            return;
          }

          // Cartão Virtual Completo do Desbravador Logado
          if (pathname === '/api/cartao-virtual' && method === 'GET') {
            const cartao = db.getCartaoVirtual(usuarioId);
            sendJson(res, 200, { sucesso: true, dados: cartao });
            return;
          }

          // Exportação CSV individual do desbravador logado
          if (pathname === '/api/exportar/csv' && method === 'GET') {
            const faixa = db.getEspecialidades(usuarioId, { tipo: 'faixa' });
            const metas = db.getEspecialidades(usuarioId, { tipo: 'meta' });
            const stats = db.getEstatisticas(usuarioId);

            let csv = '\uFEFF';
            csv += `DESBRAVADOR;${csvCell(auth.usuario.nome_completo)};CLUBE;${csvCell(auth.usuario.clube)};UNIDADE;${csvCell(auth.usuario.unidade || '-')}\n\n`;
            csv += 'TABELA 1: ESPECIALIDADES NA FAIXA (ORDEM ALFABETICA - TOTAL: ' + faixa.length + ')\n';
            csv += 'Ordem;Especialidade;Codigo DSA;Categoria / Area;Dificuldade;Na Faixa?;No SGC?;Instrutor;Status / Observacao\n';

            faixa.forEach((e, idx) => {
              csv += `${idx + 1};${csvCell(e.nome)};${csvCell(e.codigo_dsa || '')};${csvCell(e.area_nome)};${csvCell(e.dificuldade)};Sim;${e.no_sgc ? 'Sim' : 'Nao'};${csvCell(e.instrutor || '')};${csvCell(e.observacoes || '')}\n`;
            });

            csv += '\nTABELA 2: METAS FUTURAS - QUERO FAZER (SEPARADAS - TOTAL: ' + metas.length + ')\n';
            csv += 'Ordem;Especialidade;Codigo DSA;Categoria / Area;Dificuldade;Observacoes\n';

            metas.forEach((m, idx) => {
              csv += `${idx + 1};${csvCell(m.nome)};${csvCell(m.codigo_dsa || '')};${csvCell(m.area_nome)};${csvCell(m.dificuldade)};${csvCell(m.observacoes || '')}\n`;
            });

            csv += '\nRESUMO DO PERFIL:\n';
            csv += `Total na Faixa;${stats.total_faixa}\n`;
            csv += `Homologadas no SGC;${stats.homologadas_sgc}\n`;
            csv += `Pendentes no SGC;${stats.pendentes_sgc}\n`;
            csv += `Metas de Estudo (Separadas);${stats.metas_ativas}\n`;
            csv += `Mestrados Conquistados;${stats.mestrados_conquistados}\n`;
            csv += `Classes Investidas;${stats.classes_investidas}\n`;

            const safeUser = auth.usuario.username.replace(/[^a-z0-9_-]/gi, '_').toUpperCase();
            res.writeHead(200, {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="ESPECIALIDADES_${safeUser}.csv"`,
              'Cache-Control': 'no-store',
              ...BASE_SECURITY_HEADERS
            });
            res.end(csv);
            return;
          }

          // Reset seguro apenas da conta logada
          if (pathname === '/api/reset' && method === 'POST') {
            const stats = db.resetDatabase(usuarioId);
            sendJson(res, 200, {
              sucesso: true,
              mensagem: 'Repertório restaurado com sucesso.',
              dados: stats
            });
            return;
          }

          sendJson(res, 404, { sucesso: false, erro: 'Rota da API não encontrada.' });
          return;
        } catch (err) {
          sendApiError(res, err, req);
          return;
        }
      }

      // =========================================================================
      // 3. PÁGINAS E ARQUIVOS ESTÁTICOS (COM PROTEÇÃO DE ARQUIVOS INTERNOS)
      // =========================================================================

      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, {
          'Allow': 'GET, HEAD',
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end('405 Método Não Permitido');
        return;
      }

      if (pathname === '/qrcode') {
        const activePort = getActivePort(fallbackPort, req);
        const allowLocal = isLocalNetworkRequest(req);
        const mobileUrl = allowLocal ? `http://${getPrimaryIP()}:${activePort}/` : '';
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': HTML_CSP,
          ...BASE_SECURITY_HEADERS
        });
        if (method === 'HEAD') {
          res.end();
        } else {
          res.end(renderQrPage(mobileUrl, { showLocalAlt: allowLocal }));
        }
        return;
      }

      const send404Static = () => {
        res.writeHead(404, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': HTML_CSP,
          ...BASE_SECURITY_HEADERS
        });
        if (method === 'HEAD') {
          res.end();
          return;
        }
        res.end(`
            <div style="font-family:sans-serif; text-align:center; padding:50px;">
              <h2>404 - Arquivo Nao Encontrado</h2>
              <p>O recurso solicitado nao foi encontrado.</p>
              <a href="/" style="color:#2563eb; text-decoration:none; font-weight:bold;">Voltar ao Sistema</a>
            </div>
          `);
      };

      const blockedExtensions = [
        '.bat', '.exe', '.md', '.csv', '.sqlite', '.sqlite-wal', '.sqlite-shm', '.json', '.mjs', '.js'
      ];

      const enforceStaticPolicy = (lowerPosixPath) => {
        const hasHiddenSegment = lowerPosixPath.split('/').some(seg => seg.startsWith('.'));
        if (
          hasHiddenSegment ||
          lowerPosixPath === '/database' || lowerPosixPath.startsWith('/database/') ||
          lowerPosixPath === '/bin' || lowerPosixPath.startsWith('/bin/') ||
          lowerPosixPath === '/tests' || lowerPosixPath.startsWith('/tests/') ||
          lowerPosixPath === '/servidor.js' ||
          blockedExtensions.some(ext => lowerPosixPath.endsWith(ext))
        ) {
          res.writeHead(403, {
            'Content-Type': 'text/plain; charset=utf-8',
            ...BASE_SECURITY_HEADERS
          });
          res.end(method === 'HEAD' ? undefined : '403 Acesso Negado');
          return { allowed: false, isAuthRequiredDoc: false };
        }

        const isOwnerOnlyDoc =
          lowerPosixPath === '/01_planilhas_e_controle' || lowerPosixPath.startsWith('/01_planilhas_e_controle/') ||
          lowerPosixPath === '/03_secretaria_e_sgc' || lowerPosixPath.startsWith('/03_secretaria_e_sgc/');

        const isAuthRequiredDoc =
          isOwnerOnlyDoc ||
          lowerPosixPath === '/02_cadernos_manuscritos' || lowerPosixPath.startsWith('/02_cadernos_manuscritos/') ||
          lowerPosixPath === '/04_modelos_e_anexos' || lowerPosixPath.startsWith('/04_modelos_e_anexos/');

        if (isAuthRequiredDoc) {
          const token = extractToken(req);
          const usuario = db.obterUsuarioPorToken(token);
          if (!usuario) {
            res.writeHead(401, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Content-Security-Policy': HTML_CSP,
              ...BASE_SECURITY_HEADERS
            });
            res.end(method === 'HEAD' ? undefined : '<div style="font-family:sans-serif;text-align:center;padding:48px;"><h2>Acesso Protegido</h2><p>Faça login no sistema para acessar documentos privados.</p><a href="/">Ir para o Login</a></div>');
            return { allowed: false, isAuthRequiredDoc: true };
          }
          if (isOwnerOnlyDoc && usuario.username.toLowerCase() !== 'milton') {
            res.writeHead(403, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Content-Security-Policy': HTML_CSP,
              ...BASE_SECURITY_HEADERS
            });
            res.end(method === 'HEAD' ? undefined : '<div style="font-family:sans-serif;text-align:center;padding:48px;"><h2>Acesso Restrito</h2><p>Este documento pertence exclusivamente à conta proprietária do acervo.</p><a href="/">Voltar ao Sistema</a></div>');
            return { allowed: false, isAuthRequiredDoc: true };
          }
        }

        return { allowed: true, isAuthRequiredDoc };
      };

      let parsedUrl = pathname;
      if (parsedUrl === '/' || parsedUrl === '' || parsedUrl === '/painel') {
        parsedUrl = '/index.html';
      } else if (parsedUrl === '/planilha') {
        parsedUrl = '/01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html';
      } else if (parsedUrl === '/requerimento') {
        parsedUrl = '/03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html';
      }

      let decodedUrl;
      try {
        decodedUrl = decodeURIComponent(parsedUrl);
      } catch (e) {
        res.writeHead(400, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '400 URL Inválida');
        return;
      }

      if (decodedUrl.includes('\0')) {
        res.writeHead(400, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '400 URL Inválida');
        return;
      }

      const forwardPath = decodedUrl.replace(/\\/g, '/');
      if (decodedUrl.includes(':') || forwardPath.includes(':')) {
        res.writeHead(403, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '403 Acesso Negado');
        return;
      }

      if (forwardPath.split('/').some(seg => seg === '..')) {
        res.writeHead(403, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '403 Proibido');
        return;
      }

      const normalizedInput = forwardPath.startsWith('/') ? forwardPath : `/${forwardPath}`;
      const rawSafePath = path.posix.normalize(normalizedInput);
      const safePath = rawSafePath !== '/' ? rawSafePath.replace(/\/+$/, '') : '/';

      if (safePath.split('/').some(seg => seg !== '' && /[.\s]$/.test(seg))) {
        res.writeHead(403, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '403 Acesso Negado');
        return;
      }

      const lowerSafe = safePath.toLowerCase();
      const initialPolicy = enforceStaticPolicy(lowerSafe);
      if (!initialPolicy.allowed) {
        return;
      }

      const resolvedPath = path.resolve(BASE_DIR, safePath.replace(/^\/+/, ''));
      const rel = path.relative(BASE_DIR, resolvedPath);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
        res.writeHead(403, {
          'Content-Type': 'text/plain; charset=utf-8',
          ...BASE_SECURITY_HEADERS
        });
        res.end(method === 'HEAD' ? undefined : '403 Proibido');
        return;
      }

      fs.stat(resolvedPath, (err, stats) => {
        if (err || !stats.isFile()) {
          send404Static();
          return;
        }

        let realBase;
        let realPath;
        try {
          realBase = fs.realpathSync.native(BASE_DIR);
          realPath = fs.realpathSync.native(resolvedPath);
        } catch (realErr) {
          send404Static();
          return;
        }

        const realRel = path.relative(realBase, realPath);
        if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
          res.writeHead(403, {
            'Content-Type': 'text/plain; charset=utf-8',
            ...BASE_SECURITY_HEADERS
          });
          res.end(method === 'HEAD' ? undefined : '403 Proibido');
          return;
        }

        const canonicalLower = '/' + realRel.replace(/\\/g, '/').toLowerCase();
        const canonicalPolicy = enforceStaticPolicy(canonicalLower);
        if (!canonicalPolicy.allowed) {
          return;
        }

        const ext = path.extname(realPath).toLowerCase();
        const contentType = mimeTypes[ext] || 'application/octet-stream';
        const headers = {
          'Content-Type': contentType,
          ...BASE_SECURITY_HEADERS
        };
        if (ext === '.html') {
          headers['Content-Security-Policy'] = HTML_CSP;
        }
        if (initialPolicy.isAuthRequiredDoc || canonicalPolicy.isAuthRequiredDoc) {
          headers['Cache-Control'] = 'no-store';
        } else if (canonicalLower.startsWith('/assets/emblemas/')) {
          headers['Cache-Control'] = 'public, max-age=86400';
        }

        res.writeHead(200, headers);
        if (method === 'HEAD') {
          res.end();
          return;
        }

        const stream = fs.createReadStream(realPath);
        stream.on('error', () => {
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...BASE_SECURITY_HEADERS });
          }
          res.end();
        });
        stream.pipe(res);
      });
    } catch (err) {
      console.error('[HTTP ERROR]', err);
      if (!res.headersSent) {
        sendJson(res, 500, { sucesso: false, erro: 'Erro interno do servidor.' });
      } else {
        try { res.end(); } catch (e) {}
      }
    }
  };
}

function liberarPortaSeOcupada(porta) {
  if (process.platform !== 'win32' || !porta || porta <= 0) return;
  const pids = new Set();
  try {
    const output = execSync('netstat -ano -p TCP', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const suffix = `:${porta}`;
    for (const rawLine of output.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const parts = line.split(/\s+/);
      if (parts.length >= 5 && parts[0].toUpperCase() === 'TCP' && parts[3].toUpperCase() === 'LISTENING') {
        const localAddr = parts[1];
        const pid = parts[4];
        if (localAddr.endsWith(suffix) && /^\d+$/.test(pid) && pid !== String(process.pid) && pid !== '0') {
          pids.add(pid);
        }
      }
    }
  } catch (err) {
    // Porta livre
  }

  for (const pid of pids) {
    console.log(`[INFO] Liberando porta ${porta} ocupada pelo PID ${pid}...`);
    try {
      execSync(`taskkill /T /F /PID ${pid}`, { stdio: 'ignore', timeout: 5000 });
    } catch (e) {}
  }

  // Sweep orphaned cloudflared.exe bound to the target port if a prior server died without /T
  const localBin = path.join(BASE_DIR, 'bin', 'cloudflared.exe').replace(/'/g, "''");
  try {
    const psCmd = `Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object { $_.ExecutablePath -eq '${localBin}' -and $_.CommandLine -like '*localhost:${porta}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
    execSync(`powershell -NoProfile -Command "${psCmd}"`, { stdio: 'ignore', timeout: 3000 });
  } catch (e) {}
}

async function startServer(options = {}) {
  if (runtimeState.server && runtimeState.server.listening) {
    const boundPort = runtimeState.port;
    const primaryIP = getPrimaryIP();
    return {
      server: runtimeState.server,
      port: boundPort,
      url_local: `http://localhost:${boundPort}/`,
      url_mobile: `http://${primaryIP}:${boundPort}/`,
      url_qr: `http://localhost:${boundPort}/qrcode`
    };
  }

  const requestedPort = resolvePort(options.port);
  const noTunnel = options.noTunnel !== undefined ? Boolean(options.noTunnel) : false;
  const open = options.open !== undefined ? Boolean(options.open) : false;
  const openQr = options.openQr !== undefined ? Boolean(options.openQr) : false;
  const disablePortKill = options.disablePortKill !== undefined
    ? Boolean(options.disablePortKill)
    : (process.env.DISABLE_PORT_KILL === '1');

  runtimeState.noTunnel = noTunnel;
  runtimeState.tunnelTimeoutMs = resolveTunnelTimeoutMs(options.tunnelTimeoutMs);

  if (!disablePortKill && requestedPort > 0) {
    liberarPortaSeOcupada(requestedPort);
  }

  db.getDb();

  const handler = createRequestHandler({ port: requestedPort });
  const server = http.createServer(handler);
  runtimeState.server = server;

  await new Promise((resolve, reject) => {
    const onStartupError = (err) => {
      runtimeState.server = null;
      runtimeState.port = null;
      reject(err);
    };
    server.once('error', onStartupError);
    server.listen(requestedPort, '0.0.0.0', () => {
      server.removeListener('error', onStartupError);
      resolve();
    });
  });

  const boundPort = server.address().port;
  runtimeState.port = boundPort;

  const exitListener = () => encerrarTunelPublico('desconectado', null);
  runtimeState.exitListener = exitListener;
  process.on('exit', exitListener);

  const localUrl = `http://localhost:${boundPort}/`;
  const mobileUrl = `http://${getPrimaryIP()}:${boundPort}/`;
  const qrUrl = `http://localhost:${boundPort}/qrcode`;

  if (noTunnel) {
    encerrarTunelPublico('desconectado', 'Túnel público desativado (--no-tunnel).');
  } else {
    iniciarTunelPublico(boundPort);
  }

  if (open) {
    exec(`start "" "${localUrl}"`);
  } else if (openQr) {
    exec(`start "" "${qrUrl}"`);
  }

  return {
    server,
    port: boundPort,
    url_local: localUrl,
    url_mobile: mobileUrl,
    url_qr: qrUrl
  };
}

async function stopServer() {
  runtimeState.noTunnel = false;
  encerrarTunelPublico('desconectado', null);
  const srv = runtimeState.server;
  runtimeState.server = null;
  runtimeState.port = null;

  if (runtimeState.exitListener) {
    process.removeListener('exit', runtimeState.exitListener);
    runtimeState.exitListener = null;
  }

  if (srv) {
    await new Promise((resolve) => {
      if (!srv.listening) {
        resolve();
        return;
      }
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      if (typeof srv.closeIdleConnections === 'function') srv.closeIdleConnections();
      if (typeof srv.closeAllConnections === 'function') srv.closeAllConnections();
      srv.close(() => finish());
      const t = setTimeout(finish, 2000);
      if (typeof t.unref === 'function') t.unref();
    });
  }

  if (typeof db.closeDb === 'function') {
    try {
      db.closeDb();
    } catch (e) {}
  }
}

if (require.main === module) {
  const open = process.argv.includes('--open');
  const openQr = process.argv.includes('--open-qr');
  const noTunnel = process.argv.includes('--no-tunnel');

  let shuttingDown = false;
  const handleSignal = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await stopServer();
    process.exit(0);
  };
  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);

  startServer({ open, openQr, noTunnel })
    .then(({ port, url_local, url_mobile, url_qr }) => {
      console.log('========================================================================');
      console.log(' PLATAFORMA DO CLUBE DE DESBRAVADORES - SISTEMA MULTIUSUARIO');
      console.log(' Autenticacao Criptografada + REST API + Banco SQLite Ativos');
      console.log('========================================================================');
      console.log(` Servidor ativo na porta ${port}\n`);
      console.log(` Acesso no Computador:    ${url_local}`);
      console.log(` Acesso Rede Local Wi-Fi: ${url_mobile}`);
      console.log(` QR Code / Link Publico:  ${url_qr}`);
      console.log('========================================================================');
      if (noTunnel) {
        console.log(' Modo local (--no-tunnel): tunel HTTPS publico desativado.');
      } else {
        console.log(' Iniciando tunel HTTPS publico para acesso de qualquer internet (4G/5G)...');
      }
      console.log(' Pressione Ctrl + C no terminal para encerrar o servidor.');
      console.log('========================================================================\n');
    })
    .catch((err) => {
      if (err && err.code === 'EADDRINUSE') {
        const port = resolvePort();
        console.error(`\n[AVISO] A porta ${port} ja esta em uso por outro processo.`);
        if (open) exec(`start "" "http://localhost:${port}/"`);
        else if (openQr) exec(`start "" "http://localhost:${port}/qrcode"`);
      } else {
        console.error('\n[ERRO NO SERVIDOR]', err);
      }
      if (typeof db.closeDb === 'function') {
        try { db.closeDb(); } catch (e) {}
      }
      process.exit(1);
    });
}

module.exports = {
  startServer,
  stopServer,
  createRequestHandler,
  createQrSvg
};
