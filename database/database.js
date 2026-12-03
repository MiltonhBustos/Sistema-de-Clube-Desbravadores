// database/database.js
// Camada de Acesso a Dados (DAO) Multiusuário com Isolamento por Desbravador (SQLite Nativo Node.js 24)

const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const { especialidadesFaixa, especialidadesMetas } = require('./seedData');
const { catalogoAreas, buildCatalogoCompleto, definicoesMestrados, resolverEmblemaUrl } = require('./catalogoDSA');
const { catalogoClasses } = require('./classesDSA');
const { hashPassword, verifyPassword, generateSessionToken, hashSessionToken } = require('./auth');

class DomainError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'DomainError';
    this.statusCode = statusCode;
    this.expose = true;
  }
}

const VALID_DIFICULDADES = ['Fácil', 'Médio', 'Difícil'];
const VALID_TIPOS = ['faixa', 'meta'];
const VALID_TIPOS_CLASSE = ['regular', 'avancada'];
const SAFE_DOCX_REGEX = /^02_CADERNOS_MANUSCRITOS\/[A-Za-z0-9_.-]+\.docx$/;
const DUMMY_PWD_RECORD = hashPassword('dummy-timing-shield-2026');

function assertPlainObject(val, msg = 'Dados inválidos.') {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    throw new DomainError(400, msg);
  }
}

function parseRequiredString(val, label, minLen, maxLen) {
  if (typeof val !== 'string') {
    throw new DomainError(400, `${label} deve ser um texto válido.`);
  }
  const trimmed = val.trim();
  if (trimmed.length < minLen) {
    throw new DomainError(400, `${label} deve ter pelo menos ${minLen} caractere(s).`);
  }
  if (trimmed.length > maxLen) {
    throw new DomainError(400, `${label} excede o limite máximo de ${maxLen} caracteres.`);
  }
  return trimmed;
}

function parseOptionalString(val, label, maxLen, defaultVal = null) {
  if (val === undefined || val === null) return defaultVal;
  if (typeof val !== 'string') {
    throw new DomainError(400, `${label} deve ser um texto válido.`);
  }
  const trimmed = val.trim();
  if (trimmed === '') return defaultVal;
  if (trimmed.length > maxLen) {
    throw new DomainError(400, `${label} excede o limite máximo de ${maxLen} caracteres.`);
  }
  return trimmed;
}

function parseOptionalDate(val, label) {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') {
    throw new DomainError(400, `${label} deve estar no formato AAAA-MM-DD.`);
  }
  const trimmed = val.trim();
  if (trimmed === '') return null;
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    throw new DomainError(400, `${label} deve estar no formato AAAA-MM-DD.`);
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2100) {
    throw new DomainError(400, `${label} possui ano fora do intervalo permitido (1900-2100).`);
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    throw new DomainError(400, `${label} não é uma data válida no calendário.`);
  }
  return trimmed;
}

function parseOptionalBooleanFlag(val, label, defaultBool) {
  if (val === undefined) return defaultBool ? 1 : 0;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === 0 || val === 1) return val;
  throw new DomainError(400, `${label} deve ser booleano.`);
}

function parsePositiveInt(val, label) {
  let n;
  if (typeof val === 'number') {
    n = val;
  } else if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
    n = Number(val.trim());
  } else {
    throw new DomainError(400, `${label} inválido(a).`);
  }
  if (!Number.isInteger(n) || n <= 0) {
    throw new DomainError(400, `${label} inválido(a).`);
  }
  return n;
}

function parseArquivoDocx(val) {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') {
    throw new DomainError(400, 'Caminho do caderno .docx inválido.');
  }
  const trimmed = val.trim();
  if (trimmed === '') return null;
  if (trimmed.includes('..') || !SAFE_DOCX_REGEX.test(trimmed)) {
    throw new DomainError(400, 'Caminho de arquivo .docx não permitido. Use 02_CADERNOS_MANUSCRITOS/<nome>.docx.');
  }
  return trimmed;
}

let dbInstance = null;
let currentDbPath = null;

function resolveDbPath() {
  return process.env.DB_PATH || path.join(__dirname, 'especialidades.sqlite');
}

function getDb() {
  const targetPath = resolveDbPath();
  if (dbInstance && currentDbPath !== targetPath) {
    closeDb();
  }
  if (!dbInstance) {
    if (targetPath !== ':memory:') {
      const dir = path.dirname(targetPath);
      if (dir && !fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    dbInstance = new DatabaseSync(targetPath);
    currentDbPath = targetPath;
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    if (targetPath !== ':memory:') {
      dbInstance.exec('PRAGMA journal_mode = WAL;');
    }
    initSchema(dbInstance);
  }
  return dbInstance;
}

function closeDb() {
  if (!dbInstance) return;
  try {
    if (currentDbPath && currentDbPath !== ':memory:') {
      try {
        dbInstance.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch (e) {
        // Ignore busy/readonly checkpoint error; still close handle
      }
    }
    dbInstance.close();
  } finally {
    dbInstance = null;
    currentDbPath = null;
  }
}

function tableExists(db, tableName) {
  const row = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(tableName);
  return Boolean(row);
}

function initSchema(db = getDb()) {
  // Detectar esquema legado (v2 monousuário sem tabela 'usuarios') e migrar de forma limpa para v3 multiusuário
  const hasUsuarios = tableExists(db, 'usuarios');
  const hasLegacyEsp = tableExists(db, 'especialidades');

  if (!hasUsuarios && hasLegacyEsp) {
    console.log('[DATABASE] Atualizando banco v2 para arquitetura multiusuario v3...');
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('DROP TABLE IF EXISTS especialidades;');
    db.exec('DROP TABLE IF EXISTS mestrados;');
    db.exec('DROP TABLE IF EXISTS areas;');
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // 1. Tabela de Usuários (Desbravadores com credenciais isoladas)
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL COLLATE NOCASE,
      nome_completo TEXT NOT NULL,
      clube TEXT NOT NULL DEFAULT 'Clube de Desbravadores',
      unidade TEXT DEFAULT '',
      cargo TEXT DEFAULT 'Desbravador',
      data_nascimento TEXT,
      codigo_sgc TEXT,
      senha_hash TEXT NOT NULL,
      senha_salt TEXT NOT NULL,
      criado_em TEXT DEFAULT (datetime('now', 'localtime')),
      atualizado_em TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // 2. Tabela de Sessões Autenticadas
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessoes (
      token TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      criado_em TEXT DEFAULT (datetime('now', 'localtime')),
      expira_em TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id);
  `);

  // Migração v1: limpar sessões legadas em texto puro para uso exclusivo de digest SHA-256
  const verRow = db.prepare('PRAGMA user_version').get();
  const schemaVer = verRow ? Number(verRow.user_version) : 0;
  if (schemaVer < 1) {
    db.exec('DELETE FROM sessoes;');
    db.exec('PRAGMA user_version = 1;');
  }

  // 3. Tabela Oficial de Áreas da DSA (10 Áreas Oficiais)
  db.exec(`
    CREATE TABLE IF NOT EXISTS areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT UNIQUE NOT NULL,
      nome TEXT UNIQUE NOT NULL,
      cor TEXT NOT NULL,
      icone TEXT NOT NULL
    );
  `);

  // 4. Catálogo Oficial de Especialidades do Clube / DSA (com Áreas e Divisões)
  db.exec(`
    CREATE TABLE IF NOT EXISTS catalogo_especialidades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_dsa TEXT NOT NULL,
      nome TEXT NOT NULL,
      area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
      divisao TEXT NOT NULL DEFAULT 'Geral',
      dificuldade TEXT NOT NULL DEFAULT 'Médio' CHECK(dificuldade IN ('Fácil', 'Médio', 'Difícil')),
      UNIQUE(nome, area_id)
    );
    CREATE INDEX IF NOT EXISTS idx_catalogo_nome ON catalogo_especialidades(nome COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_catalogo_area_div ON catalogo_especialidades(area_id, divisao);
  `);

  // 5. Repertório Individual de Especialidades por Desbravador (Estritamente Isolado por usuario_id)
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuario_especialidades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      catalogo_id INTEGER REFERENCES catalogo_especialidades(id) ON DELETE SET NULL,
      nome TEXT NOT NULL,
      area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
      codigo_dsa TEXT,
      dificuldade TEXT NOT NULL CHECK(dificuldade IN ('Fácil', 'Médio', 'Difícil')),
      tipo TEXT NOT NULL CHECK(tipo IN ('faixa', 'meta')),
      na_faixa INTEGER NOT NULL DEFAULT 0,
      no_sgc INTEGER NOT NULL DEFAULT 0,
      data_conclusao TEXT,
      instrutor TEXT,
      arquivo_docx TEXT,
      observacoes TEXT,
      criado_em TEXT DEFAULT (datetime('now', 'localtime')),
      atualizado_em TEXT DEFAULT (datetime('now', 'localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_uesp_usuario_tipo ON usuario_especialidades(usuario_id, tipo);
    CREATE INDEX IF NOT EXISTS idx_uesp_usuario_nome ON usuario_especialidades(usuario_id, nome COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS idx_uesp_usuario_sgc ON usuario_especialidades(usuario_id, no_sgc);
  `);

  // 6. Currículo Oficial de Classes da DSA
  db.exec(`
    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT UNIQUE NOT NULL,
      nome TEXT NOT NULL,
      nome_avancada TEXT NOT NULL,
      idade_minima INTEGER NOT NULL,
      cor TEXT NOT NULL,
      ordem INTEGER NOT NULL,
      descricao TEXT NOT NULL
    );
  `);

  // 7. Requisitos Oficiais de cada Classe (Regular e Avançada)
  db.exec(`
    CREATE TABLE IF NOT EXISTS classe_requisitos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      categoria TEXT NOT NULL,
      tipo_classe TEXT NOT NULL DEFAULT 'regular' CHECK(tipo_classe IN ('regular', 'avancada')),
      codigo_req TEXT NOT NULL,
      descricao TEXT NOT NULL,
      ordem INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_creq_classe ON classe_requisitos(classe_id, ordem);
  `);

  // 8. Investidura de Classes por Usuário (Cartão Virtual)
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuario_classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      investido_regular INTEGER NOT NULL DEFAULT 0,
      data_investidura_regular TEXT,
      investido_avancada INTEGER NOT NULL DEFAULT 0,
      data_investidura_avancada TEXT,
      instrutor_avaliador TEXT,
      UNIQUE(usuario_id, classe_id)
    );
  `);

  // 9. Progresso de Requisitos do Cartão Virtual por Usuário
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuario_requisitos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      requisito_id INTEGER NOT NULL REFERENCES classe_requisitos(id) ON DELETE CASCADE,
      concluido INTEGER NOT NULL DEFAULT 0,
      data_conclusao TEXT,
      assinatura TEXT,
      observacao TEXT,
      UNIQUE(usuario_id, requisito_id)
    );
    CREATE INDEX IF NOT EXISTS idx_ureq_usuario ON usuario_requisitos(usuario_id, concluido);
  `);

  seedCatalogsAndDefaultUser(db);
}

