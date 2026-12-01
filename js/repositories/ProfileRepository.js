import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';
import { hashPin, verifyPin } from '../security/crypto.js';

export class ProfileRepository extends BaseRepository {
  constructor() {
    super(STORES.PROFILES);
  }

  /**
   * Cria novo perfil
   * @param {object} profileData
   * @param {string|null} pin - PIN opcional
   * @returns {Promise<object>}
   */
  async createProfile(profileData, pin = null) {
    const id = profileData.id || generateUUID();
    const now = new Date().toISOString();

    let pinSecurity = null;
    if (pin) {
      pinSecurity = await hashPin(pin);
    }

    const profile = {
      id,
      displayName: profileData.displayName || 'Atleta',
      age: profileData.age !== undefined ? profileData.age : null,
      heightCm: profileData.heightCm !== undefined ? profileData.heightCm : null,
      weightKg: profileData.weightKg !== undefined ? profileData.weightKg : null,
      gender: profileData.gender || null,
      unitSystem: profileData.unitSystem || 'metric',
      experienceLevel: profileData.experienceLevel || null,
      weeklyFrequency: profileData.weeklyFrequency || null,
      sessionDurationMinutes: profileData.sessionDurationMinutes || null,
      availableEquipment: profileData.availableEquipment || [],
      limitations: profileData.limitations || [],
      preferences: profileData.preferences || [],
      sleepHours: profileData.sleepHours || null,
      hasPin: Boolean(pinSecurity),
      pinSecurity: pinSecurity, // { hash, salt, iterations }
      isArchived: false,
      createdAt: now,
      updatedAt: now
    };

    await this.put(profile);
    return profile;
  }

  /**
   * Obtém lista de perfis ativos (sem expor hash de PIN)
   * @returns {Promise<object[]>}
   */
  async listActiveProfiles() {
    const all = await this.getAll();
    return all
      .filter((p) => !p.isArchived)
      .map(({ pinSecurity, ...safeProfile }) => safeProfile);
  }

  /**
   * Valida o PIN do perfil
   * @param {string} profileId
   * @param {string} pin
   * @returns {Promise<boolean>}
   */
  async checkPin(profileId, pin) {
    const profile = await this.getById(profileId);
    if (!profile) return false;
    if (!profile.hasPin || !profile.pinSecurity) return true;

    return verifyPin(
      pin,
      profile.pinSecurity.hash,
      profile.pinSecurity.salt,
      profile.pinSecurity.iterations
    );
  }

  /**
   * Altera ou remove PIN de um perfil
   * @param {string} profileId
   * @param {string|null} newPin
   * @returns {Promise<boolean>}
   */
  async updatePin(profileId, newPin) {
    const profile = await this.getById(profileId);
    if (!profile) throw new Error('Perfil não encontrado.');

    if (newPin) {
      profile.pinSecurity = await hashPin(newPin);
      profile.hasPin = true;
    } else {
      profile.pinSecurity = null;
      profile.hasPin = false;
    }

    profile.updatedAt = new Date().toISOString();
    await this.put(profile);
    return true;
  }

  /**
   * Exclui perfil e remove de maneira transacional todos os registros associados em todos os object stores!
   * @param {string} profileId
   * @returns {Promise<boolean>}
   */
  async deleteProfileCascade(profileId) {
    if (!profileId) throw new Error('ID do perfil é obrigatório.');

    const db = await openDatabase();
    const storesToClean = [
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
      STORES.PROGRESS_PHOTOS,
      STORES.DAILY_LOGS,
      STORES.PERSONAL_RECORDS,
      STORES.GOALS,
      STORES.WEEKLY_REPORTS,
      STORES.TRAINING_UPDATES,
      STORES.IMPORT_HISTORY
    ];

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storesToClean, 'readwrite');
      transaction.onerror = (e) => reject(e.target.error);
      transaction.oncomplete = () => resolve(true);

      // Remove perfil
      transaction.objectStore(STORES.PROFILES).delete(profileId);

      // Remove demais entidades com índice profileId
      storesToClean.slice(1).forEach((storeName) => {
        const store = transaction.objectStore(storeName);
        if (store.indexNames.contains('profileId')) {
          const index = store.index('profileId');
          const req = index.getAllKeys(IDBKeyRange.only(profileId));
          req.onsuccess = (e) => {
            const keys = e.target.result || [];
            keys.forEach((key) => store.delete(key));
          };
        }
      });
    });
  }
}
