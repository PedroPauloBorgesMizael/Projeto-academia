/**
 * Motor Determinístico de Progressão de Carga do Treine-me (v0.10.0)
 * Calcula sugestões transparentes e justificadas exclusivamente sobre dados comparáveis
 * do mesmo exerciseId, sem alterar cargas automaticamente e sem transferir cargas entre exercícios.
 */

export class ProgressionEngine {
  /**
   * Avalia o desempenho recente de um exercício e gera recomendação de progressão
   * @param {object} exercisePrescription - Prescrição (sets, repsMin, repsMax, durationSecondsMin, durationSecondsMax, targetRirMin, targetRirMax, restSeconds)
   * @param {object[]} recentWorkSets - Séries de trabalho concluídas do exercício na última sessão
   * @param {string} loadMode - 'per-dumbbell' | 'total-weight' | 'machine' | 'bodyweight' | 'bodyweight-plus-weight' | 'assisted' | 'duration'
   * @param {object} [options] - { expectedExerciseId?: string, equipmentLabel?: string }
   * @returns {{action: 'increase'|'maintain'|'deload'|'pain_warning'|'insufficient_data', recommendedLoadChange: number, recommendedDurationChange?: number, reason: string, explanation: string}}
   */
  static evaluateProgress(exercisePrescription, recentWorkSets, loadMode = 'per-dumbbell', options = {}) {
    if (!exercisePrescription || !Array.isArray(recentWorkSets) || recentWorkSets.length === 0) {
      return {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Dados insuficientes',
        explanation: 'Complete uma sessão completa com este exercício para calcular sugestões de progressão.'
      };
    }

    // Garante comparabilidade estrita por exerciseId quando informado
    let comparableSets = recentWorkSets;
    if (options.expectedExerciseId) {
      comparableSets = recentWorkSets.filter(
        (s) => !s.exerciseId || s.exerciseId === options.expectedExerciseId
      );
    } else {
      // Se houver múltiplos exerciseIds misturados acidentalmente, não assume equivalência de carga
      const distinctIds = new Set(recentWorkSets.map((s) => s.exerciseId).filter(Boolean));
      if (distinctIds.size > 1) {
        return {
          action: 'maintain',
          recommendedLoadChange: 0,
          reason: 'Dados não comparáveis',
          explanation: 'As séries pertencem a exercícios diferentes. O histórico e a progressão são avaliados de forma independente por exercício.'
        };
      }
    }

    // Filtra apenas séries de trabalho concluídas
    const completedWorkSets = comparableSets.filter((s) => (s.setType || 'work') === 'work' && s.completed);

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
        explanation: 'Progressão suspensa devido a relato de dor. Priorize a recuperação, não force aumento de carga e considere avaliação profissional caso o desconforto persista.'
      };
    }

    const targetSetsCount = exercisePrescription.sets || completedWorkSets.length;
    const completedAllTargetSets = completedWorkSets.length >= targetSetsCount;

    // 1b. Exercícios baseados em DURAÇÃO (ex.: Prancha Isométrica)
    if (loadMode === 'duration' || exercisePrescription.recordType === 'duration') {
      const durMin = exercisePrescription.durationSecondsMin || 30;
      const durMax = exercisePrescription.durationSecondsMax || 60;
      const validDurSets = completedWorkSets.filter((s) => s.durationSeconds !== null && s.durationSeconds !== undefined && !isNaN(s.durationSeconds));

      if (validDurSets.length === 0) {
        return {
          action: 'maintain',
          recommendedLoadChange: 0,
          reason: 'Dados insuficientes de duração',
          explanation: 'Registre o tempo sustentado em segundos nas séries concluídas para receber recomendações de progressão.'
        };
      }

      const allHitMaxDur = completedAllTargetSets && validDurSets.every((s) => Number(s.durationSeconds) >= durMax);
      const anyBelowMinDur = validDurSets.some((s) => Number(s.durationSeconds) < durMin);

      if (allHitMaxDur) {
        return {
          action: 'increase',
          recommendedLoadChange: 0,
          recommendedDurationChange: 5,
          reason: `Meta máxima de duração atingida (${durMax}s em todas as séries)`,
          explanation: `Você sustentou ${durMax}s em todas as ${validDurSets.length} séries. Sugestão de progredir +5s ou dificultar a alavanca na próxima sessão.`
        };
      }

      if (anyBelowMinDur) {
        return {
          action: 'deload',
          recommendedLoadChange: 0,
          recommendedDurationChange: -5,
          reason: 'Duração abaixo da faixa prescrita',
          explanation: `Algumas séries ficaram abaixo de ${durMin}s. Consolide o controle postural antes de ampliar o tempo.`
        };
      }

      const avgDur = validDurSets.reduce((sum, s) => sum + Number(s.durationSeconds), 0) / validDurSets.length;
      return {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Evolução dentro da faixa de duração',
        explanation: `Média de ${Math.round(avgDur)}s (faixa ${durMin}-${durMax}s). Busque acumular segundos adicionais com técnica estável.`
      };
    }

    // Exercícios baseados em REPETIÇÕES
    const validRepSets = completedWorkSets.filter((s) => s.reps !== null && s.reps !== undefined && !isNaN(s.reps));
    if (validRepSets.length === 0) {
      return {
        action: 'maintain',
        recommendedLoadChange: 0,
        reason: 'Dados insuficientes',
        explanation: 'Registre as repetições realizadas nas séries de trabalho para calcular sugestões de progressão.'
      };
    }

    const { repsMin = 8, repsMax = 12, targetRirMin = 1 } = exercisePrescription;

    // Menor incremento pelo tipo de equipamento
    let loadStep = 1; // kg
    if (loadMode === 'per-dumbbell') loadStep = 1; // 1kg por halter
    else if (loadMode === 'total-weight') loadStep = 2; // 1kg cada lado na barra
    else if (loadMode === 'machine') loadStep = 2.5; // placa de máquina
    else if (loadMode === 'bodyweight') loadStep = 0; // progredir por repetições ou carga adicional
    else if (loadMode === 'bodyweight-plus-weight') loadStep = 1;
    else if (loadMode === 'assisted') loadStep = -2.5; // menos assistência significa mais carga real

    const allHitMaxReps = validRepSets.every((s) => Number(s.reps) >= repsMax);
    const anyBelowMinReps = validRepSets.some((s) => Number(s.reps) < repsMin);

    // Média de RIR declarado (ignora nulo/ausente)
    const validRirSets = validRepSets.filter((s) => s.rir !== null && s.rir !== undefined && !isNaN(s.rir));
    const avgRir = validRirSets.length > 0
      ? validRirSets.reduce((sum, s) => sum + Number(s.rir), 0) / validRirSets.length
      : null;

    // 2. REGRA DE AUMENTO DE CARGA
    if (completedAllTargetSets && allHitMaxReps) {
      const rirAllowsIncrease = avgRir === null || avgRir >= (targetRirMin || 1);
      if (rirAllowsIncrease) {
        if (loadMode === 'bodyweight') {
          return {
            action: 'increase',
            recommendedLoadChange: 0,
            reason: `Meta máxima atingida (${repsMax} reps em todas as séries)`,
            explanation: `Você completou todas as ${validRepSets.length} séries no topo (${repsMax} reps). Considere adicionar carga extra ou avançar para uma variação mais desafiadora.`
          };
        }
        if (loadMode === 'assisted') {
          return {
            action: 'increase',
            recommendedLoadChange: loadStep,
            reason: `Meta máxima atingida (${repsMax} reps em todas as séries)`,
            explanation: `Você completou todas as ${validRepSets.length} séries no topo (${repsMax} reps). Sugestão de reduzir a assistência em ${Math.abs(loadStep)} kg na próxima sessão.`
          };
        }
        return {
          action: 'increase',
          recommendedLoadChange: loadStep,
          reason: `Meta máxima atingida (${repsMax} reps em todas as séries)`,
          explanation: `Você completou todas as ${validRepSets.length} séries de trabalho no topo da faixa planejada (${repsMax} reps). Sugestão de aumento de +${loadStep} kg na próxima sessão mantendo a boa técnica.`
        };
      }
    }

    // 3. REGRA DE REAVALIAÇÃO OU DELOAD
    if (anyBelowMinReps || (avgRir !== null && avgRir === 0 && anyBelowMinReps)) {
      const deloadDelta = loadMode === 'assisted' ? Math.abs(loadStep) : -Math.abs(loadStep);
      return {
        action: 'deload',
        recommendedLoadChange: deloadDelta,
        reason: 'Repetições abaixo da faixa prescrita',
        explanation: loadMode === 'bodyweight'
          ? `Uma ou mais séries ficaram abaixo de ${repsMin} reps. Priorize a técnica ou utilize assistência temporária até consolidar a faixa.`
          : `Uma ou mais séries ficaram abaixo de ${repsMin} reps. Sugerimos manter ou ajustar a carga (${deloadDelta >= 0 ? '+' : ''}${deloadDelta} kg) para priorizar a qualidade do movimento e consolidar as repetições.`
      };
    }

    // 4. REGRA DE MANUTENÇÃO
    const avgReps = validRepSets.reduce((sum, s) => sum + Number(s.reps || 0), 0) / validRepSets.length;
    return {
      action: 'maintain',
      recommendedLoadChange: 0,
      reason: 'Evolução dentro da faixa programada',
      explanation: `Desempenho consistente (média de ${avgReps.toFixed(1)} reps dentro da faixa ${repsMin}-${repsMax}). Mantenha a carga atual e busque progredir nas repetições até atingir ${repsMax} reps em todas as séries.`
    };
  }
}
