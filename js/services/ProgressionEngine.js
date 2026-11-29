/**
 * Motor Determinístico de Progressão de Carga do Treine-me (Seção 18)
 * Calcula sugestões transparentes e justificadas sem alterar cargas automaticamente.
 */

export class ProgressionEngine {
  /**
   * Avalia o desempenho recente de um exercício e gera recomendação de carga
   * @param {object} exercisePrescription - Prescrição (sets, repsMin, repsMax, targetRirMin, targetRirMax, restSeconds)
   * @param {object[]} recentWorkSets - Séries de trabalho concluídas do exercício na última sessão
   * @param {string} loadMode - 'per-dumbbell' | 'total-weight' | 'machine' | 'bodyweight' | 'duration'
   * @returns {{action: 'increase'|'maintain'|'deload'|'pain_warning', recommendedLoadChange: number, reason: string, explanation: string}}
   */
  static evaluateProgress(exercisePrescription, recentWorkSets, loadMode = 'per-dumbbell') {
    if (!exercisePrescription || !Array.isArray(recentWorkSets) || recentWorkSets.length === 0) {
      return {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Dados insuficientes',
        explanation: 'Complete uma sessão completa com este exercício para calcular sugestões de progressão.'
      };
    }

    // Filtra apenas séries de trabalho concluídas
    const completedWorkSets = recentWorkSets.filter((s) => s.setType === 'work' && s.completed);

    if (completedWorkSets.length === 0) {
      return {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Nenhuma série de trabalho concluída',
        explanation: 'Séries incompletas ou apenas aquecimento não são elegíveis para cálculo de progressão.'
      };
    }

    // 1. REGRA DE SEGURANÇA: Verificação de Dor ou Desconforto
    const hasPain = completedWorkSets.some((s) => Boolean(s.painReported));
    if (hasPain) {
      return {
        action: 'pain_warning',
        recommendedLoadChange: 0,
        reason: 'Desconforto ou dor relatado',
        explanation: 'Progressão suspensa devido a relato de dor. Priorize a recuperação, verifique a biomecânica ou substitua o exercício se o incômodo persistir.'
      };
    }

    const { repsMin = 8, repsMax = 12, targetRirMin = 1, targetRirMax = 3 } = exercisePrescription;

    // Menor incremento pelo tipo de equipamento
    let loadStep = 1; // kg
    if (loadMode === 'per-dumbbell') loadStep = 1; // 1kg por halter
    else if (loadMode === 'total-weight') loadStep = 2; // 1kg cada lado na barra
    else if (loadMode === 'machine') loadStep = 2.5; // placa de máquina

    const targetSetsCount = exercisePrescription.sets || completedWorkSets.length;
    const completedAllTargetSets = completedWorkSets.length >= targetSetsCount;

    // Todas as séries atingiram o teto de repetições?
    const allHitMaxReps = completedWorkSets.every((s) => s.reps >= repsMax);
    // Alguma série ficou abaixo do piso de repetições?
    const anyBelowMinReps = completedWorkSets.some((s) => s.reps < repsMin);

    // Média de RIR declarado (ignora nulo/ausente, pois RIR ausente não deve ser interpretado como zero)
    const validRirSets = completedWorkSets.filter((s) => s.rir !== null && s.rir !== undefined && !isNaN(s.rir));
    const avgRir = validRirSets.length > 0
      ? validRirSets.reduce((sum, s) => sum + Number(s.rir), 0) / validRirSets.length
      : null;

    // 2. REGRA DE AUMENTO DE CARGA
    if (completedAllTargetSets && allHitMaxReps) {
      // Se RIR for informado, confere se ainda tinha reserva técnica
      const rirAllowsIncrease = avgRir === null || avgRir >= (targetRirMin || 1);
      if (rirAllowsIncrease) {
        return {
          action: 'increase',
          recommendedLoadChange: loadStep,
          reason: `Meta máxima atingida (${repsMax} reps em todas as séries)`,
          explanation: `Você completou todas as ${completedWorkSets.length} séries de trabalho no topo da faixa planejada (${repsMax} reps). Sugestão de aumento de +${loadStep} kg na próxima sessão mantendo a boa técnica.`
        };
      }
    }

    // 3. REGRA DE REAVALIAÇÃO OU DELOAD
    if (anyBelowMinReps || (avgRir !== null && avgRir === 0 && anyBelowMinReps)) {
      return {
        action: 'deload',
        recommendedLoadChange: -loadStep,
        reason: 'Repetições abaixo da faixa prescrita',
        explanation: `Uma ou mais séries ficaram abaixo de ${repsMin} reps. Sugerimos manter ou reduzir levemente a carga (-${loadStep} kg) para priorizar a qualidade do movimento e consolidar as repetições.`
      };
    }

    // 4. REGRA DE MANUTENÇÃO
    const avgReps = completedWorkSets.reduce((sum, s) => sum + (s.reps || 0), 0) / completedWorkSets.length;
    return {
      action: 'maintain',
      recommendedLoadChange: 0,
      reason: 'Evolução dentro da faixa programada',
      explanation: `Desempenho consistente (média de ${avgReps.toFixed(1)} reps dentro da faixa ${repsMin}-${repsMax}). Mantenha a carga atual e busque progredir nas repetições até atingir ${repsMax} reps em todas as séries.`
    };
  }
}
