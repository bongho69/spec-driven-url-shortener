const crypto = require('node:crypto');

const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 7;

function generateCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

function generateUniqueCode(exists) {
  let code;
  do {
    code = generateCode();
  } while (exists(code));
  return code;
}

module.exports = { generateCode, generateUniqueCode, CODE_LENGTH };
