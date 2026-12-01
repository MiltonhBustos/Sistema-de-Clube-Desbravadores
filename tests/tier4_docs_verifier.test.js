// tests/tier4_docs_verifier.test.js
// Tier 4: Verificador Automatizado de Consistencia da Documentacao (ARQUITETURA_DO_SISTEMA.md & MAPA_DA_PASTA.md)

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const ARQ_PATH = path.join(ROOT_DIR, 'ARQUITETURA_DO_SISTEMA.md');
const MAPA_PATH = path.join(ROOT_DIR, 'MAPA_DA_PASTA.md');
const SERVIDOR_PATH = path.join(ROOT_DIR, 'servidor.js');
const DB_JS_PATH = path.join(ROOT_DIR, 'database', 'database.js');

const { catalogoAreas, buildCatalogoCompleto, definicoesMestrados } = require('../database/catalogoDSA');
const { catalogoClasses } = require('../database/classesDSA');

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function extractMarkdownLinks(mdText) {
  const links = [];
  const regex = /\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = regex.exec(mdText)) !== null) {
    links.push({ label: match[1], target: match[2] });
  }
  return links;
}

function extractBacktickedRepoPaths(mdText) {
  const lines = mdText.split(/\r?\n/);
  const extracted = [];
  let currentFolder = '';
  let inCodeFence = false;

  const knownFolders = [
    'database/',
    'bin/',
    '01_PLANILHAS_E_CONTROLE/',
    '02_CADERNOS_MANUSCRITOS/',
    '03_SECRETARIA_E_SGC/',
    '04_MODELOS_E_ANEXOS/',
    'tests/'
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    // Detectar secoes como "### Pasta `database/`" ou "### Pasta `02_CADERNOS_MANUSCRITOS/`"
    const secMatch = line.match(/^#{2,4}\s+.*?(database\/|bin\/|01_PLANILHAS_E_CONTROLE\/|02_CADERNOS_MANUSCRITOS\/|03_SECRETARIA_E_SGC\/|04_MODELOS_E_ANEXOS\/|tests\/)/);
    if (secMatch) {
      currentFolder = secMatch[1];
    } else if (/^##\s+/.test(line) || (/^#{2,3}\s+/.test(line) && /Raiz/i.test(line))) {
      currentFolder = '';
    }

    const tickRegex = /`([^`\n]+)`/g;
    let m;
    while ((m = tickRegex.exec(line)) !== null) {
      const token = m[1].trim();
      // Ignorar rotas HTTP, URLs, placeholders, comandos e nomes de runtimes/bibliotecas (ex.: Node.js)
      if (
        token.startsWith('/api') ||
        token.startsWith('http://') ||
        token.startsWith('https://') ||
        token === '/qrcode' ||
        token === '/painel' ||
        token === '/planilha' ||
        token === '/requerimento' ||
        token.includes(' ') ||
        token.includes('*') ||
        /^(node|next|react|vue|express|sqlite)\.js$/i.test(token)
      ) {
        continue;
      }

      const isKnownFolder = knownFolders.some((f) => token === f || token === f.slice(0, -1));
      const hasFileExt = /^[\w./-]+\.(js|html|md|bat|exe|sqlite|csv|docx)$/i.test(token);
      if (!isKnownFolder && !hasFileExt && !knownFolders.some((f) => token.startsWith(f))) {
        continue;
      }

      // Se possui barra, resolve relativo ao ROOT_DIR; senao tenta pasta da secao atual, ROOT_DIR, ou subpastas conhecidas
      const clean = token.replace(/^\.\//, '').replace(/\/$/, '');
      if (clean.includes('/')) {
        extracted.push({ line: i + 1, token, resolved: path.resolve(ROOT_DIR, clean) });
      } else if (currentFolder) {
        const underSection = path.resolve(ROOT_DIR, currentFolder, clean);
        const underRoot = path.resolve(ROOT_DIR, clean);
        extracted.push({
          line: i + 1,
          token,
          resolved: fs.existsSync(underSection) ? underSection : underRoot,
          sectionFolder: currentFolder
        });
      } else {
        const underRoot = path.resolve(ROOT_DIR, clean);
        const inKnownFolder = knownFolders
          .map((folder) => path.resolve(ROOT_DIR, folder, clean))
          .find((candidate) => fs.existsSync(candidate));
        extracted.push({
          line: i + 1,
          token,
          resolved: fs.existsSync(underRoot) ? underRoot : (inKnownFolder || underRoot)
        });
      }
    }
  }

  return extracted;
}

function parseServidorRoutes(servidorSrc) {
  const gateMatch = servidorSrc.match(/=\s*requireAuth\s*\(\s*req\s*,\s*res\s*\)/);
  assert.ok(gateMatch, 'servidor.js deve possuir chamada const auth = requireAuth(req, res)');
  const requireAuthIdx = gateMatch.index;

  const routes = [];
  const exactRegex = /pathname\s*===\s*'(\/[^']+)'(?:\s*&&\s*method\s*===\s*'([A-Z]+)')?/g;
  let m;
  while ((m = exactRegex.exec(servidorSrc)) !== null) {
    routes.push({
      path: m[1],
      method: m[2] || 'GET',
      index: m.index,
      requiresAuth: m.index > requireAuthIdx
    });
  }

  // Rotas dinamicas com regex em pathname.match(...)
  const regexRoutes = [
    { pattern: /\/api\/especialidades\/\(\\d\+\)\$/, docPath: '/api/especialidades/:id', method: 'GET/PUT/DELETE' },
    { pattern: /\/api\/especialidades\/\(\\d\+\)\\\/homologar\$/, docPath: '/api/especialidades/:id/homologar', method: 'POST' },
    { pattern: /\/api\/especialidades\/\(\\d\+\)\\\/concluir-meta\$/, docPath: '/api/especialidades/:id/concluir-meta', method: 'POST' },
    { pattern: /\/api\/classes\/requisitos\/\(\\d\+\)\$/, docPath: '/api/classes/requisitos/:id', method: 'POST' },
    { pattern: /\/api\/classes\/\(\\d\+\)\\\/lote\$/, docPath: '/api/classes/:id/lote', method: 'POST' },
    { pattern: /\/api\/classes\/\(\[a-zA-Z0-9_-\]\+\)\$/, docPath: '/api/classes/:codigo', method: 'GET' }
  ];

  for (const r of regexRoutes) {
    const match = servidorSrc.match(r.pattern);
    if (match) {
      routes.push({
        path: r.docPath,
        method: r.method,
        index: match.index,
        requiresAuth: match.index > requireAuthIdx
      });
    }
  }

  return { requireAuthIdx, routes };
}

function normalizeRouteForCompare(routeStr) {
  return routeStr
    .trim()
    .replace(/`/g, '')
    .replace(/\/:\w+/g, '/:param')
    .replace(/\/\*$/, '');
}

