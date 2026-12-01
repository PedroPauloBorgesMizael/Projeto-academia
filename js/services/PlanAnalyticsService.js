import { CatalogService } from './CatalogService.js';

/**
 * Serviço de Análise de Fichas, Indicadores Musculares e Diff entre Versões (Seções 8.6, 10 e 12)
 */
export class PlanAnalyticsService {
  /**
   * Calcula resumo completo, distribuição muscular direta/secundária, duração estimada
   * e comparação informativa com as prioridades da avaliação vigente.
   * @param {object} plan
   * @param {object[]|Map<string, object>} catalogOrMap
   * @param {object|null} currentAssessment
   * @returns {object}
   */
  static analyzePlan(plan, catalogOrMap = [], currentAssessment = null) {
    const catalogMap = catalogOrMap instanceof Map
      ? catalogOrMap
      : new Map((catalogOrMap || []).map((ex) => [ex.id || ex.exerciseId, ex]));

    const days = Array.isArray(plan?.days) ? plan.days : [];
    const directSetsByMuscle = {};
    const secondarySetsByMuscle = {};
    const daysPerMuscle = {};
    const dayBreakdown = [];

    let totalExercises = 0;
    let totalWorkSets = 0;
    let totalWarmupSets = 0;

    for (const day of days) {
      const exercises = Array.isArray(day.exercises) ? day.exercises : [];
      let dayWorkSets = 0;
      let dayWarmupSets = 0;
      let dayEstimatedSeconds = 0;
      const dayMusclesSet = new Set();

      for (const item of exercises) {
        totalExercises++;
        const meta = catalogMap.get(item.exerciseId) || null;
        const workSets = Math.max(0, Number(item.prescription?.sets ?? 3));
        const warmupSets = Math.max(0, Number(item.prescription?.warmupSets ?? 0));
        const restSeconds = Math.max(0, Number(item.prescription?.restSeconds ?? 90));
        const isDuration = item.loadMode === 'duration' || meta?.recordType === 'duration';
        const execPerSetSec = isDuration
          ? Math.max(30, Number(item.prescription?.durationSecondsMax || item.prescription?.durationSecondsMin || 45))
          : 45; // tempo médio aproximado por série de musculação

        dayWorkSets += workSets;
        dayWarmupSets += warmupSets;
        totalWorkSets += workSets;
        totalWarmupSets += warmupSets;

        // Estimativa: tempo de execução + descanso entre séries + 90s de transição/ajuste de equipamento
        const totalSetsForTime = workSets + warmupSets;
        dayEstimatedSeconds += totalSetsForTime * execPerSetSec + Math.max(0, totalSetsForTime - 1) * restSeconds + 90;

        const primary = item.primaryMuscle || meta?.primaryMuscle || null;
        const secondaries = Array.isArray(item.secondaryMuscles)
          ? item.secondaryMuscles
          : (Array.isArray(meta?.secondaryMuscles) ? meta.secondaryMuscles : []);

        if (primary) {
          directSetsByMuscle[primary] = (directSetsByMuscle[primary] || 0) + workSets;
          dayMusclesSet.add(primary);
          if (!daysPerMuscle[primary]) daysPerMuscle[primary] = new Set();
          daysPerMuscle[primary].add(day.id);
        }

        for (const sec of secondaries) {
          if (sec && sec !== primary) {
            secondarySetsByMuscle[sec] = (secondarySetsByMuscle[sec] || 0) + workSets;
          }
        }
      }

      const estimatedMinutes = exercises.length > 0 ? Math.max(10, Math.round(dayEstimatedSeconds / 60)) : 0;

      dayBreakdown.push({
        dayId: day.id,
        dayName: day.name,
        sequence: day.sequence,
        exercisesCount: exercises.length,
        workSets: dayWorkSets,
        warmupSets: dayWarmupSets,
        estimatedDurationMinutes: estimatedMinutes,
        primaryMuscles: Array.from(dayMusclesSet)
      });
    }

    const weeklyFrequencyByMuscle = {};
    Object.entries(daysPerMuscle).forEach(([muscleId, set]) => {
      weeklyFrequencyByMuscle[muscleId] = set.size;
    });

    // Consolida lista ordenada de músculos trabalhados
    const allWorkedMuscles = new Set([
      ...Object.keys(directSetsByMuscle),
      ...Object.keys(secondarySetsByMuscle)
    ]);

    const muscleDistribution = Array.from(allWorkedMuscles)
      .map((muscleId) => ({
        muscleId,
        muscleLabel: CatalogService.getMuscleLabel(muscleId),
        directSets: directSetsByMuscle[muscleId] || 0,
        secondarySets: secondarySetsByMuscle[muscleId] || 0,
        weeklyFrequency: weeklyFrequencyByMuscle[muscleId] || 0
      }))
      .sort((a, b) => b.directSets - a.directSets || b.secondarySets - a.secondarySets);

    // Comparação puramente informativa com prioridades da avaliação vigente (Seção 12)
    const priorityComparison = [];
    if (currentAssessment && Array.isArray(currentAssessment.developmentPriorities)) {
      for (const prio of currentAssessment.developmentPriorities) {
        priorityComparison.push({
          muscleId: prio.muscleId,
          muscleLabel: CatalogService.getMuscleLabel(prio.muscleId),
          priority: prio.priority,
          justification: prio.justification || '',
          directSetsPlanned: directSetsByMuscle[prio.muscleId] || 0,
          secondarySetsPlanned: secondarySetsByMuscle[prio.muscleId] || 0,
          weeklyFrequencyPlanned: weeklyFrequencyByMuscle[prio.muscleId] || 0
        });
      }
      priorityComparison.sort((a, b) => b.priority - a.priority);
    }

    const avgSessionDurationMinutes = dayBreakdown.length > 0
      ? Math.round(dayBreakdown.reduce((sum, d) => sum + d.estimatedDurationMinutes, 0) / dayBreakdown.length)
      : 0;

    return {
      daysCount: days.length,
      exercisesCount: totalExercises,
      totalWorkSets,
      totalWarmupSets,
      avgWorkSetsPerSession: days.length > 0 ? Number((totalWorkSets / days.length).toFixed(1)) : 0,
      avgSessionDurationMinutes,
      durationDisclaimer: 'Estimativa aproximada baseada no número de séries, tempo médio de execução e descansos prescritos.',
      directSetsByMuscle,
      secondarySetsByMuscle,
      weeklyFrequencyByMuscle,
      muscleDistribution,
      dayBreakdown,
      priorityComparison
    };
  }

