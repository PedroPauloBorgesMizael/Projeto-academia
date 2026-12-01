import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export const NATIVE_CATALOG_VERSION = '0.10.0';

export class ExerciseRepository extends BaseRepository {
  constructor() {
    super(STORES.EXERCISES);
  }

  /**
   * Inicializa catálogo padrão de exercícios no IndexedDB se ainda não populado
   * Mantido por retrocompatibilidade; delega para sincronização versionada segura.
   * @param {object[]} initialExercises
   */
  async seedCatalogIfEmpty(initialExercises) {
    return this.syncNativeCatalog(initialExercises, NATIVE_CATALOG_VERSION);
  }

  /**
   * Sincroniza o catálogo nativo versionado sem sobrescrever ou apagar exercícios customizados de nenhum perfil.
   * Preserva IDs existentes e adiciona/atualiza exercícios nativos (`profileId: null`).
   * @param {object[]} catalogExercises
   * @param {string} catalogVersion
   * @returns {Promise<{synced: boolean, added: number, updated: number, totalNative: number}>}
   */
  async syncNativeCatalog(catalogExercises, catalogVersion = NATIVE_CATALOG_VERSION) {
    if (!Array.isArray(catalogExercises) || catalogExercises.length === 0) {
      return { synced: false, added: 0, updated: 0, totalNative: 0 };
    }

    const existing = await this.getAll();
    const existingById = new Map(existing.map((item) => [item.id, item]));

    let added = 0;
    let updated = 0;
    const toWrite = [];

    for (const ex of catalogExercises) {
      if (!ex || !ex.id) continue;
      const current = existingById.get(ex.id);

      // Nunca sobrescreve um exercício personalizado pertencente a um usuário
      if (current && current.profileId) {
        continue;
      }

      const normalized = {
        ...ex,
        id: ex.id,
        exerciseId: ex.exerciseId || ex.id,
        profileId: null,
        isCustom: false,
        origin: 'native',
        catalogVersion: ex.catalogVersion || catalogVersion
      };

      if (!current) {
        added++;
        toWrite.push(normalized);
      } else if (
        current.catalogVersion !== normalized.catalogVersion ||
        !current.movementPattern ||
        !Array.isArray(current.alternatives) ||
        current.alternatives.length !== normalized.alternatives.length
      ) {
        updated++;
        toWrite.push({
          ...current,
          ...normalized,
          createdAt: current.createdAt || new Date().toISOString()
        });
      }
    }

    if (toWrite.length > 0) {
      const db = await openDatabase();
      const now = new Date().toISOString();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction([STORES.EXERCISES], 'readwrite');
        const store = transaction.objectStore(STORES.EXERCISES);
        transaction.onerror = (e) => reject(e.target.error);
        transaction.oncomplete = () => resolve(true);

        toWrite.forEach((item) => {
          store.put({
            ...item,
            createdAt: item.createdAt || now,
            updatedAt: now
          });
        });
      });
    }

    return {
      synced: toWrite.length > 0,
      added,
      updated,
      totalNative: catalogExercises.length
    };
  }

  /**
   * Obtém todos os exercícios disponíveis para um perfil (exercícios nativos globais + customizados do perfil ativo)
   * @param {string|null} profileId
   * @returns {Promise<object[]>}
   */
  async getAvailableExercises(profileId = null) {
    const all = await this.getAll();
    return all.filter((ex) => !ex.profileId || (profileId && ex.profileId === profileId));
  }

  /**
   * Retorna apenas exercícios personalizados criados pelo perfil informado (isolamento estrito)
   * @param {string} profileId
   * @returns {Promise<object[]>}
   */
  async getCustomExercisesByProfile(profileId) {
    if (!profileId) {
      throw new Error('profileId é obrigatório para consultar exercícios personalizados.');
    }
    const list = await this.getAllByProfile(profileId);
    return list.filter((ex) => ex.profileId === profileId);
  }

  /**
   * Busca exercício por ID respeitando o isolamento de perfil
   * @param {string} exerciseId
   * @param {string|null} profileId
   * @returns {Promise<object|null>}
   */
  async getExerciseForProfile(exerciseId, profileId = null) {
    if (!exerciseId) return null;
    const item = await this.getById(exerciseId);
    if (!item) return null;
    if (item.profileId && item.profileId !== profileId) {
      return null;
    }
    return item;
  }

  /**
   * Cadastra exercício customizado exclusivo do perfil
   * @param {string} profileId
   * @param {object} exerciseData
   * @returns {Promise<object>}
   */
  async createCustomExercise(profileId, exerciseData) {
    if (!profileId) throw new Error('profileId obrigatório para exercício customizado.');
    if (!exerciseData?.name || !exerciseData.name.trim()) {
      throw new Error('Nome do exercício é obrigatório.');
    }
    if (!exerciseData?.primaryMuscle) {
      throw new Error('Grupo muscular principal é obrigatório.');
    }

    const slugBase = exerciseData.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);

    const id = exerciseData.id || `custom-${slugBase || 'ex'}-${generateUUID().slice(0, 8)}`;
    const recordType = exerciseData.recordType || (exerciseData.loadMode === 'duration' ? 'duration' : 'reps');
    const loadMode = exerciseData.loadMode || (recordType === 'duration' ? 'duration' : 'per-dumbbell');
    const defaultUnit = exerciseData.defaultUnit || (recordType === 'duration' ? 'segundos' : (loadMode === 'bodyweight' ? 'reps' : 'kg'));

    const exercise = {
      id,
      exerciseId: id,
      name: exerciseData.name.trim(),
      alternativeNames: Array.isArray(exerciseData.alternativeNames)
        ? exerciseData.alternativeNames.filter(Boolean)
        : (typeof exerciseData.alternativeNames === 'string'
          ? exerciseData.alternativeNames.split(',').map((s) => s.trim()).filter(Boolean)
          : []),
      primaryMuscle: exerciseData.primaryMuscle,
      secondaryMuscles: Array.isArray(exerciseData.secondaryMuscles) ? exerciseData.secondaryMuscles : [],
      regionFocus: exerciseData.regionFocus || exerciseData.primaryMuscle,
      equipment: exerciseData.equipment || 'outros',
      movementPattern: exerciseData.movementPattern || 'empurrar-horizontal',
      loadMode,
      defaultUnit,
      isUnilateral: Boolean(exerciseData.isUnilateral),
      recordType,
      difficulty: exerciseData.difficulty || 'intermediario',
      instructions: exerciseData.instructions || '',
      precautions: exerciseData.precautions || '',
      alternatives: Array.isArray(exerciseData.alternatives) ? exerciseData.alternatives : [],
      image: exerciseData.image || 'assets/exercises/placeholder.svg',
      imageLicense: exerciseData.imageLicense || 'Treine-me Original Placeholder SVG (MIT)',
      profileId,
      isCustom: true,
      origin: 'custom'
    };

    await this.put(exercise);
    return exercise;
  }

  /**
   * Atualiza exercício customizado (somente se pertencer ao profileId informado; nunca altera catálogo nativo)
   * @param {string} profileId
   * @param {string} exerciseId
   * @param {object} patchData
   * @returns {Promise<object>}
   */
  async updateCustomExercise(profileId, exerciseId, patchData) {
    if (!profileId) throw new Error('profileId obrigatório.');
    const existing = await this.getById(exerciseId);
    if (!existing) throw new Error('Exercício não encontrado.');
    if (!existing.isCustom || existing.profileId !== profileId) {
      throw new Error('Apenas exercícios personalizados do próprio perfil podem ser editados.');
    }

    const updated = {
      ...existing,
      ...patchData,
      id: existing.id,
      exerciseId: existing.id,
      profileId,
      isCustom: true,
      origin: 'custom'
    };

    await this.put(updated);
    return updated;
  }

  /**
   * Exclui exercício customizado do perfil (nunca permite excluir exercícios nativos)
   * @param {string} profileId
   * @param {string} exerciseId
   * @returns {Promise<boolean>}
   */
  async deleteCustomExercise(profileId, exerciseId) {
    if (!profileId) throw new Error('profileId obrigatório.');
    const existing = await this.getById(exerciseId);
    if (!existing) return false;
    if (!existing.isCustom || existing.profileId !== profileId) {
      throw new Error('Não é permitido excluir exercícios do catálogo nativo ou de outro perfil.');
    }
    return this.delete(exerciseId);
  }
}
