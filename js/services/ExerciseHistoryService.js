import { ProgressionEngine } from './ProgressionEngine.js';

/**
 * Serviço de Histórico Independente por Exercício (Seção 7 & 11)
 * Consulta estritamente pelo exerciseId efetivamente executado (nunca pelo nome nem pela posição na ficha).
 * Nunca copia cargas entre exercícios diferentes e apresenta estado explícito de primeira execução.
 */
export class ExerciseHistoryService {
  /**
   * Calcula o resumo histórico individual de um exerciseId a partir das sessões e PRs do perfil
   * @param {string} exerciseId
   * @param {object[]} sessions - Histórico de sessões do perfil (completed / partial)
   * @param {object[]} personalRecords - PRs do perfil
   * @param {object|null} [currentPrescription] - Prescrição opcional para calcular sugestão de progressão
   * @param {object|null} [exerciseMeta] - Metadados do catálogo (loadMode, recordType, name)
   * @param {object|null} [preference] - Preferência salva do perfil (equipmentLabel etc.)
   * @returns {object}
   */
  static getExerciseHistory(
    exerciseId,
    sessions = [],
    personalRecords = [],
    currentPrescription = null,
    exerciseMeta = null,
    preference = null
  ) {
    if (!exerciseId) {
      return ExerciseHistoryService._emptyState(exerciseId, preference);
    }

    // Considera apenas sessões concluídas ou parciais, ordenadas da mais recente para a mais antiga
    const validSessions = (sessions || [])
      .filter((s) => s.status === 'completed' || s.status === 'partial')
      .sort((a, b) => new Date(b.endTime || b.startTime || b.date) - new Date(a.endTime || a.startTime || a.date));

    const executions = [];
    const recentPainReports = [];
    let totalCompletedSets = 0;

    for (const session of validSessions) {
      // Coleta TODOS os segmentos desta sessão que executaram exatamente este exerciseId
      const matchingExercises = (session.exercises || []).filter((ex) => ex.exerciseId === exerciseId);
      if (matchingExercises.length === 0) continue;

      const completedSetsInSession = [];
      let equipmentLabel = null;
      let prescriptionUsed = null;
      let loadModeUsed = exerciseMeta?.loadMode || null;

      for (const seg of matchingExercises) {
        if (!equipmentLabel && seg.equipmentLabel) equipmentLabel = seg.equipmentLabel;
        if (!prescriptionUsed && seg.prescription) prescriptionUsed = seg.prescription;
        if (!loadModeUsed && seg.loadMode) loadModeUsed = seg.loadMode;

        const sets = (seg.sets || []).filter(
          (st) => st.completed && (!st.exerciseId || st.exerciseId === exerciseId)
        );
        for (const st of sets) {
          completedSetsInSession.push(st);
          if (st.painReported) {
            recentPainReports.push({
              date: session.date,
              sessionId: session.id,
              painReported: st.painReported
            });
          }
        }
      }

      if (completedSetsInSession.length === 0) continue;

      totalCompletedSets += completedSetsInSession.length;
      const workSets = completedSetsInSession.filter((s) => (s.setType || 'work') === 'work');
      const targetSets = workSets.length > 0 ? workSets : completedSetsInSession;

      const weights = targetSets.map((s) => s.weight).filter((v) => v !== null && v !== undefined && !isNaN(v)).map(Number);
      const repsList = targetSets.map((s) => s.reps).filter((v) => v !== null && v !== undefined && !isNaN(v)).map(Number);
      const durations = targetSets.map((s) => s.durationSeconds).filter((v) => v !== null && v !== undefined && !isNaN(v)).map(Number);
      const rirs = targetSets.map((s) => s.rir).filter((v) => v !== null && v !== undefined && !isNaN(v)).map(Number);

      executions.push({
        sessionId: session.id,
        date: session.date,
        dayName: session.dayName,
        equipmentLabel,
        loadMode: loadModeUsed,
        prescription: prescriptionUsed,
        sets: completedSetsInSession,
        workSetsCount: workSets.length,
        maxWeight: weights.length > 0 ? Math.max(...weights) : null,
        avgReps: repsList.length > 0 ? Number((repsList.reduce((a, b) => a + b, 0) / repsList.length).toFixed(1)) : null,
        lastReps: repsList.length > 0 ? repsList[repsList.length - 1] : null,
        maxDurationSeconds: durations.length > 0 ? Math.max(...durations) : null,
        avgRir: rirs.length > 0 ? Number((rirs.reduce((a, b) => a + b, 0) / rirs.length).toFixed(1)) : null,
        hasPain: completedSetsInSession.some((s) => Boolean(s.painReported))
      });
    }

    const pr = (personalRecords || []).find((r) => r.exerciseId === exerciseId) || null;

    if (executions.length === 0) {
      return {
        ...ExerciseHistoryService._emptyState(exerciseId, preference),
        personalRecord: pr
      };
    }

    const last = executions[0];
    const effectivePrescription = currentPrescription || last.prescription || { sets: last.sets.length, repsMin: 8, repsMax: 12 };
    const effectiveLoadMode = exerciseMeta?.loadMode || last.loadMode || 'per-dumbbell';

    const progression = ProgressionEngine.evaluateProgress(
      effectivePrescription,
      last.sets,
      effectiveLoadMode,
      { expectedExerciseId: exerciseId }
    );

    return {
      exerciseId,
      isFirstExecution: false,
      totalSessions: executions.length,
      totalCompletedSets,
      lastSessionDate: last.date,
      lastWeight: last.maxWeight,
      lastReps: last.lastReps,
      lastAvgReps: last.avgReps,
      lastDurationSeconds: last.maxDurationSeconds,
      lastRir: last.avgRir,
      lastSets: last.sets,
      lastEquipmentLabel: last.equipmentLabel || preference?.equipmentLabel || '',
      personalRecord: pr,
      recentPainReports,
      hasRecentPain: recentPainReports.length > 0,
      progression,
      recentHistory: executions.slice(0, 6)
    };
  }

  /**
   * Retorna conjunto de exerciseIds que tiveram relato de dor recente nas sessões do perfil
   */
  static getExercisesWithRecentPain(sessions = [], daysWindow = 30) {
    const painSet = new Set();
    const cutoff = new Date(Date.now() - daysWindow * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    for (const session of sessions || []) {
      if (session.status === 'cancelled') continue;
      if (session.date && session.date < cutoff) continue;
      for (const ex of session.exercises || []) {
        if ((ex.sets || []).some((s) => Boolean(s.painReported))) {
          painSet.add(ex.exerciseId);
        }
      }
    }

    return painSet;
  }

  static _emptyState(exerciseId, preference = null) {
    return {
      exerciseId,
      isFirstExecution: true,
      totalSessions: 0,
      totalCompletedSets: 0,
      lastSessionDate: null,
      lastWeight: null,
      lastReps: null,
      lastAvgReps: null,
      lastDurationSeconds: null,
      lastRir: null,
      lastSets: [],
      lastEquipmentLabel: preference?.equipmentLabel || '',
      personalRecord: null,
      recentPainReports: [],
      hasRecentPain: false,
      progression: {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Primeira execução registrada',
        explanation: 'Sem histórico anterior para este exercício. Inicie com carga conservadora priorizando técnica e controle; não copie cargas de outro aparelho.'
      },
      recentHistory: []
    };
  }
}
