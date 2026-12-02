'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  ROOT_DIR,
  startTestServer,
  snapshotLiveDb,
  assertLiveDbUnchanged
} = require('./helpers/test_env');

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu;

describe('Tier 1 — Area 6: Documentation Presence/Consistency, Zero-Emoji & HTML Parity', () => {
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

  it('T1-DOC-01: required documentation files exist and are non-empty', () => {
    const requiredDocs = [
      'ARQUITETURA_DO_SISTEMA.md',
      'MAPA_DA_PASTA.md',
      '01_PLANILHAS_E_CONTROLE/CONTROLE_DE_ESPECIALIDADES.md',
      '03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.md'
    ];
    for (const rel of requiredDocs) {
      const full = path.join(ROOT_DIR, rel);
      assert.ok(fs.existsSync(full), `Missing documentation file: ${rel}`);
      const stat = fs.statSync(full);
      assert.ok(stat.size > 0, `Documentation file is empty: ${rel}`);
    }
  });

  it('T1-DOC-02: ARQUITETURA_DO_SISTEMA.md and MAPA_DA_PASTA.md accurately reflect v3.0 architecture and 157 requirements', () => {
    const arq = fs.readFileSync(path.join(ROOT_DIR, 'ARQUITETURA_DO_SISTEMA.md'), 'utf8');
    const mapa = fs.readFileSync(path.join(ROOT_DIR, 'MAPA_DA_PASTA.md'), 'utf8');
    const combined = `${arq}\n${mapa}`;

    const requiredTerms = [
      'servidor.js',
      'database/database.js',
      'database/auth.js',
      'database/catalogoDSA.js',
      'database/classesDSA.js',
      'database/seedData.js',
      'INICIAR_SISTEMA.bat',
      'INICIAR_NO_CELULAR.bat',
      '/api/tunel',
      '/qrcode',
      'cloudflared',
      '157',
      'usuario_especialidades',
      'usuario_classes',
      'usuario_requisitos',
      'sessoes'
    ];

    for (const term of requiredTerms) {
      assert.ok(
        combined.includes(term),
        `Expected v3.0 term '${term}' in ARQUITETURA_DO_SISTEMA.md / MAPA_DA_PASTA.md`
      );
    }

    assert.ok(
      !/158\s+Requisitos/i.test(combined),
      'Stale "158 Requisitos" count must not appear in documentation (actual count is 157)'
    );
  });

  it('T1-DOC-03: zero emojis across all JS source files and main SPA HTML files', () => {
    const filesToScan = [
      'servidor.js',
      'database/auth.js',
      'database/database.js',
      'database/catalogoDSA.js',
      'database/classesDSA.js',
      'database/seedData.js',
      'index.html',
      'PAINEL_VISUAL.html'
    ];

    for (const rel of filesToScan) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      const matches = content.match(EMOJI_REGEX) || [];
      assert.equal(matches.length, 0, `Found emoji(s) ${JSON.stringify(matches)} in ${rel}`);
    }
  });

  it('T1-DOC-04: zero emojis and mobile viewport meta in auxiliary HTML files and live /qrcode page', async () => {
    const auxHtmls = [
      '01_PLANILHAS_E_CONTROLE/PLANILHA_ESPECIALIDADES.html',
      '03_SECRETARIA_E_SGC/REQUERIMENTO_SECRETARIA_SGC.html'
    ];

    for (const rel of auxHtmls) {
      const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      const matches = content.match(EMOJI_REGEX) || [];
      assert.equal(matches.length, 0, `Found emoji(s) ${JSON.stringify(matches)} in ${rel}`);
      assert.match(content, /<meta\s+name="viewport"/i, `Missing viewport meta in ${rel}`);
    }

    const client = srv.createClient();
    const qrRes = await client.get('/qrcode');
    assert.equal(qrRes.status, 200);
    const qrMatches = qrRes.rawText.match(EMOJI_REGEX) || [];
    assert.equal(qrMatches.length, 0, `Found emoji(s) ${JSON.stringify(qrMatches)} in GET /qrcode`);
    assert.match(qrRes.rawText, /<meta\s+name="viewport"/i, 'Missing viewport meta in GET /qrcode');
  });

  it('T1-DOC-05: index.html and PAINEL_VISUAL.html exist and are byte-for-byte identical', () => {
    const indexBuf = fs.readFileSync(path.join(ROOT_DIR, 'index.html'));
    const painelBuf = fs.readFileSync(path.join(ROOT_DIR, 'PAINEL_VISUAL.html'));
    assert.equal(
      Buffer.compare(indexBuf, painelBuf),
      0,
      'index.html and PAINEL_VISUAL.html must be byte-for-byte identical'
    );
  });
});
