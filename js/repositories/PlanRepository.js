import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class PlanRepository extends BaseRepository {
  constructor() {
    super(STORES.PLANS);
  }

  /**
   * Salva ou atualiza uma ficha de treino
   * @param {string} profileId
   * @param {object} planData
   * @returns {Promise<object>}
   */
  async savePlan(profileId, planData) {
    if (!profileId) throw new Error('profileId obrigatório para salvar ficha.');
    const planId = planData.id || planData.planId || generateUUID();
    const now = new Date().toISOString();

    // Se estiver ativando, desativa os outros
    if (planData.isActive !== false) {
      const existing = await this.getAllByProfile(profileId);
      for (const item of existing) {
        if (item.isActive && item.id !== planId) {
          item.isActive = false;
          await this.put(item);
        }
      }
    }

    const plan = {
      id: planId,
      planId,
      profileId,
      version: planData.version || 1,
      name: planData.name || 'Ficha de Treino',
      description: planData.description || '',
      durationWeeks: planData.durationWeeks || 8,
      startDate: planData.startDate || now.split('T')[0],
      endDate: planData.endDate || null,
      isActive: planData.isActive !== false,
      phases: planData.phases || [],
      days: planData.days || [],
      createdAt: planData.createdAt || now,
      updatedAt: now
    };

    await this.put(plan);
    return plan;
  }

  /**
   * Obtém a ficha ativa do perfil
   * @param {string} profileId
   * @returns {Promise<object|null>}
   */
  async getActivePlan(profileId) {
    const list = await this.getAllByProfile(profileId);
    const active = list.find((p) => p.isActive);
    if (active) return active;
    if (list.length > 0) {
      return list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0];
    }
    return null;
  }

  /**
   * Duplica ficha para versionamento ou novos ciclos
   * @param {string} profileId
   * @param {string} planId
   * @param {string} newName
   * @returns {Promise<object>}
   */
  async duplicatePlan(profileId, planId, newName) {
    const original = await this.getById(planId);
    if (!original || original.profileId !== profileId) {
      throw new Error('Ficha original não encontrada ou pertence a outro perfil.');
    }

    const cloned = JSON.parse(JSON.stringify(original));
    cloned.id = generateUUID();
    cloned.planId = cloned.id;
    cloned.name = newName || `${original.name} (Cópia)`;
    cloned.version = (original.version || 1) + 1;
    cloned.isActive = false;
    cloned.createdAt = new Date().toISOString();
    cloned.updatedAt = cloned.createdAt;

    await this.put(cloned);
    return cloned;
  }
}
