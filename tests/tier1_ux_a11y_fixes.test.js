'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {
  ROOT_DIR,
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

function rawHttpGet(port, rawPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: rawPath, method: 'GET', headers },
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

describe('Tier 1 — Regressao UX, Acessibilidade, Datas BR e Privacidade /qrcode', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'PAINEL_VISUAL.html'), 'utf8');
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

  it('UX-01: pattern do campo regUsername e valido sob flag Unicode Sets (/v)', () => {
    const m = html.match(/id="regUsername"[^>]*pattern="([^"]+)"/);
    assert.ok(m, 'Campo regUsername deve possuir atributo pattern');
    const pattern = m[1];
    assert.doesNotThrow(() => new RegExp(`^(?:${pattern})$`, 'v'), 'Regex do pattern deve compilar sem SyntaxError em /v');
    const re = new RegExp(`^(?:${pattern})$`, 'v');
    assert.equal(re.test('lucas.andrade-01_a'), true);
    assert.equal(re.test('ab'), false);
    assert.equal(re.test('invalido espaco'), false);
  });

  it('UX-02: alerta de validacao no cadastro tem alto contraste, role="alert" e scrollIntoView', () => {
    assert.match(html, /id="authErrorBox"[^>]*role="alert"[^>]*tabindex="-1"/);
    assert.match(html, /\.auth-alert\s*\{[\s\S]*?color:\s*#991b1b;[\s\S]*?border-left:\s*4px solid #dc2626;/);
    assert.match(html, /function mostrarErroAuth[\s\S]*?scrollIntoView/);
  });

  it('UX-03: Cartao Virtual e Classes formatam datas de investidura/conclusao em DD/MM/AAAA', () => {
    assert.match(html, /function formatarDataBR\(valor\)/);
    assert.match(html, /formatarDataBR\(c\.regular\.data_investidura\)/);
    assert.match(html, /formatarDataBR\(c\.avancada\.data_investidura\)/);
    assert.match(html, /formatarDataBR\(req\.data_conclusao\)/);
  });

  it('UX-04: acessibilidade de labels, toggles de senha no cadastro e placeholder "caracteres"', () => {
    assert.match(html, /<label[^>]*for="regClube"[^>]*>Clube<\/label>/);
    assert.match(html, /<label[^>]*for="perfClube"[^>]*>Clube<\/label>/);
    assert.match(html, /<label[^>]*for="perfUnidade"[^>]*>Unidade<\/label>/);
    assert.match(html, /togglePasswordVisibility\('regSenha'/);
    assert.match(html, /togglePasswordVisibility\('regSenhaConf'/);
    assert.ok(html.includes('placeholder="Mínimo 6 caracteres"'), 'Placeholder deve usar "caracteres"');
    assert.ok(!html.includes('Mínimo 6 dígitos'), 'Nao deve restar "Mínimo 6 dígitos"');
  });

  it('UX-05: modal estilizado substitui confirm() nativo e layout usa aba curta + grid equilibrado', () => {
    assert.ok(!/\bconfirm\(/.test(html), 'Nao deve haver chamadas a window.confirm() nativo');
    assert.match(html, /id="modalConfirmacao"[^>]*role="alertdialog"/);
    assert.match(html, /function abrirConfirmacao\(/);
    assert.match(html, /\.classes-selector-grid\s*\{[\s\S]*?repeat\(7,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(html, /id="navModLote"[\s\S]*?>\s*<svg[\s\S]*?<\/svg>\s*Catálogo\s*<\/button>/);
  });

  it('UX-06: /qrcode e /api/tunel ocultam IP local em acessos externos (Cloudflare) e mantem no localhost', async () => {
    const localQr = await rawHttpGet(srv.port, '/qrcode');
    assert.equal(localQr.status, 200);
    assert.ok(localQr.body.includes('class="local-alt"'), 'Acesso localhost deve exibir link local alternativo');
    assert.ok(localQr.body.includes('Voltar ao Sistema</a>'), 'Botao deve usar texto neutro "Voltar ao Sistema"');
    assert.ok(!localQr.body.includes('Voltar ao Sistema no Computador'), 'Nao deve usar texto antigo no botao');

    const extQr = await rawHttpGet(srv.port, '/qrcode', {
      'cf-connecting-ip': '203.0.113.10',
      'host': 'exemplo-clube.trycloudflare.com'
    });
    assert.equal(extQr.status, 200);
    assert.ok(!extQr.body.includes('class="local-alt"'), 'Acesso externo NAO deve expor bloco de IP local');
    assert.ok(!/http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(extQr.body), 'Acesso externo NAO deve expor IP privado no HTML');

    const extTunel = await rawHttpGet(srv.port, '/api/tunel', {
      'cf-connecting-ip': '203.0.113.10',
      'host': 'exemplo-clube.trycloudflare.com'
    });
    assert.equal(extTunel.status, 200);
    const parsed = JSON.parse(extTunel.body);
    assert.equal(parsed.dados.url_local, null, 'GET /api/tunel externo nao deve vazar url_local');
  });

  it('UX-07: /qrcode usa api.whatsapp.com/send?text=, bloqueia clique antes do link ficar pronto e normaliza URL raiz', async () => {
    const qr = await rawHttpGet(srv.port, '/qrcode');
    assert.equal(qr.status, 200);
    assert.ok(!qr.body.includes('href="#" target="_blank" rel="noopener" class="btn btn-wpp"'), 'Botao WhatsApp nao deve usar href="#"');
    assert.ok(qr.body.includes('https://api.whatsapp.com/send?text='), 'Deve usar URL oficial api.whatsapp.com/send?text=');
    assert.ok(qr.body.includes('function normalizarUrlSistema('), 'Deve normalizar a URL raiz do sistema');
    assert.ok(qr.body.includes('function abrirWhatsApp('), 'Deve validar se a URL ja esta pronta antes de abrir o WhatsApp');

    const scriptMatch = qr.body.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'Pagina /qrcode deve conter bloco <script>');
    assert.doesNotThrow(() => new Function(scriptMatch[1]), 'Script inline de /qrcode deve compilar sem SyntaxError');
  });
});
