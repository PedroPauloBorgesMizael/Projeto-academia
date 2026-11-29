import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class StrategyRepository extends BaseRepository {
  constructor() {
    super(STORES.TRAINING_STRATEGIES);
  }

  async saveStrategy(profileId, strategyData) {
    if (!profileId) throw new Error('profileId obrigatório para salvar estratégia.');
    const strategyId = strategyData.id || strategyData.strategyId || generateUUID();
    const now = new Date().toISOString();

    if (strategyData.isActive !== false) {
      const existing = await this.getAllByProfile(profileId);
      for (const item of existing) {
        if (item.isActive) {
          item.isActive = false;
          await this.put(item);
        }
      }
    }

    const strategy = {
      id: strategyId,
      strategyId,
      profileId,
      title: strategyData.title || 'Estratégia de Treinamento',
      split: strategyData.split || 'custom',
      splitDescription: strategyData.splitDescription || '',
      weeklyFrequency: strategyData.weeklyFrequency || 3,
      estimatedSessionDurationMinutes: strategyData.estimatedSessionDurationMinutes || 60,
      phases: strategyData.phases || [],
      progressionRules: strategyData.progressionRules || [],
      phaseAdvancementCriteria: strategyData.phaseAdvancementCriteria || '',
      recoveryRecommendations: strategyData.recoveryRecommendations || [],
      suggestedReviewDate: strategyData.suggestedReviewDate || null,
      isActive: strategyData.isActive !== false,
      createdAt: now
    };

    await this.put(strategy);
    return strategy;
  }

  async getActiveStrategy(profileId) {
    const list = await this.getAllByProfile(profileId);
    const active = list.find((s) => s.isActive);
    if (active) return active;
    if (list.length > 0) {
      return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
    }
    return null;
  }
}
