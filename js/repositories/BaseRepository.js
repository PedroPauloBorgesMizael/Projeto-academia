import { openDatabase } from '../database/db.js';

/**
 * Classe Base de Repositório para IndexedDB com isolamento obrigatório de perfil
 */
export class BaseRepository {
  constructor(storeName) {
    this.storeName = storeName;
  }

  /**
   * Executa operação genérica em transação do IndexedDB
   * @param {'readonly'|'readwrite'} mode
   * @param {function(IDBObjectStore): IDBRequest} callback
   * @returns {Promise<any>}
   */
  async execute(mode, callback) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], mode);
      const store = transaction.objectStore(this.storeName);

      transaction.onerror = (event) => reject(event.target.error);
      transaction.onabort = (event) => reject(event.target.error || new Error('Transação abortada.'));

      try {
        const request = callback(store);
        if (request) {
          request.onsuccess = (event) => resolve(event.target.result);
          request.onerror = (event) => reject(event.target.error);
        } else {
          transaction.oncomplete = () => resolve();
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Obtém item por ID direto
   * @param {string} id
   * @returns {Promise<any>}
   */
  async getById(id) {
    return this.execute('readonly', (store) => store.get(id));
  }

  /**
   * Insere ou atualiza item
   * @param {object} item
   * @returns {Promise<object>}
   */
  async put(item) {
    const timestamp = new Date().toISOString();
    if (!item.createdAt) {
      item.createdAt = timestamp;
    }
    item.updatedAt = timestamp;

    await this.execute('readwrite', (store) => store.put(item));
    return item;
  }

  /**
   * Remove item por ID
   * @param {string} id
   * @returns {Promise<boolean>}
   */
  async delete(id) {
    await this.execute('readwrite', (store) => store.delete(id));
    return true;
  }

  /**
   * Retorna todos os itens do store (uso restrito a dados globais ou de sistema)
   * @returns {Promise<any[]>}
   */
  async getAll() {
    return this.execute('readonly', (store) => store.getAll());
  }

  /**
   * Retorna todos os registros pertencentes estritamente a um profileId (Isolamento Garantido)
   * @param {string} profileId
   * @returns {Promise<any[]>}
   */
  async getAllByProfile(profileId) {
    if (!profileId) {
      throw new Error(`Acesso negado: profileId é obrigatório para consultar ${this.storeName}.`);
    }

    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);

      if (!store.indexNames.contains('profileId')) {
        reject(new Error(`O store ${this.storeName} não possui índice por profileId.`));
        return;
      }

      const index = store.index('profileId');
      const request = index.getAll(IDBKeyRange.only(profileId));

      request.onsuccess = (e) => resolve(e.target.result || []);
      request.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Remove todos os dados vinculados a um profileId específico
   * @param {string} profileId
   * @returns {Promise<number>} Quantidade de itens removidos
   */
  async deleteAllByProfile(profileId) {
    if (!profileId) {
      throw new Error(`profileId é obrigatório para exclusão em ${this.storeName}.`);
    }
    const items = await this.getAllByProfile(profileId);
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);

      items.forEach((item) => {
        store.delete(item.id);
      });

      transaction.oncomplete = () => resolve(items.length);
      transaction.onerror = (e) => reject(e.target.error);
    });
  }
}
