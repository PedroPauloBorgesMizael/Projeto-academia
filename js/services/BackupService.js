import { openDatabase, STORES } from '../database/db.js';
import { encryptData, decryptData } from '../security/crypto.js';
import { generateUUID } from '../utils/uuid.js';

/**
 * Serviço de Backup Criptografado e Restauração Transacional (Seções 34 e 35)
 */
export class BackupService {
  /**
   * Exporta backup dos dados locais
   * @param {string|null} profileId - ID do perfil ou null para todos
   * @param {boolean} includesPhotos - Se fotos devem ser embutidas
   * @param {string|null} password - Senha para criptografia AES-GCM (opcional)
   * @returns {Promise<object>} Objeto de backup compatível com backup.schema.json
   */
  static async createBackup(profileId = null, includesPhotos = false, password = null) {
    const db = await openDatabase();
    const storeNames = [
      STORES.PROFILES,
      STORES.SETTINGS,
      STORES.OBJECTIVES,
      STORES.PHYSICAL_ASSESSMENTS,
      STORES.MUSCLE_PRIORITIES,
      STORES.TRAINING_STRATEGIES,
      STORES.EXERCISES,
      STORES.EXERCISE_PREFERENCES,
      STORES.SUBSTITUTION_HISTORY,
      STORES.PLANS,
      STORES.PLAN_VERSIONS,
      STORES.SCHEDULED_WORKOUTS,
      STORES.WORKOUT_SESSIONS,
      STORES.SESSION_EXERCISES,
      STORES.EXERCISE_SETS,
      STORES.BODY_MEASUREMENTS,
      STORES.DAILY_LOGS,
      STORES.PERSONAL_RECORDS,
      STORES.GOALS,
      STORES.WEEKLY_REPORTS,
      STORES.TRAINING_UPDATES,
      STORES.IMPORT_HISTORY
    ];

    if (includesPhotos) {
      storeNames.push(STORES.PROGRESS_PHOTOS);
    }

    const rawStoresData = {};

    await new Promise((resolve, reject) => {
      const transaction = db.transaction(storeNames, 'readonly');
      transaction.onerror = (e) => reject(e.target.error);
      transaction.oncomplete = () => resolve();

      storeNames.forEach((name) => {
        const store = transaction.objectStore(name);
        if (profileId && store.indexNames.contains('profileId')) {
          const index = store.index('profileId');
          const req = index.getAll(IDBKeyRange.only(profileId));
          req.onsuccess = () => {
            rawStoresData[name] = req.result || [];
          };
        } else if (profileId && name === STORES.PROFILES) {
          const req = store.get(profileId);
          req.onsuccess = () => {
            rawStoresData[name] = req.result ? [req.result] : [];
          };
        } else {
          const req = store.getAll();
          req.onsuccess = () => {
            rawStoresData[name] = req.result || [];
          };
        }
      });
    });

    const now = new Date().toISOString();
    const backupId = `backup-${now.split('T')[0]}-${generateUUID().slice(0, 8)}`;

    const backupObject = {
      schemaVersion: 1,
      type: 'treine-me-backup',
      backupId,
      createdAt: now,
      formatVersion: '1.0.0',
      scope: profileId ? 'single-profile' : 'all-profiles',
      targetProfileId: profileId,
      encrypted: Boolean(password),
      cryptoMetadata: null,
      includesPhotos,
      stores: rawStoresData
    };

    // Se houver senha, criptografa a carga do stores usando AES-GCM 256 bits
    if (password) {
      const encrypted = await encryptData(rawStoresData, password);
      backupObject.cryptoMetadata = {
        algorithm: 'AES-GCM',
        kdf: 'PBKDF2-SHA256',
        iterations: encrypted.iterations,
        salt: encrypted.salt,
        iv: encrypted.iv
      };
      backupObject.stores = {
        ciphertext: encrypted.ciphertext
      };
    }

    // Registra no histórico de backups
    const histTx = db.transaction([STORES.BACKUP_HISTORY], 'readwrite');
    histTx.objectStore(STORES.BACKUP_HISTORY).put({
      id: backupId,
      createdAt: now,
      scope: backupObject.scope,
      encrypted: backupObject.encrypted,
      includesPhotos
    });

    return backupObject;
  }

  /**
   * Restaura backup local de forma transacional e segura
   * @param {object} backupObject
   * @param {string|null} password - Senha de descriptografia caso criptografado
   * @param {boolean} overwriteExisting - Se deve sobrescrever registros conflitantes
   * @returns {Promise<{success: boolean, restoredStoresCount: number, recordsCount: number}>}
   */
  static async restoreBackup(backupObject, password = null, overwriteExisting = true) {
    if (!backupObject || backupObject.type !== 'treine-me-backup') {
      throw new Error('Arquivo de backup inválido ou com formato não suportado.');
    }

    let storesData = backupObject.stores;

    if (backupObject.encrypted) {
      if (!password) {
        throw new Error('Este backup é protegido por senha. Forneça a senha para restaurar.');
      }
      const { ciphertext } = backupObject.stores;
      const { iv, salt, iterations } = backupObject.cryptoMetadata || {};
      if (!ciphertext || !iv || !salt) {
        throw new Error('Metadados de criptografia ausentes ou corrompidos no arquivo.');
      }

      storesData = await decryptData(ciphertext, iv, salt, password, iterations || 100000);
    }

    if (!storesData || typeof storesData !== 'object') {
      throw new Error('Falha ao decodificar os dados do backup.');
    }

    const db = await openDatabase();
    const targetStoreNames = Object.keys(storesData).filter((s) => db.objectStoreNames.contains(s));

    if (targetStoreNames.length === 0) {
      throw new Error('Nenhum store compatível encontrado no backup.');
    }

    let recordsCount = 0;

    await new Promise((resolve, reject) => {
      const transaction = db.transaction(targetStoreNames, 'readwrite');
      transaction.onerror = (e) => reject(e.target.error);
      transaction.oncomplete = () => resolve();

      targetStoreNames.forEach((storeName) => {
        const store = transaction.objectStore(storeName);
        const records = storesData[storeName] || [];
        records.forEach((record) => {
          recordsCount++;
          store.put(record);
        });
      });
    });

    return {
      success: true,
      restoredStoresCount: targetStoreNames.length,
      recordsCount
    };
  }
}
