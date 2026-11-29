/**
 * Módulo de Criptografia e Segurança do Treine-me
 * Implementa Web Crypto API (SubtleCrypto):
 * - Hash de PIN seguro com PBKDF2-SHA256 e Salt aleatório
 * - Criptografia simétrica AES-GCM 256 bits para Backups
 */

// Converte Uint8Array para Base64
export function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Converte Base64 para Uint8Array
export function base64ToBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Cria hash de PIN local usando PBKDF2 com Salt aleatório de 16 bytes
 * @param {string} pin - PIN numérico ou alfanumérico
 * @returns {Promise<{hash: string, salt: string, iterations: number}>}
 */
export async function hashPin(pin) {
  if (!pin || typeof pin !== 'string') {
    throw new Error('PIN inválido para derivação.');
  }
  const encoder = new TextEncoder();
  const pinData = encoder.encode(pin);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 100000;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    pinData,
    { name: 'PBKDF2' },
    false,
    ['deriveBits', 'deriveKey']
  );

  const derivedKey = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return {
    hash: bufferToBase64(derivedKey),
    salt: bufferToBase64(salt),
    iterations
  };
}

/**
 * Valida PIN informado contra o hash e salt armazenados
 * @param {string} pin
 * @param {string} storedHashBase64
 * @param {string} storedSaltBase64
 * @param {number} iterations
 * @returns {Promise<boolean>}
 */
export async function verifyPin(pin, storedHashBase64, storedSaltBase64, iterations = 100000) {
  if (!pin || !storedHashBase64 || !storedSaltBase64) return false;
  try {
    const encoder = new TextEncoder();
    const pinData = encoder.encode(pin);
    const salt = base64ToBuffer(storedSaltBase64);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      pinData,
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const calculatedHash = bufferToBase64(derivedBits);
    return calculatedHash === storedHashBase64;
  } catch (err) {
    console.error('Erro na validação do PIN:', err);
    return false;
  }
}

/**
 * Criptografa string ou objeto JSON usando AES-GCM 256 bits com chave derivada de senha
 * @param {string|object} data
 * @param {string} password
 * @returns {Promise<{ciphertext: string, iv: string, salt: string, iterations: number}>}
 */
export async function encryptData(data, password) {
  const encoder = new TextEncoder();
  const textData = typeof data === 'string' ? data : JSON.stringify(data);
  const plaintext = encoder.encode(textData);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 100000;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    aesKey,
    plaintext
  );

  return {
    ciphertext: bufferToBase64(encryptedBuffer),
    iv: bufferToBase64(iv),
    salt: bufferToBase64(salt),
    iterations
  };
}

/**
 * Decriptografa dados em AES-GCM
 * @param {string} ciphertextBase64
 * @param {string} ivBase64
 * @param {string} saltBase64
 * @param {string} password
 * @param {number} iterations
 * @returns {Promise<any>}
 */
export async function decryptData(ciphertextBase64, ivBase64, saltBase64, password, iterations = 100000) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const salt = base64ToBuffer(saltBase64);
  const iv = base64ToBuffer(ivBase64);
  const ciphertext = base64ToBuffer(ciphertextBase64);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: iterations,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const decryptedBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv
    },
    aesKey,
    ciphertext
  );

  const decryptedText = decoder.decode(decryptedBuffer);
  try {
    return JSON.parse(decryptedText);
  } catch {
    return decryptedText;
  }
}
