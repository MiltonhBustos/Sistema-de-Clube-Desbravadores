// database/auth.js
// Módulo de Segurança e Criptografia Nativa (Node.js crypto - scrypt + timingSafeEqual)

const crypto = require('crypto');

const KEY_LENGTH = 64;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

/**
 * Gera hash seguro de senha usando scrypt com salt aleatório de 16 bytes.
 */
function hashPassword(plainPassword, existingSalt = null) {
  if (
    typeof plainPassword !== 'string' ||
    plainPassword.length < MIN_PASSWORD_LENGTH ||
    plainPassword.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(`A senha deve ser um texto entre ${MIN_PASSWORD_LENGTH} e ${MAX_PASSWORD_LENGTH} caracteres.`);
  }
  if (existingSalt !== null && existingSalt !== undefined) {
    if (typeof existingSalt !== 'string' || existingSalt.length === 0) {
      throw new Error('Salt inválido.');
    }
  }
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hashBuffer = crypto.scryptSync(plainPassword, salt, KEY_LENGTH);
  return {
    salt,
    hash: hashBuffer.toString('hex')
  };
}

/**
 * Compara senha em tempo constante contra ataques de timing.
 */
function verifyPassword(plainPassword, storedHashHex, storedSalt) {
  if (
    typeof plainPassword !== 'string' ||
    plainPassword.length === 0 ||
    plainPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return false;
  }
  if (
    typeof storedHashHex !== 'string' ||
    typeof storedSalt !== 'string' ||
    storedSalt.length === 0 ||
    storedHashHex.length === 0 ||
    storedHashHex.length % 2 !== 0 ||
    !/^[0-9a-f]+$/i.test(storedHashHex)
  ) {
    return false;
  }
  const computedBuffer = crypto.scryptSync(plainPassword, storedSalt, KEY_LENGTH);
  const storedBuffer = Buffer.from(storedHashHex, 'hex');
  if (computedBuffer.length !== storedBuffer.length) return false;
  return crypto.timingSafeEqual(computedBuffer, storedBuffer);
}

/**
 * Gera token de sessão opaco de 256 bits (64 caracteres hexadecimais).
 */
function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Gera digest SHA-256 hexadecimal do token de sessão para armazenamento seguro no banco.
 */
function hashSessionToken(token) {
  if (typeof token !== 'string' || token.length === 0) return '';
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken
};
