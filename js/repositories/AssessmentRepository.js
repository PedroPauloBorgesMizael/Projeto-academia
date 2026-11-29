import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class AssessmentRepository extends BaseRepository {
  constructor() {
    super(STORES.PHYSICAL_ASSESSMENTS);
  }

  /**
   * Registra uma avaliação física e opcionalmente suas prioridades musculares vinculadas
   * @param {string} profileId
   * @param {object} assessmentData
   * @returns {Promise<object>}
   */
  async saveAssessment(profileId, assessmentData) {
    if (!profileId) throw new Error('profileId obrigatório para avaliação física.');

    const assessmentId = assessmentData.id || assessmentData.assessmentId || generateUUID();
    const now = new Date().toISOString();

    // Desmarca anteriores como current se esta for atual
    if (assessmentData.isCurrent !== false) {
      const existing = await this.getAllByProfile(profileId);
      for (const item of existing) {
        if (item.isCurrent) {
          item.isCurrent = false;
          await this.put(item);
        }
      }
    }

    const assessment = {
      id: assessmentId,
      assessmentId,
      profileId,
      version: assessmentData.version || 1,
      assessmentDate: assessmentData.assessmentDate || now.split('T')[0],
      source: assessmentData.source || { type: 'manual', name: 'Usuário' },
      primaryObjectives: assessmentData.primaryObjectives || [],
      secondaryObjectives: assessmentData.secondaryObjectives || [],
      userObjectivesDescription: assessmentData.userObjectivesDescription || '',
      observedFeatures: assessmentData.observedFeatures || [],
      strengths: assessmentData.strengths || [],
      developmentPriorities: assessmentData.developmentPriorities || [],
      proportionNotes: assessmentData.proportionNotes || '',
      suggestedStrategy: assessmentData.suggestedStrategy || '',
      trainingRecommendations: assessmentData.trainingRecommendations || [],
      recoveryRecommendations: assessmentData.recoveryRecommendations || [],
      assessmentLimitations: assessmentData.assessmentLimitations || [],
      nextReviewDate: assessmentData.nextReviewDate || null,
      isCurrent: assessmentData.isCurrent !== false,
      createdAt: now
    };

    await this.put(assessment);

    // Salva prioridades musculares individuais no store MUSCLE_PRIORITIES para consultas otimizadas
    if (Array.isArray(assessmentData.developmentPriorities)) {
      const db = await openDatabase();
      const transaction = db.transaction([STORES.MUSCLE_PRIORITIES], 'readwrite');
      const store = transaction.objectStore(STORES.MUSCLE_PRIORITIES);

      assessmentData.developmentPriorities.forEach((priority) => {
        const item = {
          id: `${profileId}:${assessmentId}:${priority.muscleId}`,
          profileId,
          assessmentId,
          muscleId: priority.muscleId,
          priority: priority.priority,
          justification: priority.justification || '',
          suggestedStrategy: priority.suggestedStrategy || '',
          notes: priority.notes || '',
          createdAt: now
        };
        store.put(item);
      });
    }

    return assessment;
  }

  /**
   * Obtém a avaliação física vigente para o perfil
   * @param {string} profileId
   * @returns {Promise<object|null>}
   */
  async getCurrentAssessment(profileId) {
    const list = await this.getAllByProfile(profileId);
    const current = list.find((a) => a.isCurrent);
    if (current) return current;
    // Se não houver marcada como isCurrent, retorna a mais recente por data
    if (list.length > 0) {
      return list.sort((a, b) => new Date(b.assessmentDate) - new Date(a.assessmentDate))[0];
    }
    return null;
  }

  /**
   * Obtém histórico completo de avaliações físicas ordenado por data
   * @param {string} profileId
   * @returns {Promise<object[]>}
   */
  async getAssessmentHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list.sort((a, b) => new Date(b.assessmentDate) - new Date(a.assessmentDate));
  }
}
