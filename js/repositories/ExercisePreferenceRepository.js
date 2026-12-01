import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

/**
 * Repositório de Preferências de Exercícios e Histórico de Substituições por Perfil
 * Armazena favoritos, alternativas preferidas por exercício, exercícios evitados,
 * rótulos opcionais de aparelhos/máquinas e log auditável de substituições.
 */
export class ExercisePreferenceRepository extends BaseRepository {
  constructor() {
    super(STORES.EXERCISE_PREFERENCES);
  }

  _key(profileId, exerciseId) {
    return `${profileId}:${exerciseId}`;
  }

  async getPreference(profileId, exerciseId) {
    if (!profileId || !exerciseId) return null;
    const record = await this.getById(this._key(profileId, exerciseId));
    return record || null;
  }

  async getAllPreferencesMap(profileId) {
    if (!profileId) {
      throw new Error('profileId obrigatório para consultar preferências de exercícios.');
    }
    const list = await this.getAllByProfile(profileId);
    const map = new Map();
    list.forEach((item) => map.set(item.exerciseId, item));
    return map;
  }

  async _upsert(profileId, exerciseId, updater) {
    if (!profileId || !exerciseId) {
      throw new Error('profileId e exerciseId são obrigatórios.');
    }
    const id = this._key(profileId, exerciseId);
    const existing = (await this.getById(id)) || {
      id,
      profileId,
      exerciseId,
      isFavorite: false,
      isAvoided: false,
      avoidReason: '',
      preferredAlternativeIds: [],
      equipmentLabel: '',
      notes: ''
    };
    const next = updater(existing);
    return this.put(next);
  }

  /**
   * Alterna ou define favorito de um exercício para o perfil
   */
  async toggleFavorite(profileId, exerciseId, forcedValue = null) {
    return this._upsert(profileId, exerciseId, (pref) => ({
      ...pref,
      isFavorite: forcedValue !== null ? Boolean(forcedValue) : !pref.isFavorite
    }));
  }

  /**
   * Marca ou desmarca exercício como evitado pelo perfil
   */
  async setAvoided(profileId, exerciseId, isAvoided, reason = '') {
    return this._upsert(profileId, exerciseId, (pref) => ({
      ...pref,
      isAvoided: Boolean(isAvoided),
      avoidReason: isAvoided ? (reason || pref.avoidReason || '') : ''
    }));
  }

  /**
   * Adiciona alternativa favorita vinculada a um exercício original (Opção C)
   */
  async addPreferredAlternative(profileId, originalExerciseId, alternativeExerciseId) {
    if (!alternativeExerciseId || originalExerciseId === alternativeExerciseId) {
      throw new Error('Alternativa inválida.');
    }
    return this._upsert(profileId, originalExerciseId, (pref) => {
      const current = Array.isArray(pref.preferredAlternativeIds) ? pref.preferredAlternativeIds : [];
      const next = [alternativeExerciseId, ...current.filter((id) => id !== alternativeExerciseId)];
      return {
        ...pref,
        preferredAlternativeIds: next
      };
    });
  }

  /**
   * Remove alternativa favorita de um exercício
   */
  async removePreferredAlternative(profileId, originalExerciseId, alternativeExerciseId) {
    return this._upsert(profileId, originalExerciseId, (pref) => ({
      ...pref,
      preferredAlternativeIds: (pref.preferredAlternativeIds || []).filter((id) => id !== alternativeExerciseId)
    }));
  }

  /**
   * Salva rótulo opcional do aparelho/máquina utilizado para este exercício
   * (evita comparações indevidas entre máquinas de marcas/biomecânicas diferentes)
   */
  async setEquipmentLabel(profileId, exerciseId, equipmentLabel) {
    return this._upsert(profileId, exerciseId, (pref) => ({
      ...pref,
      equipmentLabel: String(equipmentLabel || '').trim()
    }));
  }

  /**
   * Registra evento auditável de substituição no store SUBSTITUTION_HISTORY
   */
  async logSubstitution(profileId, substitutionData) {
    if (!profileId) throw new Error('profileId obrigatório para registrar substituição.');
    const db = await openDatabase();
    const now = new Date().toISOString();
    const record = {
      id: substitutionData.id || generateUUID(),
      profileId,
      sessionId: substitutionData.sessionId || null,
      planId: substitutionData.planId || null,
      planVersion: substitutionData.planVersion || null,
      dayId: substitutionData.dayId || null,
      fromExerciseId: substitutionData.fromExerciseId,
      fromExerciseName: substitutionData.fromExerciseName || '',
      toExerciseId: substitutionData.toExerciseId,
      toExerciseName: substitutionData.toExerciseName || '',
      scope: substitutionData.scope || 'session', // 'session' | 'permanent' | 'favorite'
      reason: substitutionData.reason || '',
      setsCompletedBefore: Number(substitutionData.setsCompletedBefore || 0),
      remainingSetsAssigned: Number(substitutionData.remainingSetsAssigned || 0),
      isReturnToOriginal: Boolean(substitutionData.isReturnToOriginal),
      createdAt: now
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.SUBSTITUTION_HISTORY], 'readwrite');
      const store = tx.objectStore(STORES.SUBSTITUTION_HISTORY);
      const req = store.put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Consulta histórico de substituições do perfil (opcionalmente filtrado por período)
   */
  async getSubstitutionHistory(profileId, { startDate = null, endDate = null } = {}) {
    if (!profileId) {
      throw new Error('profileId obrigatório para consultar histórico de substituições.');
    }
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.SUBSTITUTION_HISTORY], 'readonly');
      const store = tx.objectStore(STORES.SUBSTITUTION_HISTORY);
      const index = store.index('profileId');
      const req = index.getAll(IDBKeyRange.only(profileId));
      req.onsuccess = (e) => {
        let list = e.target.result || [];
        if (startDate) {
          list = list.filter((item) => (item.createdAt || '').slice(0, 10) >= startDate);
        }
        if (endDate) {
          list = list.filter((item) => (item.createdAt || '').slice(0, 10) <= endDate);
        }
        list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        resolve(list);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }
}