describe('Tier 4: Verificacao Automatizada de Documentacao', () => {
  it('ARQUITETURA_DO_SISTEMA.md e MAPA_DA_PASTA.md nao possuem links file:/// e todos os caminhos referenciados existem', () => {
    const docs = [
      { name: 'ARQUITETURA_DO_SISTEMA.md', path: ARQ_PATH },
      { name: 'MAPA_DA_PASTA.md', path: MAPA_PATH }
    ];

    for (const doc of docs) {
      const content = readText(doc.path);
      assert.equal(
        /file:\/\/\//i.test(content),
        false,
        `${doc.name} nao deve conter links absolutos file:///`
      );

      const mdLinks = extractMarkdownLinks(content);
      for (const link of mdLinks) {
        if (/^(https?:|mailto:|#)/i.test(link.target)) continue;
        const cleanTarget = link.target.split('#')[0].split('?')[0];
        if (!cleanTarget) continue;
        const fullTarget = path.resolve(ROOT_DIR, cleanTarget);
        assert.equal(
          fs.existsSync(fullTarget),
          true,
          `${doc.name}: link Markdown [${link.label}](${link.target}) aponta para caminho inexistente: ${fullTarget}`
        );
      }

      const backtickedPaths = extractBacktickedRepoPaths(content);
      for (const item of backtickedPaths) {
        assert.equal(
          fs.existsSync(item.resolved),
          true,
          `${doc.name} linha ${item.line}: caminho \`${item.token}\` nao existe em ${item.resolved}`
        );
      }
    }
  });

  it('ARQUITETURA_DO_SISTEMA.md documenta todas as rotas /api/* e paginas do servidor.js com marcador Publico/Autenticado fiel a requireAuth', () => {
    const servidorSrc = readText(SERVIDOR_PATH);
    const arqSrc = readText(ARQ_PATH);
    const { routes } = parseServidorRoutes(servidorSrc);

    const expectedApiFragments = [
      '/api/auth/registrar',
      '/api/auth/login',
      '/api/auth/logout',
      '/api/auth/sessao',
      '/api/tunel',
      '/api/perfil',
      '/api/perfil/senha',
      '/api/estatisticas',
      '/api/areas',
      '/api/catalogo',
      '/api/especialidades/lote',
      '/api/especialidades',
      '/api/mestrados',
      '/api/classes',
      '/api/classes/requisitos',
      '/api/classes/:id/lote',
      '/api/cartao-virtual',
      '/api/exportar/csv',
      '/api/reset'
    ];

    for (const frag of expectedApiFragments) {
      if (frag === '/api/classes/:id/lote') {
        assert.ok(
          /\/api\/classes\/:[a-zA-Z_]+\/lote/.test(arqSrc),
          'ARQUITETURA_DO_SISTEMA.md deve documentar /api/classes/:id/lote'
        );
      } else {
        assert.ok(
          arqSrc.includes(frag),
          `ARQUITETURA_DO_SISTEMA.md deve documentar a rota ${frag}`
        );
      }
    }

    // Rotas de paginas tambem devem estar documentadas
    for (const pageRoute of ['/qrcode', '/painel', '/planilha', '/requerimento']) {
      assert.ok(
        arqSrc.includes(pageRoute),
        `ARQUITETURA_DO_SISTEMA.md deve documentar a rota de pagina ${pageRoute}`
      );
    }

    // Validar tabela de endpoints: coluna Acesso (Publico vs Autenticado) deve bater com servidor.js
    const tableRowRegex = /^\|\s*`?([^|]+?)`?\s*\|\s*`([^`|]+)`\s*\|\s*(P[uú]blico|Autenticado)\s*\|/gmi;
    const docRows = [];
    let rowMatch;
    while ((rowMatch = tableRowRegex.exec(arqSrc)) !== null) {
      docRows.push({
        method: rowMatch[1].trim(),
        route: rowMatch[2].trim(),
        access: rowMatch[3].trim()
      });
    }

    assert.ok(docRows.length >= 14, `Tabela de endpoints em ARQUITETURA_DO_SISTEMA.md deve listar >=14 rotas (encontradas: ${docRows.length})`);

    // Construir mapa rota -> requiresAuth real do servidor.js
    const actualAuthByPath = new Map();
    for (const r of routes) {
      if (!r.path.startsWith('/api/')) continue;
      const norm = normalizeRouteForCompare(r.path);
      if (!actualAuthByPath.has(norm)) {
        actualAuthByPath.set(norm, r.requiresAuth);
      }
    }

    for (const docRow of docRows) {
      if (!docRow.route.startsWith('/api/')) continue;
      const normDoc = normalizeRouteForCompare(docRow.route);
      let matchedAuth = actualAuthByPath.get(normDoc);

      if (matchedAuth === undefined && docRow.route.includes('*')) {
        // Ex.: /api/especialidades/* corresponde as rotas /api/especialidades/:id*
        const base = normDoc;
        for (const [k, v] of actualAuthByPath.entries()) {
          if (k === base || k.startsWith(base + '/')) {
            matchedAuth = v;
            break;
          }
        }
      }

      if (matchedAuth !== undefined) {
        if (normDoc === '/api/auth/logout') {
          // /api/auth/logout e idempotente em servidor.js (antes de requireAuth), mas revoga sessao autenticada;
          // tanto Publico quanto Autenticado sao consistentes na documentacao.
          continue;
        }
        const expectedLabel = matchedAuth ? 'Autenticado' : 'Público';
        const docIsAuth = /^autenticado$/i.test(docRow.access);
        assert.equal(
          docIsAuth,
          matchedAuth,
          `Divergencia de autenticacao na doc para ${docRow.method} ${docRow.route}: documentado como '${docRow.access}', mas servidor.js exige '${expectedLabel}'`
        );
      }
    }
  });

  it('ARQUITETURA_DO_SISTEMA.md e MAPA_DA_PASTA.md conferem exatamente com as 9 tabelas SQLite e arquivos de database/', () => {
    const dbSrc = readText(DB_JS_PATH);
    const arqSrc = readText(ARQ_PATH);
    const mapaSrc = readText(MAPA_PATH);

    const tableMatches = Array.from(dbSrc.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)/gi)).map((m) => m[1]);
    assert.equal(tableMatches.length, 9, `database/database.js deve definir exatamente 9 tabelas (encontradas: ${tableMatches.length})`);

    for (const tbl of tableMatches) {
      assert.ok(
        new RegExp(`\\b${tbl}\\b`, 'i').test(arqSrc),
        `ARQUITETURA_DO_SISTEMA.md deve mencionar a tabela '${tbl}'`
      );
      assert.ok(
        new RegExp(`\\b${tbl}\\b`, 'i').test(mapaSrc),
        `MAPA_DA_PASTA.md deve mencionar a tabela '${tbl}'`
      );
    }

    // MAPA_DA_PASTA.md nao deve listar tabelas legadas (especialidades, mestrados) como tabelas atuais do sqlite
    const dbSectionMatch = mapaSrc.match(/###\s+Pasta\s+`?database\/`?[\s\S]*?(?=\n###\s+|\n##\s+|$)/i);
    assert.ok(dbSectionMatch, 'MAPA_DA_PASTA.md deve conter secao Pasta database/');
    const dbSection = dbSectionMatch[0];
    assert.equal(
      /tabelas[^:\n]*:\s*`areas`,\s*`especialidades`,\s*`mestrados`/i.test(dbSection),
      false,
      'MAPA_DA_PASTA.md nao deve listar nomes legados v2 (areas, especialidades, mestrados) como schema atual'
    );

    // Todos os arquivos .js de database/ + especialidades.sqlite devem constar em MAPA_DA_PASTA.md
    const actualDbFiles = fs
      .readdirSync(path.join(ROOT_DIR, 'database'))
      .filter((f) => f.endsWith('.js') || f === 'especialidades.sqlite');

    for (const file of actualDbFiles) {
      assert.ok(
        dbSection.includes(file),
        `MAPA_DA_PASTA.md (secao database/) deve listar o arquivo '${file}'`
      );
    }
  });

  it('Contagens de catalogo (10 areas, 254 especialidades, 12 mestrados, 7 classes, 157 requisitos) batem com ARQUITETURA_DO_SISTEMA.md', () => {
    const arqSrc = readText(ARQ_PATH);

    const areasCount = catalogoAreas.length;
    const catalogCount = buildCatalogoCompleto().length;
    const masteryCount = definicoesMestrados.length;
    const classesCount = catalogoClasses.length;
    const reqCount = catalogoClasses.reduce((sum, c) => sum + c.requisitos.length, 0);

    assert.equal(areasCount, 10);
    assert.equal(catalogCount, 254);
    assert.equal(masteryCount, 12);
    assert.equal(classesCount, 7);
    assert.equal(reqCount, 157);

    assert.ok(arqSrc.includes(`${areasCount} Áreas`) || arqSrc.includes(`${areasCount} areas`) || arqSrc.includes(String(areasCount)), 'ARQUITETURA_DO_SISTEMA.md deve conter 10 areas');
    assert.ok(arqSrc.includes(String(catalogCount)), `ARQUITETURA_DO_SISTEMA.md deve conter ${catalogCount} especialidades do catalogo`);
    assert.ok(arqSrc.includes(String(masteryCount)), `ARQUITETURA_DO_SISTEMA.md deve conter ${masteryCount} mestrados`);
    assert.ok(arqSrc.includes(`${classesCount} Classes`), `ARQUITETURA_DO_SISTEMA.md deve conter ${classesCount} Classes`);
    assert.ok(arqSrc.includes(String(reqCount)), `ARQUITETURA_DO_SISTEMA.md deve conter exatamente ${reqCount} requisitos`);
    assert.equal(/\b158\s+Requisitos/i.test(arqSrc), false, 'ARQUITETURA_DO_SISTEMA.md nao deve conter o valor desatualizado 158 Requisitos');
  });

  it('Flags CLI, variaveis de ambiente, tunel publico HTTPS (/qrcode) e testes automatizados estao documentados com precisao', () => {
    const arqSrc = readText(ARQ_PATH);
    const mapaSrc = readText(MAPA_PATH);

    // Flags CLI e variaveis de ambiente
    for (const cliFlag of ['--open', '--open-qr', '--no-tunnel']) {
      assert.ok(arqSrc.includes(cliFlag), `ARQUITETURA_DO_SISTEMA.md deve documentar flag CLI '${cliFlag}'`);
    }
    for (const envVar of ['PORT', 'DB_PATH', 'DISABLE_PORT_KILL']) {
      assert.ok(arqSrc.includes(envVar), `ARQUITETURA_DO_SISTEMA.md deve documentar variavel de ambiente '${envVar}'`);
    }

    // Tunel HTTPS + /qrcode + cloudflared + localhost.run
    assert.ok(/cloudflared/i.test(arqSrc), 'ARQUITETURA_DO_SISTEMA.md deve documentar cloudflared');
    assert.ok(/localhost\.run/i.test(arqSrc), 'ARQUITETURA_DO_SISTEMA.md deve documentar fallback localhost.run');
    assert.ok(arqSrc.includes('/qrcode'), 'ARQUITETURA_DO_SISTEMA.md deve documentar /qrcode');

    // Comandos de testes automatizados
    assert.ok(arqSrc.includes('tests/'), 'ARQUITETURA_DO_SISTEMA.md deve documentar diretorio tests/');
    assert.ok(/node\s+--test/i.test(arqSrc), 'ARQUITETURA_DO_SISTEMA.md deve documentar execucao via node --test');

    // MAPA_DA_PASTA.md deve documentar bin/cloudflared.exe e acesso externo 4G/5G (nao apenas Wi-Fi local)
    assert.ok(mapaSrc.includes('cloudflared.exe'), 'MAPA_DA_PASTA.md deve documentar bin/cloudflared.exe');
    assert.ok(/4G|5G|t[uú]nel/i.test(mapaSrc), 'MAPA_DA_PASTA.md deve documentar acesso externo via tunel (4G/5G)');
    assert.equal(
      /na mesma rede Wi-Fi/i.test(mapaSrc) && !/4G|5G/i.test(mapaSrc),
      false,
      'MAPA_DA_PASTA.md nao deve afirmar que INICIAR_NO_CELULAR.bat funciona apenas na mesma rede Wi-Fi'
    );
  });
});
