import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class GoalRepository extends BaseRepository {
  constructor() {
    super(STORES.GOALS);
  }

  async createGoal(profileId, goalData) {
    if (!profileId) throw new Error('profileId obrigatório.');
    const id = generateUUID();
    const now = new Date().toISOString();

    const goal = {
      id,
      profileId,
      type: goalData.type || 'consistency', // 'consistency' | 'weight' | 'exercise-load' | 'measurement'
      title: goalData.title || 'Nova Meta',
      initialValue: goalData.initialValue !== undefined ? goalData.initialValue : null,
      currentValue: goalData.currentValue !== undefined ? goalData.currentValue : (goalData.initialValue || null),
      targetValue: goalData.targetValue,
      unit: goalData.unit || '',
      exerciseId: goalData.exerciseId || null,
      targetDate: goalData.targetDate || null,
      status: 'in_progress', // 'in_progress' | 'completed' | 'abandoned'
      notes: goalData.notes || '',
      createdAt: now,
      updatedAt: now
    };

    await this.put(goal);
    return goal;
  }

  async updateGoalProgress(profileId, goalId, currentValue) {
    const goal = await this.getById(goalId);
    if (!goal || goal.profileId !== profileId) throw new Error('Meta não encontrada.');

    goal.currentValue = currentValue;
    if (goal.targetValue !== null && goal.targetValue !== undefined) {
      if (goal.initialValue !== null && goal.initialValue > goal.targetValue) {
        // Meta de redução (ex: peso)
        if (currentValue <= goal.targetValue) goal.status = 'completed';
      } else {
        // Meta de aumento (ex: carga, consistência)
        if (currentValue >= goal.targetValue) goal.status = 'completed';
      }
    }
    goal.updatedAt = new Date().toISOString();
    await this.put(goal);
    return goal;
  }
}
