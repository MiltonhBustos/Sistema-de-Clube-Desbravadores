// tests/helpers/cdp_client.js
// Zero-dependency Headless Chrome / Microsoft Edge CDP client (Node.js v24 native WebSocket + fetch)

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    'Nenhum navegador Chromium (Chrome ou Edge) encontrado. Defina CHROME_PATH ou instale Chrome/Edge.'
  );
}

class CDPClient {
  constructor(wsUrl, meta = {}) {
    this.wsUrl = wsUrl;
    this.proc = meta.proc || null;
    this.userDataDir = meta.userDataDir || null;
    this.port = meta.port || null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.eventListeners = new Map();
    this.closed = false;
  }

  async connect(timeoutMs = 8000) {
    if (typeof WebSocket !== 'function') {
      throw new Error('Global WebSocket nao disponivel neste runtime Node.js.');
    }

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      const timer = setTimeout(() => {
        try { ws.close(); } catch (_) {}
        reject(new Error(`Timeout conectando WebSocket CDP (${timeoutMs}ms): ${this.wsUrl}`));
      }, timeoutMs);

      const onOpen = () => {
        clearTimeout(timer);
        ws.removeEventListener('error', onError);
        resolve();
      };

      const onError = (ev) => {
        clearTimeout(timer);
        ws.removeEventListener('open', onOpen);
        reject(new Error(`Erro WebSocket CDP: ${ev?.message || 'connection failed'}`));
      };

      ws.addEventListener('open', onOpen, { once: true });
      ws.addEventListener('error', onError, { once: true });

      ws.addEventListener('message', (event) => {
        let raw;
        if (typeof event.data === 'string') {
          raw = event.data;
        } else if (event.data instanceof ArrayBuffer) {
          raw = Buffer.from(event.data).toString('utf8');
        } else {
          raw = String(event.data);
        }

        let msg;
        try {
          msg = JSON.parse(raw);
        } catch (_) {
          return;
        }

        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
          } else {
            entry.resolve(msg.result || {});
          }
          return;
        }

        if (msg.method && this.eventListeners.has(msg.method)) {
          const handlers = Array.from(this.eventListeners.get(msg.method));
          for (const handler of handlers) {
            try {
              handler(msg.params || {});
            } catch (_) {}
          }
        }
      });

      ws.addEventListener('close', () => {
        for (const [id, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error(`WebSocket CDP encerrado antes da resposta de ${entry.method} (id=${id})`));
        }
        this.pending.clear();
      });
    });
  }

  on(method, handler) {
    if (!this.eventListeners.has(method)) {
      this.eventListeners.set(method, new Set());
    }
    this.eventListeners.get(method).add(handler);
  }

  off(method, handler) {
    const set = this.eventListeners.get(method);
    if (set) {
      set.delete(handler);
      if (set.size === 0) this.eventListeners.delete(method);
    }
  }

  once(method, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      let timer = null;
      const handler = (params) => {
        if (timer) clearTimeout(timer);
        this.off(method, handler);
        resolve(params);
      };
      timer = setTimeout(() => {
        this.off(method, handler);
        reject(new Error(`Timeout aguardando evento CDP ${method} (${timeoutMs}ms)`));
      }, timeoutMs);
      this.on(method, handler);
    });
  }

  send(method, params = {}, timeoutMs = 15000) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP WebSocket nao esta aberto para enviar ${method}`));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout CDP ${method} (${timeoutMs}ms)`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async eval(expressionOrFn, ...args) {
    let expression;
    if (typeof expressionOrFn === 'function') {
      const serializedArgs = args.map((a) => JSON.stringify(a)).join(',');
      expression = `(${expressionOrFn.toString()})(${serializedArgs})`;
    } else {
      expression = String(expressionOrFn);
    }

    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });

    if (res.exceptionDetails) {
      const desc =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.exception?.value ||
        res.exceptionDetails.text ||
        'Erro ao avaliar expressao no browser';
      throw new Error(`CDP eval exception: ${desc}`);
    }

    return res.result ? res.result.value : undefined;
  }

  async setViewport(width, height, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile,
      screenWidth: width,
      screenHeight: height
    });
    await this.send('Emulation.setTouchEmulationEnabled', {
      enabled: mobile,
      maxTouchPoints: mobile ? 5 : 1
    });
    await sleep(150);
  }

  async goto(url, { waitSelector, timeoutMs = 10000 } = {}) {
    const loadPromise = this.once('Page.loadEventFired', timeoutMs);
    loadPromise.catch(() => {});
    const navRes = await this.send('Page.navigate', { url }, timeoutMs);
    if (navRes && navRes.errorText) {
      throw new Error(`Falha ao navegar para ${url}: ${navRes.errorText}`);
    }
    await loadPromise;
    await this.waitFor(() => document.readyState === 'complete', timeoutMs, 50);
    if (waitSelector) {
      await this.waitForSelector(waitSelector, timeoutMs);
    }
  }

  async waitFor(fnOrExpr, timeoutMs = 8000, intervalMs = 100, ...args) {
    const deadline = Date.now() + timeoutMs;
    let lastError = null;
    while (Date.now() < deadline) {
      try {
        const val = await this.eval(fnOrExpr, ...args);
        if (val) return val;
      } catch (err) {
        lastError = err;
      }
      await sleep(intervalMs);
    }
    const suffix = lastError ? ` (ultimo erro: ${lastError.message})` : '';
    throw new Error(`Timeout waitFor (${timeoutMs}ms)${suffix}`);
  }

  async waitForSelector(selector, timeoutMs = 8000) {
    try {
      return await this.waitFor((sel) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        const st = getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) {
          return false;
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }, timeoutMs, 80, selector);
    } catch (err) {
      throw new Error(`Seletor nao ficou visivel (${selector}) em ${timeoutMs}ms: ${err.message}`);
    }
  }

  async click(selector, timeoutMs = 8000) {
    await this.waitForSelector(selector, timeoutMs);
    await this.eval((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`Elemento nao encontrado para click: ${sel}`);
      el.scrollIntoView({ block: 'center', inline: 'center' });
      el.click();
    }, selector);
  }

  async fill(selector, value, timeoutMs = 8000) {
    await this.waitForSelector(selector, timeoutMs);
    await this.eval((sel, val) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`Elemento nao encontrado para fill: ${sel}`);
      el.scrollIntoView({ block: 'center', inline: 'center' });
      el.focus();
      el.value = String(val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, selector, value);
  }

  async select(selector, value, timeoutMs = 8000) {
    await this.waitForSelector(selector, timeoutMs);
    await this.eval((sel, val) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`Select nao encontrado: ${sel}`);
      el.scrollIntoView({ block: 'center', inline: 'center' });
      el.value = String(val);
      if (el.value !== String(val)) {
        throw new Error(`Opcao '${val}' nao encontrada em ${sel}`);
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, selector, value);
  }

  async getCookies(urls) {
    const params = urls ? { urls: Array.isArray(urls) ? urls : [urls] } : {};
    const res = await this.send('Network.getCookies', params);
    return res.cookies || [];
  }

  async screenshot(filePath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, Buffer.from(res.data, 'base64'));
  }

  async loginViaUI(baseUrl, username, password) {
    await this.goto(baseUrl, { waitSelector: '#authScreen:not(.hidden)' });
    await this.click('#tabBtnLogin');
    await this.fill('#loginUsername', username);
    await this.fill('#loginPassword', password);
    await this.click('#formLogin button[type="submit"]');

    await this.waitFor(() => {
      const app = document.querySelector('#appShell');
      if (app && !app.classList.contains('hidden')) {
        const areasReady = document.querySelectorAll('#catAreaSelect option').length > 1;
        const navEspActive = Boolean(document.getElementById('navModEspecialidades')?.classList.contains('active'));
        const mestradosReady = document.querySelectorAll('#mestradosContainer .mestrado-item').length > 0;
        if (areasReady && navEspActive && mestradosReady) return 'ok';
      }
      const err = document.querySelector('#authErrorBox');
      if (err && !err.classList.contains('hidden') && err.innerText.trim()) {
        throw new Error(`Erro no login UI: ${err.innerText.trim()}`);
      }
      return false;
    }, 10000, 80);
  }

  async registerViaUI(baseUrl, profile = {}) {
    await this.goto(baseUrl, { waitSelector: '#authScreen:not(.hidden)' });
    await this.click('#tabBtnRegistro');
    await this.waitForSelector('#formRegistro:not(.hidden)');

    const nome = profile.nome || profile.nome_completo || '';
    const password = profile.password || profile.senha || '';

    await this.fill('#regNome', nome);
    await this.fill('#regUsername', profile.username || '');
    if (profile.nascimento || profile.data_nascimento) {
      await this.fill('#regNascimento', profile.nascimento || profile.data_nascimento);
    }
    if (profile.clube !== undefined) {
      await this.fill('#regClube', profile.clube);
    }
    if (profile.unidade !== undefined) {
      await this.fill('#regUnidade', profile.unidade);
    }
    if (profile.cargo) {
      await this.select('#regCargo', profile.cargo);
    }
    await this.fill('#regSenha', password);
    await this.fill('#regSenhaConf', password);
    await this.click('#formRegistro button[type="submit"]');

    await this.waitFor(() => {
      const app = document.querySelector('#appShell');
      if (app && !app.classList.contains('hidden')) {
        const areasReady = document.querySelectorAll('#catAreaSelect option').length > 1;
        const navEspActive = Boolean(document.getElementById('navModEspecialidades')?.classList.contains('active'));
        const mestradosReady = document.querySelectorAll('#mestradosContainer .mestrado-item').length > 0;
        if (areasReady && navEspActive && mestradosReady) return 'ok';
      }
      const err = document.querySelector('#authErrorBox');
      if (err && !err.classList.contains('hidden') && err.innerText.trim()) {
        throw new Error(`Erro no registro UI: ${err.innerText.trim()}`);
      }
      return false;
    }, 10000, 80);
  }

  async close() {
    if (this.closed) return;
    this.closed = true;

    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        await this.send('Browser.close', {}, 1500).catch(() => {});
      }
    } catch (_) {}

    try {
      if (this.ws) this.ws.close();
    } catch (_) {}

    if (this.proc) {
      if (this.proc.exitCode === null && this.proc.signalCode === null) {
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (!done) {
              done = true;
              resolve();
            }
          };
          this.proc.once('exit', finish);
          const t = setTimeout(() => {
            try { this.proc.kill('SIGKILL'); } catch (_) {}
            setTimeout(finish, 150);
          }, 1000);
          t.unref();
        });
      }
    }

    if (this.userDataDir && fs.existsSync(this.userDataDir)) {
      fs.rmSync(this.userDataDir, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100
      });
    }
  }
}