function seedCatalogsAndDefaultUser(db) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. Garantir as 10 Áreas Oficiais da DSA
    const insertArea = db.prepare('INSERT OR IGNORE INTO areas (codigo, nome, cor, icone) VALUES (?, ?, ?, ?)');
    for (const a of catalogoAreas) {
      insertArea.run(a.codigo, a.nome, a.cor, a.icone);
    }

    const areaRows = db.prepare('SELECT id, nome FROM areas').all();
    const areaMap = {};
    for (const r of areaRows) {
      areaMap[r.nome] = r.id;
    }

    // 2. Garantir o Catálogo Completo de Especialidades do Clube (DSA)
    const catalogoCompleto = buildCatalogoCompleto();
    const insertCat = db.prepare(`
      INSERT OR IGNORE INTO catalogo_especialidades (codigo_dsa, nome, area_id, divisao, dificuldade)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const item of catalogoCompleto) {
      const areaId = areaMap[item.area];
      if (areaId) {
        insertCat.run(item.codigo_dsa, item.nome, areaId, item.divisao, item.dificuldade);
      }
    }

    // 3. Garantir as Classes e Requisitos Oficiais da DSA
    const classesCount = db.prepare('SELECT COUNT(*) as total FROM classes').get().total;
    if (classesCount === 0) {
      const insertClasse = db.prepare(`
        INSERT INTO classes (codigo, nome, nome_avancada, idade_minima, cor, ordem, descricao)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const insertReq = db.prepare(`
        INSERT INTO classe_requisitos (classe_id, categoria, tipo_classe, codigo_req, descricao, ordem)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const c of catalogoClasses) {
        const info = insertClasse.run(c.codigo, c.nome, c.nome_avancada, c.idade_minima, c.cor, c.ordem, c.descricao);
        const classeId = info.lastInsertRowid;
        c.requisitos.forEach((req, idx) => {
          insertReq.run(classeId, req.categoria, req.tipo_classe, req.codigo_req, req.descricao, idx + 1);
        });
      }
    }

    // 4. Garantir a Conta Oficial de Milton com seus 80 na Faixa + 5 Metas
    const miltonUser = db.prepare("SELECT id FROM usuarios WHERE username = 'milton'").get();
    if (!miltonUser) {
      const { salt, hash } = hashPassword('123456');
      const userInfo = db.prepare(`
        INSERT INTO usuarios (username, nome_completo, clube, unidade, cargo, senha_hash, senha_salt)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        'milton',
        'Milton',
        'Clube de Desbravadores',
        'Diretoria / Liderança',
        'Desbravador',
        hash,
        salt
      );
      const miltonId = userInfo.lastInsertRowid;
      seedEspecialidadesMilton(db, miltonId, areaMap);
      seedClassesMilton(db, miltonId);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function seedEspecialidadesMilton(db, miltonId, areaMapParam = null) {
  let areaMap = areaMapParam;
  if (!areaMap) {
    areaMap = {};
    for (const r of db.prepare('SELECT id, nome FROM areas').all()) {
      areaMap[r.nome] = r.id;
    }
  }

  const findCat = db.prepare('SELECT id FROM catalogo_especialidades WHERE nome = ? COLLATE NOCASE AND area_id = ?');
  const insertEsp = db.prepare(`
    INSERT INTO usuario_especialidades (
      usuario_id, catalogo_id, nome, area_id, codigo_dsa, dificuldade, tipo, na_faixa, no_sgc, arquivo_docx, observacoes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of especialidadesFaixa) {
    const areaId = areaMap[item.area];
    const catRow = findCat.get(item.nome, areaId);
    insertEsp.run(
      miltonId,
      catRow ? catRow.id : null,
      item.nome,
      areaId,
      item.codigo_dsa || null,
      item.dificuldade,
      'faixa',
      1,
      item.no_sgc,
      null,
      item.obs || null
    );
  }

  for (const item of especialidadesMetas) {
    const areaId = areaMap[item.area];
    const catRow = findCat.get(item.nome, areaId);
    insertEsp.run(
      miltonId,
      catRow ? catRow.id : null,
      item.nome,
      areaId,
      item.codigo_dsa || null,
      item.dificuldade,
      'meta',
      0,
      0,
      item.arquivo_docx || null,
      item.obs || null
    );
  }
}

function seedClassesMilton(db, miltonId) {
  const codigosInvestidos = ['AMIGO', 'COMPANHEIRO', 'PESQUISADOR', 'PIONEIRO', 'EXCURSIONISTA', 'GUIA'];
  const getClasse = db.prepare('SELECT id FROM classes WHERE codigo = ?');
  const getReqs = db.prepare('SELECT id FROM classe_requisitos WHERE classe_id = ?');
  const upsertClasse = db.prepare(`
    INSERT INTO usuario_classes (
      usuario_id, classe_id, investido_regular, data_investidura_regular, investido_avancada, data_investidura_avancada, instrutor_avaliador
    ) VALUES (?, ?, 1, NULL, 1, NULL, 'Investidura Concluída')
    ON CONFLICT(usuario_id, classe_id) DO UPDATE SET
      investido_regular = 1,
      investido_avancada = 1,
      instrutor_avaliador = COALESCE(usuario_classes.instrutor_avaliador, 'Investidura Concluída')
  `);
  const upsertReq = db.prepare(`
    INSERT INTO usuario_requisitos (usuario_id, requisito_id, concluido, data_conclusao, assinatura)
    VALUES (?, ?, 1, NULL, 'Investidura Concluída')
    ON CONFLICT(usuario_id, requisito_id) DO UPDATE SET
      concluido = 1,
      assinatura = COALESCE(usuario_requisitos.assinatura, 'Investidura Concluída')
  `);

  for (const codigo of codigosInvestidos) {
    const classe = getClasse.get(codigo);
    if (!classe) continue;
    upsertClasse.run(miltonId, classe.id);
    const reqs = getReqs.all(classe.id);
    for (const r of reqs) {
      upsertReq.run(miltonId, r.id);
    }
  }
}

// ---------------------------------------------------------------------------
// AUTENTICAÇÃO E GESTÃO DE PERFIL (ISOLAMENTO DE CREDENCIAIS)
// ---------------------------------------------------------------------------

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    nome_completo: row.nome_completo,
    clube: row.clube,
    unidade: row.unidade || '',
    cargo: row.cargo || 'Desbravador',
    data_nascimento: row.data_nascimento || '',
    codigo_sgc: row.codigo_sgc || '',
    criado_em: row.criado_em
  };
}

function criarSessao(db, usuarioId) {
  // Limpar sessões expiradas
  db.prepare("DELETE FROM sessoes WHERE datetime(expira_em) <= datetime('now', 'localtime')").run();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  db.prepare(`
    INSERT INTO sessoes (token, usuario_id, expira_em)
    VALUES (?, ?, datetime('now', 'localtime', '+7 days'))
  `).run(tokenHash, usuarioId);
  return token;
}

function registrarUsuario(dados) {
  assertPlainObject(dados, 'Dados de cadastro inválidos.');
  const db = getDb();

  if (typeof dados.username !== 'string') {
    throw new DomainError(400, 'O login deve ter entre 3 e 30 caracteres (letras sem acento, números, ponto, traço ou sublinhado).');
  }
  const username = dados.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw new DomainError(400, 'O login deve ter entre 3 e 30 caracteres (letras sem acento, números, ponto, traço ou sublinhado).');
  }

  const nomeCompleto = parseRequiredString(dados.nome_completo, 'Nome completo', 2, 120);

  if (typeof dados.password !== 'string' || dados.password.length < 6 || dados.password.length > 128) {
    throw new DomainError(400, 'A senha deve ter entre 6 e 128 caracteres.');
  }
  const password = dados.password;

  const clube = parseOptionalString(dados.clube, 'Clube', 120, 'Clube de Desbravadores');
  const unidade = parseOptionalString(dados.unidade, 'Unidade', 80, '');
  const cargo = parseOptionalString(dados.cargo, 'Cargo', 80, 'Desbravador');
  const dataNascimento = parseOptionalDate(dados.data_nascimento, 'Data de nascimento');
  const codigoSgc = parseOptionalString(dados.codigo_sgc, 'Código SGC', 40, null);

  const existente = db.prepare('SELECT id FROM usuarios WHERE username = ? COLLATE NOCASE').get(username);
  if (existente) {
    throw new DomainError(400, 'Este nome de usuário já está em uso por outro desbravador.');
  }

  const { salt, hash } = hashPassword(password);
  const info = db.prepare(`
    INSERT INTO usuarios (username, nome_completo, clube, unidade, cargo, data_nascimento, codigo_sgc, senha_hash, senha_salt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    username,
    nomeCompleto,
    clube,
    unidade,
    cargo,
    dataNascimento,
    codigoSgc,
    hash,
    salt
  );

  const userRow = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(info.lastInsertRowid);
  const token = criarSessao(db, userRow.id);
  return { usuario: sanitizeUser(userRow), token };
}

function autenticarUsuario(usernameInput, passwordInput) {
  const db = getDb();
  if (typeof usernameInput !== 'string' || typeof passwordInput !== 'string') {
    return null;
  }
  const username = usernameInput.trim();
  if (!username || username.length > 64 || !passwordInput || passwordInput.length > 128) {
    return null;
  }

  const userRow = db.prepare('SELECT * FROM usuarios WHERE username = ? COLLATE NOCASE').get(username);
  if (!userRow) {
    // Executa derivacao scrypt equivalente para mitigar enumeracao de usuario por tempo de resposta
    verifyPassword(passwordInput, DUMMY_PWD_RECORD.hash, DUMMY_PWD_RECORD.salt);
    return null;
  }

  const valida = verifyPassword(passwordInput, userRow.senha_hash, userRow.senha_salt);
  if (!valida) return null;

  const token = criarSessao(db, userRow.id);
  return { usuario: sanitizeUser(userRow), token };
}

function obterUsuarioPorToken(token) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 256) return null;
  const tokenHash = hashSessionToken(trimmed);
  if (!tokenHash) return null;
  const db = getDb();
  const row = db.prepare(`
    SELECT u.*
    FROM sessoes s
    JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token = ? AND datetime(s.expira_em) > datetime('now', 'localtime')
  `).get(tokenHash);
  return sanitizeUser(row);
}

