import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';

export class ExerciseRepository extends BaseRepository {
  constructor() {
    super(STORES.EXERCISES);
  }

  /**
   * Inicializa catálogo padrão de exercícios no IndexedDB a partir de data/exercises.json se ainda não populado
   * @param {object[]} initialExercises
   */
  async seedCatalogIfEmpty(initialExercises) {
    const all = await this.getAll();
    if (all.length === 0 && Array.isArray(initialExercises) && initialExercises.length > 0) {
      const db = await openDatabase();
      const transaction = db.transaction([STORES.EXERCISES], 'readwrite');
      const store = transaction.objectStore(STORES.EXERCISES);
      initialExercises.forEach((ex) => {
        store.put({
          ...ex,
          profileId: null // exercício padrão global
        });
      });
      return new Promise((resolve) => {
        transaction.oncomplete = () => resolve(true);
      });
    }
    return false;
  }

  /**
   * Obtém todos os exercícios disponíveis para um perfil (exercícios globais + customizados do perfil)
   * @param {string|null} profileId
   * @returns {Promise<object[]>}
   */
  async getAvailableExercises(profileId = null) {
    const all = await this.getAll();
    return all.filter((ex) => !ex.profileId || ex.profileId === profileId);
  }

  /**
   * Cadastra exercício customizado do perfil
   * @param {string} profileId
   * @param {object} exerciseData
   * @returns {Promise<object>}
   */
  async createCustomExercise(profileId, exerciseData) {
    if (!profileId) throw new Error('profileId obrigatório para exercício customizado.');
    const id = exerciseData.id || `custom-${Date.now()}`;
    const exercise = {
      ...exerciseData,
      id,
      profileId,
      isCustom: true
    };
    await this.put(exercise);
    return exercise;
  }
}
