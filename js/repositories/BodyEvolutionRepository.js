import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class BodyEvolutionRepository extends BaseRepository {
  constructor() {
    super(STORES.BODY_MEASUREMENTS);
  }

  // --- PESAGEM ---
  async addWeight(profileId, weightKg, date = null, notes = '') {
    if (!profileId) throw new Error('profileId obrigatório.');
    if (!weightKg || isNaN(weightKg) || weightKg <= 0) {
      throw new Error('Peso em kg inválido.');
    }
    const id = generateUUID();
    const entryDate = date || new Date().toISOString().split('T')[0];
    const timestamp = new Date().toISOString();

    const record = {
      id,
      profileId,
      type: 'weight',
      weightKg: Number(weightKg),
      date: entryDate,
      notes,
      createdAt: timestamp
    };

    await this.put(record);
    return record;
  }

  async getWeightHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list
      .filter((item) => item.type === 'weight' && item.weightKg)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  // --- CIRCUNFERÊNCIAS CORPORAIS ---
  async addCircumferences(profileId, measurements, date = null, notes = '') {
    if (!profileId) throw new Error('profileId obrigatório.');
    const id = generateUUID();
    const entryDate = date || new Date().toISOString().split('T')[0];
    const timestamp = new Date().toISOString();

    const record = {
      id,
      profileId,
      type: 'circumferences',
      date: entryDate,
      measurements, // { shoulders, chest, waist, hips, rightArm, leftArm, rightThigh, leftThigh, rightCalf, leftCalf }
      notes,
      createdAt: timestamp
    };

    await this.put(record);
    return record;
  }

  async getCircumferenceHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list
      .filter((item) => item.type === 'circumferences')
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }

  // --- FOTOS DE EVOLUÇÃO (Store: PROGRESS_PHOTOS) ---
  async saveProgressPhoto(profileId, pose, imageBase64, date = null, notes = '') {
    if (!profileId) throw new Error('profileId obrigatório.');
    const db = await openDatabase();
    const id = generateUUID();
    const entryDate = date || new Date().toISOString().split('T')[0];
    const timestamp = new Date().toISOString();

    const photo = {
      id,
      profileId,
      pose, // 'front' | 'side' | 'back' | 'other'
      imageBase64,
      date: entryDate,
      notes,
      createdAt: timestamp
    };

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORES.PROGRESS_PHOTOS], 'readwrite');
      const store = transaction.objectStore(STORES.PROGRESS_PHOTOS);
      const req = store.put(photo);
      req.onsuccess = () => resolve(photo);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async getProgressPhotos(profileId) {
    if (!profileId) return [];
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORES.PROGRESS_PHOTOS], 'readonly');
      const store = transaction.objectStore(STORES.PROGRESS_PHOTOS);
      const index = store.index('profileId');
      const req = index.getAll(IDBKeyRange.only(profileId));
      req.onsuccess = (e) => {
        const list = e.target.result || [];
        resolve(list.sort((a, b) => new Date(b.date) - new Date(a.date)));
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  // --- RECORDES PESSOAIS (Store: PERSONAL_RECORDS) ---
  async checkAndUpdatePersonalRecord(profileId, exerciseId, exerciseName, weightKg, reps) {
    if (!profileId || !exerciseId || !weightKg) return null;
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORES.PERSONAL_RECORDS], 'readwrite');
      const store = transaction.objectStore(STORES.PERSONAL_RECORDS);
      const key = `${profileId}:${exerciseId}`;

      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        const isNewRecord = !existing || weightKg > existing.weightKg || (weightKg === existing.weightKg && reps > existing.reps);

        if (isNewRecord) {
          const newRecord = {
            id: key,
            profileId,
            exerciseId,
            exerciseName,
            weightKg,
            reps,
            date: new Date().toISOString().split('T')[0],
            previousWeightKg: existing ? existing.weightKg : null,
            previousReps: existing ? existing.reps : null,
            updatedAt: new Date().toISOString()
          };
          store.put(newRecord);
          resolve({ isRecord: true, record: newRecord });
        } else {
          resolve({ isRecord: false, record: existing });
        }
      };
      getReq.onerror = (e) => reject(e.target.error);
    });
  }

  async getPersonalRecords(profileId) {
    if (!profileId) return [];
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORES.PERSONAL_RECORDS], 'readonly');
      const store = transaction.objectStore(STORES.PERSONAL_RECORDS);
      const index = store.index('profileId');
      const req = index.getAll(IDBKeyRange.only(profileId));
      req.onsuccess = (e) => resolve(e.target.result || []);
      req.onerror = (e) => reject(e.target.error);
    });
  }
}