function encerrarSessao(token) {
  if (typeof token !== 'string') return;
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 256) return;
  const tokenHash = hashSessionToken(trimmed);
  if (!tokenHash) return;
  const db = getDb();
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(tokenHash);
}

function atualizarPerfilUsuario(usuarioId, dados) {
  assertPlainObject(dados, 'Dados de perfil inválidos.');
  const db = getDb();
  const atual = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuarioId);
  if (!atual) throw new DomainError(404, 'Usuário não encontrado.');

  const nomeCompleto = dados.nome_completo !== undefined
    ? parseRequiredString(dados.nome_completo, 'Nome completo', 2, 120)
    : atual.nome_completo;
  const clube = dados.clube !== undefined
    ? parseOptionalString(dados.clube, 'Clube', 120, '')
    : atual.clube;
  const unidade = dados.unidade !== undefined
    ? parseOptionalString(dados.unidade, 'Unidade', 80, '')
    : atual.unidade;
  const cargo = dados.cargo !== undefined
    ? parseOptionalString(dados.cargo, 'Cargo', 80, '')
    : atual.cargo;
  const dataNascimento = dados.data_nascimento !== undefined
    ? parseOptionalDate(dados.data_nascimento, 'Data de nascimento')
    : atual.data_nascimento;
  const codigoSgc = dados.codigo_sgc !== undefined
    ? parseOptionalString(dados.codigo_sgc, 'Código SGC', 40, null)
    : atual.codigo_sgc;

  db.prepare(`
    UPDATE usuarios
    SET
      nome_completo = ?,
      clube = ?,
      unidade = ?,
      cargo = ?,
      data_nascimento = ?,
      codigo_sgc = ?,
      atualizado_em = datetime('now', 'localtime')
    WHERE id = ?
  `).run(
    nomeCompleto,
    clube,
    unidade,
    cargo,
    dataNascimento,
    codigoSgc,
    usuarioId
  );

  return sanitizeUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuarioId));
}