async function launchBrowser(options = {}) {
  const executablePath = options.executablePath || findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'esps-cdp-'));
  const timeoutMs = options.timeoutMs || 10000;

  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    ...(options.extraArgs || []),
    'about:blank'
  ];

  const proc = spawn(executablePath, args, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true
  });

  let stderrLog = '';
  let earlyExitErr = null;

  proc.stderr.on('data', (chunk) => {
    stderrLog += chunk.toString();
  });

  proc.on('error', (err) => {
    earlyExitErr = err;
  });

  proc.on('exit', (code, signal) => {
    if (!earlyExitErr && code !== 0 && code !== null) {
      earlyExitErr = new Error(`Browser encerrou prematuramente (code=${code}, signal=${signal}). stderr: ${stderrLog}`);
    }
  });

  const cleanupOnFailure = async () => {
    try {
      if (proc.exitCode === null && proc.signalCode === null) {
        proc.kill('SIGKILL');
        await sleep(150);
      }
    } catch (_) {}
    if (fs.existsSync(userDataDir)) {
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch (_) {}
    }
  };

  try {
    // Descobrir porta DevTools via stderr ou arquivo DevToolsActivePort
    const activePortPath = path.join(userDataDir, 'DevToolsActivePort');
    const deadline = Date.now() + timeoutMs;
    let port = null;

    while (Date.now() < deadline) {
      if (earlyExitErr) throw earlyExitErr;

      const m = stderrLog.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        port = Number(m[1]);
        break;
      }

      if (fs.existsSync(activePortPath)) {
        try {
          const content = fs.readFileSync(activePortPath, 'utf8').trim();
          const firstLine = content.split(/\r?\n/)[0];
          if (/^\d+$/.test(firstLine)) {
            port = Number(firstLine);
            break;
          }
        } catch (_) {}
      }

      await sleep(50);
    }

    if (!port) {
      throw new Error(`Timeout aguardando DevToolsActivePort / porta CDP (${timeoutMs}ms). stderr: ${stderrLog}`);
    }

    // Descobrir target do tipo 'page' em /json/list
    let pageTarget = null;
    while (Date.now() < deadline) {
      if (earlyExitErr) throw earlyExitErr;
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (res.ok) {
          const targets = await res.json();
          pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
          if (pageTarget) break;
        }
      } catch (_) {}
      await sleep(50);
    }

    if (!pageTarget) {
      throw new Error(`Nenhum target 'page' encontrado em http://127.0.0.1:${port}/json/list`);
    }

    const client = new CDPClient(pageTarget.webSocketDebuggerUrl, {
      proc,
      userDataDir,
      port
    });
    await client.connect(timeoutMs);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('DOM.enable');
    await client.send('Network.enable');

    return client;
  } catch (err) {
    await cleanupOnFailure();
    throw err;
  }
}

module.exports = {
  findBrowserExecutable,
  launchBrowser,
  CDPClient
};