  /**
   * Gera um resumo legível das alterações entre duas versões de uma ficha
   * @param {object|null} prevPlan
   * @param {object} nextPlan
   * @returns {string[]}
   */
  static computePlanDiff(prevPlan, nextPlan) {
    if (!prevPlan) {
      return [`Criação inicial da ficha "${nextPlan?.name || 'Ficha'}" com ${nextPlan?.days?.length || 0} dia(s).`];
    }

    const changes = [];
    if (prevPlan.name !== nextPlan.name) {
      changes.push(`Nome alterado de "${prevPlan.name}" para "${nextPlan.name}".`);
    }
    if ((prevPlan.durationWeeks || 8) !== (nextPlan.durationWeeks || 8)) {
      changes.push(`Duração alterada de ${prevPlan.durationWeeks || 8} para ${nextPlan.durationWeeks || 8} semanas.`);
    }

    const prevDays = new Map((prevPlan.days || []).map((d) => [d.id, d]));
    const nextDays = new Map((nextPlan.days || []).map((d) => [d.id, d]));

    // Dias removidos
    for (const [id, day] of prevDays) {
      if (!nextDays.has(id)) {
        changes.push(`Dia removido: "${day.name}".`);
      }
    }

    // Dias adicionados ou alterados
    for (const [id, day] of nextDays) {
      if (!prevDays.has(id)) {
        changes.push(`Dia adicionado: "${day.name}" (${day.exercises?.length || 0} exercícios).`);
        continue;
      }

      const oldDay = prevDays.get(id);
      if (oldDay.name !== day.name) {
        changes.push(`Dia renomeado: "${oldDay.name}" → "${day.name}".`);
      }
      if (oldDay.sequence !== day.sequence) {
        changes.push(`Ordem do dia "${day.name}" alterada (${oldDay.sequence} → ${day.sequence}).`);
      }

      const oldExList = oldDay.exercises || [];
      const newExList = day.exercises || [];
      const oldIds = new Set(oldExList.map((e) => e.exerciseId));
      const newIds = new Set(newExList.map((e) => e.exerciseId));

      // Detecta substituições diretas na mesma posição
      const minLen = Math.min(oldExList.length, newExList.length);
      const replacedOld = new Set();
      const replacedNew = new Set();

      if (oldExList.length === newExList.length) {
        for (let i = 0; i < minLen; i++) {
          if (oldExList[i].exerciseId !== newExList[i].exerciseId && !newIds.has(oldExList[i].exerciseId) && !oldIds.has(newExList[i].exerciseId)) {
            changes.push(`${day.name}: "${oldExList[i].name}" substituído por "${newExList[i].name}".`);
            replacedOld.add(oldExList[i].exerciseId);
            replacedNew.add(newExList[i].exerciseId);
          }
        }
      }

      for (const oldEx of oldExList) {
        if (!newIds.has(oldEx.exerciseId) && !replacedOld.has(oldEx.exerciseId)) {
          changes.push(`${day.name}: exercício removido "${oldEx.name}".`);
        }
      }

      for (const newEx of newExList) {
        if (!oldIds.has(newEx.exerciseId) && !replacedNew.has(newEx.exerciseId)) {
          changes.push(`${day.name}: exercício adicionado "${newEx.name}".`);
        } else if (oldIds.has(newEx.exerciseId)) {
          const oldMatch = oldExList.find((e) => e.exerciseId === newEx.exerciseId);
          if (oldMatch && JSON.stringify(oldMatch.prescription) !== JSON.stringify(newEx.prescription)) {
            changes.push(`${day.name}: prescrição alterada em "${newEx.name}" (${oldMatch.prescription?.sets || 0} → ${newEx.prescription?.sets || 0} séries).`);
          }
        }
      }
    }

    if (changes.length === 0) {
      changes.push('Ajustes gerais de metadados ou organização da ficha.');
    }

    return changes;
  }
}