function alterarSenhaUsuario(usuarioId, senhaAtual, novaSenha) {
  const db = getDb();
  const atual = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuarioId);
  if (!atual) throw new DomainError(404, 'Usuário não encontrado.');

  if (typeof senhaAtual !== 'string' || senhaAtual.length === 0 || senhaAtual.length > 128) {
    throw new DomainError(400, 'A senha atual informada está incorreta.');
  }
  if (!verifyPassword(senhaAtual, atual.senha_hash, atual.senha_salt)) {
    throw new DomainError(400, 'A senha atual informada está incorreta.');
  }
  if (typeof novaSenha !== 'string' || novaSenha.length < 6 || novaSenha.length > 128) {
    throw new DomainError(400, 'A nova senha deve ter entre 6 e 128 caracteres.');
  }

  const { salt, hash } = hashPassword(novaSenha);
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE usuarios
      SET senha_hash = ?, senha_salt = ?, atualizado_em = datetime('now', 'localtime')
      WHERE id = ?
    `).run(hash, salt, usuarioId);
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(usuarioId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return true;
}

// ---------------------------------------------------------------------------
// MOTOR DE MESTRADOS E ESTATÍSTICAS POR USUÁRIO
// ---------------------------------------------------------------------------

function getMestrados(usuarioId) {
  const db = getDb();
  const faixaItems = db.prepare(`
    SELECT e.id, e.nome, e.codigo_dsa, a.nome as area_nome
    FROM usuario_especialidades e
    JOIN areas a ON a.id = e.area_id
    WHERE e.usuario_id = ? AND e.tipo = 'faixa'
    ORDER BY e.nome COLLATE NOCASE ASC
  `).all(usuarioId);

  const resultados = definicoesMestrados.map(def => {
    const validas = faixaItems.filter(esp => def.filtro(esp));
    const concluidas = validas.length;
    const conquistado = concluidas >= def.requisito_qtd;
    const percentual = Math.min(100, Math.round((concluidas / def.requisito_qtd) * 100));

    return {
      codigo: def.codigo,
      nome: def.nome,
      area_nome: def.area,
      requisito_qtd: def.requisito_qtd,
      concluidas,
      conquistado: conquistado ? 1 : 0,
      percentual,
      faltam: Math.max(0, def.requisito_qtd - concluidas),
      descricao: def.descricao,
      especialidades_validas: validas.map(v => v.nome)
    };
  });

  // Ordenar: conquistados primeiro, depois maior progresso
  return resultados.sort((a, b) => {
    if (b.conquistado !== a.conquistado) return b.conquistado - a.conquistado;
    if (b.concluidas !== a.concluidas) return b.concluidas - a.concluidas;
    return a.codigo.localeCompare(b.codigo);
  });
}

function getEstatisticas(usuarioId) {
  const db = getDb();
  const user = db.prepare('SELECT nome_completo, username, clube, unidade, cargo FROM usuarios WHERE id = ?').get(usuarioId);

  const totalFaixa = db.prepare("SELECT COUNT(*) as count FROM usuario_especialidades WHERE usuario_id = ? AND tipo = 'faixa'").get(usuarioId).count;
  const homologadasSGC = db.prepare("SELECT COUNT(*) as count FROM usuario_especialidades WHERE usuario_id = ? AND tipo = 'faixa' AND no_sgc = 1").get(usuarioId).count;
  const pendentesSGC = db.prepare("SELECT COUNT(*) as count FROM usuario_especialidades WHERE usuario_id = ? AND tipo = 'faixa' AND no_sgc = 0").get(usuarioId).count;
  const metasAtivas = db.prepare("SELECT COUNT(*) as count FROM usuario_especialidades WHERE usuario_id = ? AND tipo = 'meta'").get(usuarioId).count;

  const mestrados = getMestrados(usuarioId);
  const mestradosConquistados = mestrados.filter(m => m.conquistado === 1).length;

  const classesInvestidas = db.prepare(`
    SELECT COUNT(*) as count FROM usuario_classes WHERE usuario_id = ? AND investido_regular = 1
  `).get(usuarioId).count;

  const distribuicao = db.prepare(`
    SELECT a.id, a.codigo, a.nome, a.icone, a.cor, COUNT(e.id) as total
    FROM areas a
    LEFT JOIN usuario_especialidades e ON e.area_id = a.id AND e.usuario_id = ? AND e.tipo = 'faixa'
    GROUP BY a.id
    ORDER BY total DESC, a.nome ASC
  `).all(usuarioId);

  const mestradoSaude = mestrados.find(m => m.codigo === 'ME-011') || { concluidas: 0, requisito_qtd: 7, conquistado: 0 };
  const proximoMestrado = mestrados.find(m => m.conquistado === 0 && m.concluidas > 0) || mestradoSaude;

  return {
    desbravador: user ? user.nome_completo : 'Desbravador',
    username: user ? user.username : '',
    clube: user ? user.clube : '',
    unidade: user ? user.unidade : '',
    total_faixa: totalFaixa,
    homologadas_sgc: homologadasSGC,
    pendentes_sgc: pendentesSGC,
    metas_ativas: metasAtivas,
    mestrados_conquistados: mestradosConquistados,
    classes_investidas: classesInvestidas,
    distribuicao_areas: distribuicao,
    mestrado_saude_progresso: {
      codigo: proximoMestrado.codigo,
      nome: proximoMestrado.nome,
      concluidas: proximoMestrado.concluidas,
      necessarias: proximoMestrado.requisito_qtd,
      proximo_passo: proximoMestrado.conquistado
        ? `${proximoMestrado.nome} conquistado na faixa.`
        : `Faltam ${proximoMestrado.requisito_qtd - proximoMestrado.concluidas} especialidade(s) para desbloquear ${proximoMestrado.nome} (${proximoMestrado.codigo}).`
    }
  };
}

// ---------------------------------------------------------------------------
// CATÁLOGO DO CLUBE E ADIÇÃO MÚLTIPLA EM LOTE
// ---------------------------------------------------------------------------

function getAreas(usuarioId) {
  const db = getDb();
  return db.prepare(`
    SELECT 
      a.*,
      (SELECT COUNT(*) FROM usuario_especialidades e WHERE e.area_id = a.id AND e.usuario_id = ? AND e.tipo = 'faixa') as total_faixa,
      (SELECT COUNT(*) FROM catalogo_especialidades c WHERE c.area_id = a.id) as total_catalogo
    FROM areas a
    ORDER BY a.nome ASC
  `).all(usuarioId);
}

function getCatalogoEspecialidades(usuarioId, filtros = {}) {
  const db = getDb();

  // Mapa rápido do que o usuário já tem cadastrado
  const userEspRows = db.prepare(`
    SELECT nome, tipo, no_sgc FROM usuario_especialidades WHERE usuario_id = ?
  `).all(usuarioId);
  const userEspMap = new Map();
  for (const r of userEspRows) {
    userEspMap.set(r.nome.trim().toLowerCase(), { tipo: r.tipo, no_sgc: Boolean(r.no_sgc) });
  }

  let query = `
    SELECT
      c.id,
      c.codigo_dsa,
      c.nome,
      c.divisao,
      c.dificuldade,
      a.id as area_id,
      a.codigo as area_codigo,
      a.nome as area_nome,
      a.cor as area_cor
    FROM catalogo_especialidades c
    JOIN areas a ON a.id = c.area_id
    WHERE 1=1
  `;
  const params = [];

  if (filtros.area && filtros.area !== 'all') {
    query += ' AND (a.nome = ? OR a.id = ?)';
    params.push(filtros.area, Number(filtros.area) || -1);
  }
  if (filtros.divisao && filtros.divisao !== 'all') {
    query += ' AND c.divisao = ?';
    params.push(filtros.divisao);
  }
  if (filtros.dificuldade && filtros.dificuldade !== 'all') {
    query += ' AND c.dificuldade = ?';
    params.push(filtros.dificuldade);
  }
  if (filtros.busca) {
    query += ' AND (c.nome LIKE ? OR c.codigo_dsa LIKE ? OR c.divisao LIKE ? OR a.nome LIKE ?)';
    const t = `%${filtros.busca.trim()}%`;
    params.push(t, t, t, t);
  }

  query += ' ORDER BY a.nome ASC, c.divisao ASC, c.nome COLLATE NOCASE ASC';

  const rows = db.prepare(query).all(...params);
  return rows.map(r => {
    const statusUser = userEspMap.get(r.nome.trim().toLowerCase()) || null;
    return {
      ...r,
      emblema_url: resolverEmblemaUrl(r.codigo_dsa, r.nome),
      ja_possui: Boolean(statusUser),
      status_usuario: statusUser ? statusUser.tipo : null
    };
  });
}

function adicionarEspecialidadesEmLote(usuarioId, payload) {
  assertPlainObject(payload, 'Dados de cadastro em lote inválidos.');
  const db = getDb();

  if (!Array.isArray(payload.catalogo_ids) || payload.catalogo_ids.length === 0) {
    throw new DomainError(400, 'Selecione ao menos uma especialidade do catálogo.');
  }
  if (payload.catalogo_ids.length > 500) {
    throw new DomainError(400, 'O lote excede o limite máximo de 500 especialidades por operação.');
  }
  const uniqueIds = [];
  const seen = new Set();
  for (const rawId of payload.catalogo_ids) {
    if (!Number.isInteger(rawId) || rawId <= 0) {
      throw new DomainError(400, 'Todos os IDs do catálogo devem ser números inteiros positivos.');
    }
    if (!seen.has(rawId)) {
      seen.add(rawId);
      uniqueIds.push(rawId);
    }
  }

  let destinoTipo = 'faixa';
  if (payload.tipo !== undefined && payload.tipo !== null && payload.tipo !== '') {
    if (typeof payload.tipo !== 'string' || !VALID_TIPOS.includes(payload.tipo)) {
      throw new DomainError(400, 'Tipo inválido. Use "faixa" ou "meta".');
    }
    destinoTipo = payload.tipo;
  }

  const naFaixa = destinoTipo === 'faixa' ? 1 : 0;
  const noSgc = destinoTipo === 'faixa' ? parseOptionalBooleanFlag(payload.no_sgc, 'no_sgc', false) : 0;
  const instrutor = parseOptionalString(payload.instrutor, 'Instrutor', 120, null);
  const dataConclusao = parseOptionalDate(payload.data_conclusao, 'Data de conclusão');
  const obsPadrao = destinoTipo === 'faixa'
    ? (noSgc ? 'Regularizada no SGC' : 'Pendente de homologação no SGC')
    : 'Meta de estudo selecionada no catálogo';
  const observacoes = parseOptionalString(payload.observacoes, 'Observações', 500, obsPadrao);

  let inseridas = 0;
  let promovidas = 0;
  let ignoradas = 0;

  const getCatById = db.prepare('SELECT * FROM catalogo_especialidades WHERE id = ?');
  const findExisting = db.prepare(`
    SELECT id, tipo FROM usuario_especialidades
    WHERE usuario_id = ? AND nome = ? COLLATE NOCASE
  `);
  const insertUserEsp = db.prepare(`
    INSERT INTO usuario_especialidades (
      usuario_id, catalogo_id, nome, area_id, codigo_dsa, dificuldade, tipo, na_faixa, no_sgc, data_conclusao, instrutor, observacoes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const promoteMetaToFaixa = db.prepare(`
    UPDATE usuario_especialidades
    SET tipo = 'faixa', na_faixa = 1, no_sgc = ?, data_conclusao = COALESCE(?, data_conclusao),
        instrutor = COALESCE(?, instrutor), observacoes = ?, atualizado_em = datetime('now', 'localtime')
    WHERE id = ? AND usuario_id = ?
  `);

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const catId of uniqueIds) {
      const cat = getCatById.get(catId);
      if (!cat) continue;

      const existente = findExisting.get(usuarioId, cat.nome);
      if (existente) {
        if (existente.tipo === 'meta' && destinoTipo === 'faixa') {
          promoteMetaToFaixa.run(noSgc, dataConclusao, instrutor, observacoes, existente.id, usuarioId);
          promovidas++;
        } else {
          ignoradas++;
        }
        continue;
      }

      insertUserEsp.run(
        usuarioId,
        cat.id,
        cat.nome,
        cat.area_id,
        cat.codigo_dsa,
        cat.dificuldade,
        destinoTipo,
        naFaixa,
        noSgc,
        dataConclusao,
        instrutor,
        observacoes
      );
      inseridas++;
    }

    if (inseridas + promovidas + ignoradas === 0) {
      throw new DomainError(400, 'Nenhuma especialidade válida do catálogo foi encontrada para os IDs informados.');
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const stats = getEstatisticas(usuarioId);
  return {
    inseridas,
    promovidas,
    ignoradas,
    total_processado: uniqueIds.length,
    estatisticas: stats
  };
}

