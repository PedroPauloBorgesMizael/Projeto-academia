import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';

// Polyfill Web Crypto API no ambiente Node/Vitest se necessário
if (!globalThis.crypto || !globalThis.crypto.subtle) {
  globalThis.crypto = webcrypto;
}