// ---------------------------------------------------------------------------
// CRUD INDIVIDUAL DE ESPECIALIDADES DO USUÁRIO (ISOLADO POR usuario_id)
// ---------------------------------------------------------------------------

function getEspecialidades(usuarioId, filtros = {}) {
  const db = getDb();
  let query = `
    SELECT 
      e.id,
      e.catalogo_id,
      e.nome,
      e.codigo_dsa,
      c.codigo_dsa as cat_codigo_dsa,
      e.dificuldade,
      e.tipo,
      e.na_faixa,
      e.no_sgc,
      e.data_conclusao,
      e.instrutor,
      e.arquivo_docx,
      e.observacoes,
      a.id as area_id,
      a.nome as area_nome,
      a.cor as area_cor,
      a.icone as area_icone
    FROM usuario_especialidades e
    JOIN areas a ON e.area_id = a.id
    LEFT JOIN catalogo_especialidades c ON c.id = e.catalogo_id
    WHERE e.usuario_id = ?
  `;
  const params = [usuarioId];

  if (filtros.tipo) {
    const raw = String(filtros.tipo).toLowerCase();
    const tipoNorm = raw.startsWith('meta') ? 'meta' : (raw.startsWith('faixa') ? 'faixa' : filtros.tipo);
    query += ' AND e.tipo = ?';
    params.push(tipoNorm);
  }

  if (filtros.sgc !== undefined && filtros.sgc !== null && filtros.sgc !== '') {
    query += ' AND e.no_sgc = ?';
    params.push(filtros.sgc === 'true' || filtros.sgc === 1 || filtros.sgc === '1' ? 1 : 0);
  }

  if (filtros.area && filtros.area !== 'all') {
    query += ' AND a.nome = ?';
    params.push(filtros.area);
  }

  if (filtros.dificuldade && filtros.dificuldade !== 'all') {
    query += ' AND e.dificuldade = ?';
    params.push(filtros.dificuldade);
  }

  if (filtros.busca) {
    query += ' AND (e.nome LIKE ? OR e.codigo_dsa LIKE ? OR e.instrutor LIKE ? OR e.observacoes LIKE ?)';
    const term = `%${filtros.busca.trim()}%`;
    params.push(term, term, term, term);
  }

  query += ' ORDER BY e.nome COLLATE NOCASE ASC';

  const rows = db.prepare(query).all(...params);
  return rows.map((r, index) => {
    const { cat_codigo_dsa, ...rest } = r;
    return {
      ...rest,
      emblema_url: resolverEmblemaUrl(r.codigo_dsa || cat_codigo_dsa, r.nome),
      numero_ordem: index + 1,
      na_faixa: Boolean(r.na_faixa),
      no_sgc: Boolean(r.no_sgc)
    };
  });
}

function getEspecialidadeById(usuarioId, id) {
  const db = getDb();
  const row = db.prepare(`
    SELECT e.*, c.codigo_dsa as cat_codigo_dsa, a.nome as area_nome, a.cor as area_cor, a.icone as area_icone
    FROM usuario_especialidades e
    JOIN areas a ON e.area_id = a.id
    LEFT JOIN catalogo_especialidades c ON c.id = e.catalogo_id
    WHERE e.id = ? AND e.usuario_id = ?
  `).get(id, usuarioId);

  if (!row) return null;
  const { cat_codigo_dsa, ...rest } = row;
  return {
    ...rest,
    emblema_url: resolverEmblemaUrl(row.codigo_dsa || cat_codigo_dsa, row.nome),
    na_faixa: Boolean(row.na_faixa),
    no_sgc: Boolean(row.no_sgc)
  };
}

function createEspecialidade(usuarioId, dados) {
  assertPlainObject(dados, 'Dados da especialidade inválidos.');
  const db = getDb();

  const nomeLimpo = parseRequiredString(dados.nome, 'Nome da especialidade', 1, 150);
  const areaId = parsePositiveInt(dados.area_id, 'Área');
  const areaRow = db.prepare('SELECT id FROM areas WHERE id = ?').get(areaId);
  if (!areaRow) {
    throw new DomainError(400, 'Área selecionada não encontrada.');
  }

  const duplicada = db.prepare(`
    SELECT id FROM usuario_especialidades WHERE usuario_id = ? AND nome = ? COLLATE NOCASE
  `).get(usuarioId, nomeLimpo);
  if (duplicada) {
    throw new DomainError(400, 'Você já possui esta especialidade cadastrada em seu repertório.');
  }

  let dificuldade = 'Médio';
  if (dados.dificuldade !== undefined && dados.dificuldade !== null && dados.dificuldade !== '') {
    if (typeof dados.dificuldade !== 'string' || !VALID_DIFICULDADES.includes(dados.dificuldade)) {
      throw new DomainError(400, 'Dificuldade inválida. Use "Fácil", "Médio" ou "Difícil".');
    }
    dificuldade = dados.dificuldade;
  }

  let tipo = 'faixa';
  if (dados.tipo !== undefined && dados.tipo !== null && dados.tipo !== '') {
    if (typeof dados.tipo !== 'string' || !VALID_TIPOS.includes(dados.tipo)) {
      throw new DomainError(400, 'Tipo inválido. Use "faixa" ou "meta".');
    }
    tipo = dados.tipo;
  }

  const naFaixa = tipo === 'faixa' ? 1 : 0;
  const noSgc = tipo === 'faixa' ? parseOptionalBooleanFlag(dados.no_sgc, 'no_sgc', false) : 0;
  const codigoDsa = parseOptionalString(dados.codigo_dsa, 'Código DSA', 30, null);
  const dataConclusao = parseOptionalDate(dados.data_conclusao, 'Data de conclusão');
  const instrutor = parseOptionalString(dados.instrutor, 'Instrutor', 120, null);
  const arquivoDocx = parseArquivoDocx(dados.arquivo_docx);
  const observacoes = parseOptionalString(dados.observacoes, 'Observações', 500, null);

  // Isolamento multiusuário (F10): nunca gravar itens personalizados no catálogo global compartilhado
  const catRow = db.prepare('SELECT id FROM catalogo_especialidades WHERE nome = ? COLLATE NOCASE AND area_id = ?').get(nomeLimpo, areaId);

  const info = db.prepare(`
    INSERT INTO usuario_especialidades (
      usuario_id, catalogo_id, nome, area_id, codigo_dsa, dificuldade, tipo, na_faixa, no_sgc, data_conclusao, instrutor, arquivo_docx, observacoes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuarioId,
    catRow ? catRow.id : null,
    nomeLimpo,
    areaId,
    codigoDsa,
    dificuldade,
    tipo,
    naFaixa,
    noSgc,
    dataConclusao,
    instrutor,
    arquivoDocx,
    observacoes
  );

  return getEspecialidadeById(usuarioId, info.lastInsertRowid);
}

function updateEspecialidade(usuarioId, id, dados) {
  assertPlainObject(dados, 'Dados da especialidade inválidos.');
  const db = getDb();
  const current = getEspecialidadeById(usuarioId, id);
  if (!current) return null;

  let novoNome = current.nome;
  if (dados.nome !== undefined) {
    novoNome = parseRequiredString(dados.nome, 'Nome da especialidade', 1, 150);
    const duplicada = db.prepare(`
      SELECT id FROM usuario_especialidades WHERE usuario_id = ? AND nome = ? COLLATE NOCASE AND id != ?
    `).get(usuarioId, novoNome, id);
    if (duplicada) {
      throw new DomainError(400, 'Você já possui outra especialidade cadastrada com este nome.');
    }
  }

  let novaAreaId = current.area_id;
  if (dados.area_id !== undefined) {
    novaAreaId = parsePositiveInt(dados.area_id, 'Área');
    const areaRow = db.prepare('SELECT id FROM areas WHERE id = ?').get(novaAreaId);
    if (!areaRow) {
      throw new DomainError(400, 'Área selecionada não encontrada.');
    }
  }

  let novaDificuldade = current.dificuldade;
  if (dados.dificuldade !== undefined) {
    if (typeof dados.dificuldade !== 'string' || !VALID_DIFICULDADES.includes(dados.dificuldade)) {
      throw new DomainError(400, 'Dificuldade inválida. Use "Fácil", "Médio" ou "Difícil".');
    }
    novaDificuldade = dados.dificuldade;
  }

  let novoTipo = current.tipo;
  if (dados.tipo !== undefined) {
    if (typeof dados.tipo !== 'string' || !VALID_TIPOS.includes(dados.tipo)) {
      throw new DomainError(400, 'Tipo inválido. Use "faixa" ou "meta".');
    }
    novoTipo = dados.tipo;
  }

  const naFaixa = novoTipo === 'faixa' ? 1 : 0;
  const noSgc = novoTipo === 'faixa'
    ? parseOptionalBooleanFlag(dados.no_sgc, 'no_sgc', current.no_sgc)
    : 0;
  const codigoDsa = dados.codigo_dsa !== undefined
    ? parseOptionalString(dados.codigo_dsa, 'Código DSA', 30, null)
    : current.codigo_dsa;
  const dataConclusao = dados.data_conclusao !== undefined
    ? parseOptionalDate(dados.data_conclusao, 'Data de conclusão')
    : current.data_conclusao;
  const instrutor = dados.instrutor !== undefined
    ? parseOptionalString(dados.instrutor, 'Instrutor', 120, null)
    : current.instrutor;
  const arquivoDocx = dados.arquivo_docx !== undefined
    ? parseArquivoDocx(dados.arquivo_docx)
    : current.arquivo_docx;
  const observacoes = dados.observacoes !== undefined
    ? parseOptionalString(dados.observacoes, 'Observações', 500, null)
    : current.observacoes;

  db.prepare(`
    UPDATE usuario_especialidades
    SET 
      nome = ?,
      area_id = ?,
      codigo_dsa = ?,
      dificuldade = ?,
      tipo = ?,
      na_faixa = ?,
      no_sgc = ?,
      data_conclusao = ?,
      instrutor = ?,
      arquivo_docx = ?,
      observacoes = ?,
      atualizado_em = datetime('now', 'localtime')
    WHERE id = ? AND usuario_id = ?
  `).run(
    novoNome,
    novaAreaId,
    codigoDsa,
    novaDificuldade,
    novoTipo,
    naFaixa,
    noSgc,
    dataConclusao,
    instrutor,
    arquivoDocx,
    observacoes,
    id,
    usuarioId
  );

  return getEspecialidadeById(usuarioId, id);
}

function deleteEspecialidade(usuarioId, id) {
  const db = getDb();
  const current = getEspecialidadeById(usuarioId, id);
  if (!current) return null;

  db.prepare('DELETE FROM usuario_especialidades WHERE id = ? AND usuario_id = ?').run(id, usuarioId);
  return current;
}

function homologarSGC(usuarioId, id) {
  const db = getDb();
  const current = getEspecialidadeById(usuarioId, id);
  if (!current) return null;
  if (current.tipo !== 'faixa') {
    throw new DomainError(400, 'Apenas especialidades já conquistadas na faixa podem ser homologadas no SGC.');
  }

  const novoStatus = current.no_sgc ? 0 : 1;
  const novaObs = novoStatus ? 'Homologada no SGC com sucesso' : 'Pendente de homologação no SGC';

  db.prepare(`
    UPDATE usuario_especialidades 
    SET no_sgc = ?, observacoes = ?, atualizado_em = datetime('now', 'localtime')
    WHERE id = ? AND usuario_id = ?
  `).run(novoStatus, novaObs, id, usuarioId);

  return getEspecialidadeById(usuarioId, id);
}

function concluirMeta(usuarioId, id) {
  const db = getDb();
  const current = getEspecialidadeById(usuarioId, id);
  if (!current || current.tipo !== 'meta') return null;

  const mestradosAntes = getMestrados(usuarioId).filter(m => m.conquistado === 1).map(m => m.codigo);

  db.prepare(`
    UPDATE usuario_especialidades
    SET 
      tipo = 'faixa',
      na_faixa = 1,
      no_sgc = 0,
      data_conclusao = CASE WHEN data_conclusao IS NOT NULL AND data_conclusao != '' THEN data_conclusao ELSE date('now', 'localtime') END,
      observacoes = 'Concluída pelo desbravador (Aguardando homologação SGC)',
      atualizado_em = datetime('now', 'localtime')
    WHERE id = ? AND usuario_id = ?
  `).run(id, usuarioId);

  const mestradosDepois = getMestrados(usuarioId).filter(m => m.conquistado === 1);
  const novosMestrados = mestradosDepois.filter(m => !mestradosAntes.includes(m.codigo));

  return {
    especialidade: getEspecialidadeById(usuarioId, id),
    mestrado_desbloqueado: novosMestrados.length > 0 ? novosMestrados.map(m => m.nome).join(', ') : null
  };
}

function resetDatabase(usuarioId) {
  const db = getDb();
  const user = db.prepare('SELECT id, username FROM usuarios WHERE id = ?').get(usuarioId);
  if (!user) throw new DomainError(404, 'Usuário inválido.');

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare('DELETE FROM usuario_especialidades WHERE usuario_id = ?').run(usuarioId);
    if (user.username.toLowerCase() === 'milton') {
      seedEspecialidadesMilton(db, usuarioId);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
  return getEstatisticas(usuarioId);
}

// ---------------------------------------------------------------------------
// CLASSES, REQUISITOS E CARTÃO VIRTUAL DO DESBRAVADOR (ISOLADOS POR usuario_id)
// ---------------------------------------------------------------------------

function getClassesResumo(usuarioId) {
  const db = getDb();
  const classesRows = db.prepare('SELECT * FROM classes ORDER BY ordem ASC').all();

  return classesRows.map(c => {
    const contagens = db.prepare(`
      SELECT
        cr.tipo_classe,
        COUNT(cr.id) as total,
        SUM(CASE WHEN ur.concluido = 1 THEN 1 ELSE 0 END) as concluidos
      FROM classe_requisitos cr
      LEFT JOIN usuario_requisitos ur ON ur.requisito_id = cr.id AND ur.usuario_id = ?
      WHERE cr.classe_id = ?
      GROUP BY cr.tipo_classe
    `).all(usuarioId, c.id);

    const reg = contagens.find(x => x.tipo_classe === 'regular') || { total: 0, concluidos: 0 };
    const ava = contagens.find(x => x.tipo_classe === 'avancada') || { total: 0, concluidos: 0 };

    const inv = db.prepare(`
      SELECT * FROM usuario_classes WHERE usuario_id = ? AND classe_id = ?
    `).get(usuarioId, c.id);

    const pctReg = reg.total > 0 ? Math.round(((reg.concluidos || 0) / reg.total) * 100) : 0;
    const pctAva = ava.total > 0 ? Math.round(((ava.concluidos || 0) / ava.total) * 100) : 0;

    return {
      id: c.id,
      codigo: c.codigo,
      nome: c.nome,
      nome_avancada: c.nome_avancada,
      idade_minima: c.idade_minima,
      cor: c.cor,
      ordem: c.ordem,
      descricao: c.descricao,
      regular: {
        total: reg.total,
        concluidos: reg.concluidos || 0,
        percentual: pctReg,
        investido: inv ? Boolean(inv.investido_regular) : false,
        data_investidura: inv ? inv.data_investidura_regular : null
      },
      avancada: {
        total: ava.total,
        concluidos: ava.concluidos || 0,
        percentual: pctAva,
        investido: inv ? Boolean(inv.investido_avancada) : false,
        data_investidura: inv ? inv.data_investidura_avancada : null
      },
      instrutor_avaliador: inv ? inv.instrutor_avaliador : ''
    };
  });
}

function getClasseDetalhe(usuarioId, classeIdentificador) {
  const db = getDb();
  const isNum = /^\d+$/.test(String(classeIdentificador));
  const classe = isNum
    ? db.prepare('SELECT * FROM classes WHERE id = ?').get(Number(classeIdentificador))
    : db.prepare('SELECT * FROM classes WHERE codigo = ? COLLATE NOCASE').get(String(classeIdentificador));

  if (!classe) return null;

  const requisitos = db.prepare(`
    SELECT
      cr.id,
      cr.categoria,
      cr.tipo_classe,
      cr.codigo_req,
      cr.descricao,
      cr.ordem,
      COALESCE(ur.concluido, 0) as concluido,
      ur.data_conclusao,
      ur.assinatura,
      ur.observacao
    FROM classe_requisitos cr
    LEFT JOIN usuario_requisitos ur ON ur.requisito_id = cr.id AND ur.usuario_id = ?
    WHERE cr.classe_id = ?
    ORDER BY cr.ordem ASC
  `).all(usuarioId, classe.id);

  const inv = db.prepare('SELECT * FROM usuario_classes WHERE usuario_id = ? AND classe_id = ?').get(usuarioId, classe.id);

  // Agrupar por categoria mantendo ordem
  const secoesMap = new Map();
  for (const r of requisitos) {
    if (!secoesMap.has(r.categoria)) {
      secoesMap.set(r.categoria, {
        categoria: r.categoria,
        tipo_classe: r.tipo_classe,
        itens: []
      });
    }
    secoesMap.get(r.categoria).itens.push({
      ...r,
      concluido: Boolean(r.concluido)
    });
  }

  const resumo = getClassesResumo(usuarioId).find(x => x.id === classe.id);

  return {
    ...resumo,
    investidura: {
      investido_regular: inv ? Boolean(inv.investido_regular) : false,
      data_investidura_regular: inv ? (inv.data_investidura_regular || '') : '',
      investido_avancada: inv ? Boolean(inv.investido_avancada) : false,
      data_investidura_avancada: inv ? (inv.data_investidura_avancada || '') : '',
      instrutor_avaliador: inv ? (inv.instrutor_avaliador || '') : ''
    },
    secoes: Array.from(secoesMap.values())
  };
}

function dataLocalHoje() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function alternarRequisitoClasse(usuarioId, requisitoId, dados = {}) {
  assertPlainObject(dados, 'Dados do requisito inválidos.');
  const db = getDb();
  const reqId = parsePositiveInt(requisitoId, 'Requisito');
  const reqRow = db.prepare('SELECT * FROM classe_requisitos WHERE id = ?').get(reqId);
  if (!reqRow) throw new DomainError(404, 'Requisito não encontrado.');

  const atual = db.prepare('SELECT * FROM usuario_requisitos WHERE usuario_id = ? AND requisito_id = ?').get(usuarioId, reqRow.id);
  const novoConcluido = dados.concluido !== undefined
    ? parseOptionalBooleanFlag(dados.concluido, 'concluido', false)
    : (atual && atual.concluido ? 0 : 1);

  const parsedData = parseOptionalDate(dados.data_conclusao, 'Data de conclusão');
  const hoje = dataLocalHoje();
  const dataConclusao = novoConcluido
    ? (parsedData || (atual && atual.data_conclusao) || hoje)
    : null;
  const assinatura = dados.assinatura !== undefined
    ? parseOptionalString(dados.assinatura, 'Assinatura', 120, null)
    : (atual ? atual.assinatura : null);
  const observacao = dados.observacao !== undefined
    ? parseOptionalString(dados.observacao, 'Observação', 500, null)
    : (atual ? atual.observacao : null);

  db.prepare(`
    INSERT INTO usuario_requisitos (usuario_id, requisito_id, concluido, data_conclusao, assinatura, observacao)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(usuario_id, requisito_id) DO UPDATE SET
      concluido = excluded.concluido,
      data_conclusao = excluded.data_conclusao,
      assinatura = excluded.assinatura,
      observacao = excluded.observacao
  `).run(usuarioId, reqRow.id, novoConcluido, dataConclusao, assinatura, observacao);

  return getClasseDetalhe(usuarioId, reqRow.classe_id);
}

function atualizarClasseEmLote(usuarioId, classeId, payload = {}) {
  assertPlainObject(payload, 'Dados de atualização em lote da classe inválidos.');
  const db = getDb();
  const cId = parsePositiveInt(classeId, 'Classe');
  const classe = db.prepare('SELECT * FROM classes WHERE id = ?').get(cId);
  if (!classe) throw new DomainError(404, 'Classe não encontrada.');

  const hoje = dataLocalHoje();
  const concluido = payload.concluido !== undefined
    ? parseOptionalBooleanFlag(payload.concluido, 'concluido', true)
    : 1;
  const assinatura = parseOptionalString(payload.assinatura, 'Assinatura', 120, null);
  const categoria = parseOptionalString(payload.categoria, 'Categoria', 150, null);

  let tipoClasse = null;
  if (payload.tipo_classe !== undefined && payload.tipo_classe !== null && payload.tipo_classe !== '') {
    if (typeof payload.tipo_classe !== 'string' || !VALID_TIPOS_CLASSE.includes(payload.tipo_classe)) {
      throw new DomainError(400, 'Tipo de classe inválido. Use "regular" ou "avancada".');
    }
    tipoClasse = payload.tipo_classe;
  }

  const temInvestidura =
    payload.investido_regular !== undefined ||
    payload.investido_avancada !== undefined ||
    payload.instrutor_avaliador !== undefined ||
    payload.data_investidura_regular !== undefined ||
    payload.data_investidura_avancada !== undefined;

  let parsedDataReg = null;
  let parsedDataAva = null;
  let avaliadorForUpdate = null;
  if (temInvestidura) {
    parsedDataReg = parseOptionalDate(payload.data_investidura_regular, 'Data de investidura regular');
    parsedDataAva = parseOptionalDate(payload.data_investidura_avancada, 'Data de investidura avançada');
    if (payload.instrutor_avaliador !== undefined) {
      avaliadorForUpdate = parseOptionalString(payload.instrutor_avaliador, 'Instrutor avaliador', 120, null);
    }
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. Se foi solicitada marcação em lote de requisitos (por categoria, tipo_classe ou todos)
    if (payload.marcar_requisitos) {
      let queryReqs = 'SELECT id FROM classe_requisitos WHERE classe_id = ?';
      const qParams = [classe.id];

      if (categoria) {
        queryReqs += ' AND categoria = ?';
        qParams.push(categoria);
      }
      if (tipoClasse) {
        queryReqs += ' AND tipo_classe = ?';
        qParams.push(tipoClasse);
      }

      const reqIds = db.prepare(queryReqs).all(...qParams).map(r => r.id);
      const upsertStmt = db.prepare(`
        INSERT INTO usuario_requisitos (usuario_id, requisito_id, concluido, data_conclusao, assinatura)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(usuario_id, requisito_id) DO UPDATE SET
          concluido = excluded.concluido,
          data_conclusao = CASE WHEN excluded.concluido = 0 THEN NULL ELSE COALESCE(usuario_requisitos.data_conclusao, excluded.data_conclusao) END,
          assinatura = COALESCE(excluded.assinatura, usuario_requisitos.assinatura)
      `);

      for (const rId of reqIds) {
        upsertStmt.run(usuarioId, rId, concluido, concluido ? hoje : null, assinatura);
      }
    }

    // 2. Atualizar status de investidura no Cartão Virtual se informado
    if (temInvestidura) {
      const atualInv = db.prepare('SELECT * FROM usuario_classes WHERE usuario_id = ? AND classe_id = ?').get(usuarioId, classe.id);
      const invReg = payload.investido_regular !== undefined
        ? parseOptionalBooleanFlag(payload.investido_regular, 'investido_regular', false)
        : (atualInv ? atualInv.investido_regular : 0);
      const invAva = payload.investido_avancada !== undefined
        ? parseOptionalBooleanFlag(payload.investido_avancada, 'investido_avancada', false)
        : (atualInv ? atualInv.investido_avancada : 0);
      const dataReg = invReg
        ? (parsedDataReg || (atualInv && atualInv.data_investidura_regular) || hoje)
        : null;
      const dataAva = invAva
        ? (parsedDataAva || (atualInv && atualInv.data_investidura_avancada) || hoje)
        : null;
      const avaliador = payload.instrutor_avaliador !== undefined
        ? avaliadorForUpdate
        : (atualInv ? atualInv.instrutor_avaliador : null);

      db.prepare(`
        INSERT INTO usuario_classes (
          usuario_id, classe_id, investido_regular, data_investidura_regular, investido_avancada, data_investidura_avancada, instrutor_avaliador
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(usuario_id, classe_id) DO UPDATE SET
          investido_regular = excluded.investido_regular,
          data_investidura_regular = excluded.data_investidura_regular,
          investido_avancada = excluded.investido_avancada,
          data_investidura_avancada = excluded.data_investidura_avancada,
          instrutor_avaliador = excluded.instrutor_avaliador
      `).run(usuarioId, classe.id, invReg, dataReg, invAva, dataAva, avaliador);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return getClasseDetalhe(usuarioId, classe.id);
}

function getCartaoVirtual(usuarioId) {
  const db = getDb();
  const perfil = sanitizeUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(usuarioId));
  if (!perfil) return null;

  const estatisticas = getEstatisticas(usuarioId);
  const classes = getClassesResumo(usuarioId);
  const mestrados = getMestrados(usuarioId).filter(m => m.conquistado === 1);
  const especialidadesFaixaList = getEspecialidades(usuarioId, { tipo: 'faixa' });

  const totalRequisitosAssinados = db.prepare(`
    SELECT COUNT(*) as count FROM usuario_requisitos WHERE usuario_id = ? AND concluido = 1
  `).get(usuarioId).count;

  return {
    perfil,
    estatisticas,
    classes,
    mestrados_conquistados: mestrados,
    especialidades_faixa: especialidadesFaixaList,
    total_requisitos_assinados: totalRequisitosAssinados,
    emitido_em: new Date().toISOString()
  };
}

module.exports = {
  getDb,
  initSchema,
  closeDb,
  registrarUsuario,
  autenticarUsuario,
  obterUsuarioPorToken,
  encerrarSessao,
  atualizarPerfilUsuario,
  alterarSenhaUsuario,
  getEstatisticas,
  getAreas,
  getCatalogoEspecialidades,
  adicionarEspecialidadesEmLote,
  getEspecialidades,
  getEspecialidadeById,
  createEspecialidade,
  updateEspecialidade,
  deleteEspecialidade,
  homologarSGC,
  concluirMeta,
  getMestrados,
  resetDatabase,
  getClassesResumo,
  getClasseDetalhe,
  alternarRequisitoClasse,
  atualizarClasseEmLote,
  getCartaoVirtual
};
