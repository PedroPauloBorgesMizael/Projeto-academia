import { CatalogService } from './CatalogService.js';
import { PLAN_ORIGIN_LABELS } from '../repositories/PlanRepository.js';

/**
 * Serviço de Relatório Semanal (Seção 14 — Treine-me v0.10.0)
 * Consolida ficha original vs versão vigente, alterações manuais, substituições,
 * exercícios efetivamente executados vs não realizados, cargas individuais por exerciseId,
 * volume direto/secundário por grupo muscular e comparação com prioridades.
 */

export class WeeklyReportService {
  /**
   * Gera objeto e representações de relatório para um período
   * Totalmente retrocompatível com chamadas anteriores.
   */
  static generateReport({
    profile,
    currentAssessment = null,
    activeStrategy = null,
    activePlan = null,
    sessionsInPeriod = [],
    weightHistory = [],
    periodStart,
    periodEnd,
    catalog = [],
    planVersions = [],
    substitutionHistory = []
  }) {
    const catalogMap = new Map((catalog || []).map((ex) => [ex.id || ex.exerciseId, ex]));

    const plannedCount = activePlan?.days?.length || profile.weeklyFrequency || 4;
    const completedSessions = sessionsInPeriod.filter((s) => s.status === 'completed');
    const partialSessions = sessionsInPeriod.filter((s) => s.status === 'partial');
    const totalExecuted = completedSessions.length + partialSessions.length;
    const missedCount = Math.max(0, plannedCount - totalExecuted);
    const adherenceRate = plannedCount > 0 ? Math.min(100, Math.round((completedSessions.length / plannedCount) * 100)) : 100;

    let totalVolumeKg = 0;
    let totalSetsCompleted = 0;
    let totalSetsPlanned = 0;
    let totalSetsUncompleted = 0;
    const muscleVolumeDistribution = {};
    const secondaryMuscleVolumeDistribution = {};
    const reportedPains = [];
    const substitutionsSummary = [];
    const temporaryChangesSummary = [];
    const exerciseLoadMap = new Map();

    const sessionDetails = sessionsInPeriod.map((session) => {
      let sessionCompletedSets = 0;
      let sessionPlannedSets = 0;
      const executedExercises = [];

      // Registra substituições ocorridas nesta sessão
      (session.substitutions || []).forEach((sub) => {
        substitutionsSummary.push({
          date: session.date,
          dayName: session.dayName,
          fromExerciseId: sub.fromExerciseId,
          fromExerciseName: sub.fromExerciseName,
          toExerciseId: sub.toExerciseId,
          toExerciseName: sub.toExerciseName,
          scope: sub.scope,
          reason: sub.reason || '',
          setsCompletedBefore: sub.setsCompletedBefore || 0,
          remainingSetsAssigned: sub.remainingSetsAssigned || 0,
          isReturnToOriginal: Boolean(sub.isReturnToOriginal)
        });
      });

      // Registra ajustes temporários da sessão
      (session.temporaryAdjustments || []).forEach((adj) => {
        temporaryChangesSummary.push({
          date: session.date,
          dayName: session.dayName,
          type: adj.type,
          exerciseId: adj.exerciseId,
          exerciseName: adj.exerciseName
        });
      });

      (session.exercises || []).forEach((ex) => {
        const sets = ex.sets || [];
        const completedSets = sets.filter((st) => st.completed);
        const uncompletedSets = sets.filter((st) => !st.completed);

        // Para segmentos parcialmente substituídos, a prescrição original pode ter sido maior que sets.length
        const originalPrescribedSets = ex.originalPrescription?.sets || ex.prescription?.sets || sets.length;
        const segmentPlanned = ex.status === 'partially_substituted' ? completedSets.length : sets.length;

        sessionCompletedSets += completedSets.length;
        sessionPlannedSets += segmentPlanned;
        totalSetsPlanned += segmentPlanned;
        totalSetsUncompleted += uncompletedSets.length;

        const meta = catalogMap.get(ex.exerciseId) || null;
        const workCompleted = completedSets.filter((st) => (st.setType || 'work') === 'work');

        if (meta?.primaryMuscle && workCompleted.length > 0) {
          muscleVolumeDistribution[meta.primaryMuscle] = (muscleVolumeDistribution[meta.primaryMuscle] || 0) + workCompleted.length;
        }
        if (Array.isArray(meta?.secondaryMuscles) && workCompleted.length > 0) {
          meta.secondaryMuscles.forEach((sec) => {
            if (sec && sec !== meta.primaryMuscle) {
              secondaryMuscleVolumeDistribution[sec] = (secondaryMuscleVolumeDistribution[sec] || 0) + workCompleted.length;
            }
          });
        }

        let maxWeightInSegment = null;
        const repsList = [];
        completedSets.forEach((set) => {
          totalSetsCompleted++;
          const weight = Number(set.weight) || 0;
          const reps = Number(set.reps) || 0;
          totalVolumeKg += weight * reps;
          if (set.weight !== null && set.weight !== undefined && !isNaN(set.weight)) {
            maxWeightInSegment = maxWeightInSegment === null ? Number(set.weight) : Math.max(maxWeightInSegment, Number(set.weight));
          }
          if (set.reps !== null && set.reps !== undefined && !isNaN(set.reps)) {
            repsList.push(Number(set.reps));
          }
        });

        sets.forEach((set) => {
          if (set.painReported) {
            reportedPains.push(`${ex.exerciseName}: ${set.painReported}`);
          }
        });

        // Acumula histórico independente por exerciseId efetivamente executado
        if (completedSets.length > 0) {
          if (!exerciseLoadMap.has(ex.exerciseId)) {
            exerciseLoadMap.set(ex.exerciseId, {
              exerciseId: ex.exerciseId,
              exerciseName: ex.exerciseName,
              loadMode: ex.loadMode || meta?.loadMode || 'per-dumbbell',
              equipmentLabel: ex.equipmentLabel || '',
              totalCompletedSets: 0,
              maxWeightKg: null,
              executions: []
            });
          }
          const loadEntry = exerciseLoadMap.get(ex.exerciseId);
          loadEntry.totalCompletedSets += completedSets.length;
          if (maxWeightInSegment !== null) {
            loadEntry.maxWeightKg = loadEntry.maxWeightKg === null
              ? maxWeightInSegment
              : Math.max(loadEntry.maxWeightKg, maxWeightInSegment);
          }
          loadEntry.executions.push({
            date: session.date,
            setsCompleted: completedSets.length,
            maxWeightKg: maxWeightInSegment,
            reps: repsList,
            equipmentLabel: ex.equipmentLabel || ''
          });
        }

        // Nunca apresenta o exercício original como concluído integralmente se foi parcialmente substituído!
        executedExercises.push({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          originalExerciseId: ex.originalExerciseId || ex.exerciseId,
          originalExerciseName: ex.originalExerciseName || ex.exerciseName,
          wasSubstituted: Boolean(ex.substitutionInfo || ex.status === 'partially_substituted' || (ex.originalExerciseId && ex.originalExerciseId !== ex.exerciseId)),
          status: ex.status,
          isTemporary: Boolean(ex.isTemporary),
          isTemporarilyModified: Boolean(ex.isTemporarilyModified),
          prescribedSets: originalPrescribedSets,
          completedSetsCount: completedSets.length,
          uncompletedSetsCount: uncompletedSets.length,
          maxWeightKg: maxWeightInSegment,
          equipmentLabel: ex.equipmentLabel || ''
        });
      });

      if (session.postWorkoutEvaluation?.painReported) {
        reportedPains.push(`Geral: ${session.postWorkoutEvaluation.painReported}`);
      }

      return {
        sessionId: session.id,
        dayName: session.dayName,
        date: session.date,
        status: session.status,
        planVersionExecuted: session.planVersion || 1,
        durationMinutes: Math.round((session.durationSeconds || 0) / 60),
        exercisesCount: session.exercises?.length || 0,
        plannedSetsCount: sessionPlannedSets,
        completedSetsCount: sessionCompletedSets,
        uncompletedSetsCount: Math.max(0, sessionPlannedSets - sessionCompletedSets),
        perceivedEffort: session.postWorkoutEvaluation?.perceivedEffort || null,
        hasSubstitutions: (session.substitutions || []).length > 0,
        executedExercises
      };
    });

    // Complementa substituições vindas do histórico externo caso não estejam já presentes
    (substitutionHistory || []).forEach((sub) => {
      const dateStr = (sub.createdAt || '').slice(0, 10);
      if (periodStart && dateStr < periodStart) return;
      if (periodEnd && dateStr > periodEnd) return;
      const alreadyIncluded = substitutionsSummary.some(
        (s) => s.fromExerciseId === sub.fromExerciseId && s.toExerciseId === sub.toExerciseId && s.date === dateStr
      );
      if (!alreadyIncluded) {
        substitutionsSummary.push({
          date: dateStr,
          dayName: sub.dayId || 'Sessão',
          fromExerciseId: sub.fromExerciseId,
          fromExerciseName: sub.fromExerciseName || sub.fromExerciseId,
          toExerciseId: sub.toExerciseId,
          toExerciseName: sub.toExerciseName || sub.toExerciseId,
          scope: sub.scope,
          reason: sub.reason || '',
          setsCompletedBefore: sub.setsCompletedBefore || 0,
          remainingSetsAssigned: sub.remainingSetsAssigned || 0,
          isReturnToOriginal: Boolean(sub.isReturnToOriginal)
        });
      }
    });

    // Alterações permanentes / versões de ficha registradas no período
    const planVersionsInPeriod = (planVersions || [])
      .filter((v) => {
        const d = (v.changedAt || '').slice(0, 10);
        if (periodStart && d < periodStart) return false;
        if (periodEnd && d > periodEnd) return false;
        return true;
      })
      .map((v) => ({
        version: v.version,
        previousVersion: v.previousVersion,
        changedAt: v.changedAt,
        origin: v.origin,
        originLabel: PLAN_ORIGIN_LABELS[v.origin] || v.origin,
        reason: v.reason || '',
        diffSummary: v.diffSummary || []
      }));

    // Comparação com prioridades da avaliação vigente
    const priorityComparison = [];
    if (currentAssessment && Array.isArray(currentAssessment.developmentPriorities)) {
      currentAssessment.developmentPriorities.forEach((prio) => {
        priorityComparison.push({
          muscleId: prio.muscleId,
          muscleLabel: CatalogService.getMuscleLabel(prio.muscleId),
          priority: prio.priority,
          directSetsExecuted: muscleVolumeDistribution[prio.muscleId] || 0,
          secondarySetsExecuted: secondaryMuscleVolumeDistribution[prio.muscleId] || 0
        });
      });
      priorityComparison.sort((a, b) => b.priority - a.priority);
    }

    const exerciseLoadHistory = Array.from(exerciseLoadMap.values());

    // Pesagem inicial e final no período
    let weightStartKg = null;
    let weightEndKg = null;
    let weightDeltaKg = null;
    if (weightHistory.length > 0) {
      weightStartKg = weightHistory[0].weightKg;
      weightEndKg = weightHistory[weightHistory.length - 1].weightKg;
      weightDeltaKg = Number((weightEndKg - weightStartKg).toFixed(2));
    }

    const reportId = `rep-${periodStart}-${periodEnd}-${Date.now()}`;
    const generatedAt = new Date().toISOString();
    const originalPlanVersion = planVersions && planVersions.length > 0
      ? Math.min(...planVersions.map((v) => v.version || 1))
      : 1;

    const reportData = {
      schemaVersion: 1,
      type: 'weekly-report',
      reportId,
      profileId: profile.id,
      generatedAt,
      periodStart,
      periodEnd,
      profileSnapshot: {
        displayName: profile.displayName,
        experienceLevel: profile.experienceLevel,
        primaryObjective: currentAssessment?.primaryObjectives?.[0] || 'Hipertrofia',
        activeSplit: activeStrategy?.split || 'Personalizado',
        activePlanName: activePlan?.name || 'Ficha Padrão',
        activePlanVersion: activePlan?.version || 1,
        originalPlanVersion
      },
      summary: {
        plannedSessionsCount: plannedCount,
        completedSessionsCount: completedSessions.length,
        partialSessionsCount: partialSessions.length,
        missedSessionsCount: missedCount,
        adherenceRatePercentage: adherenceRate,
        totalVolumeKg: Math.round(totalVolumeKg),
        totalSetsCompleted,
        totalSetsPlanned,
        totalSetsUncompleted,
        substitutionsCount: substitutionsSummary.length,
        permanentChangesCount: planVersionsInPeriod.length,
        temporaryAdjustmentsCount: temporaryChangesSummary.length,
        averageSessionDurationMinutes: sessionsInPeriod.length > 0
          ? Math.round(sessionsInPeriod.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / sessionsInPeriod.length / 60)
          : 0
      },
      sessionDetails,
      planChanges: {
        originalPlanVersion,
        currentPlanVersion: activePlan?.version || 1,
        permanentVersionsInPeriod: planVersionsInPeriod,
        temporaryAdjustments: temporaryChangesSummary
      },
      substitutionsSummary,
      exerciseLoadHistory,
      muscleVolumeDistribution,
      secondaryMuscleVolumeDistribution,
      priorityComparison,
      bodyEvolution: {
        weightStartKg,
        weightEndKg,
        weightDeltaKg
      },
      recoveryAndWellbeing: {
        reportedPains
      },
      personalRecordsBroken: []
    };

    // Construção do Markdown estruturado e fiel à execução real
    const sessionsMd = sessionDetails.length === 0
      ? '_Nenhuma sessão registrada neste período._'
      : sessionDetails.map((s) => {
        const exLines = (s.executedExercises || []).map((ex) => {
          const statusTag = ex.status === 'partially_substituted'
            ? ' [PARCIALMENTE SUBSTITUÍDO]'
            : (ex.status === 'skipped' ? ' [PULADO]' : (ex.isTemporary ? ' [TEMPORÁRIO]' : (ex.wasSubstituted ? ' [SUBSTITUTO]' : '')));
          const weightPart = ex.maxWeightKg !== null ? ` • Máx: ${ex.maxWeightKg} kg` : '';
          const eqPart = ex.equipmentLabel ? ` • Aparelho: ${ex.equipmentLabel}` : '';
          const uncompletedPart = ex.uncompletedSetsCount > 0 ? ` (${ex.uncompletedSetsCount} não realizadas)` : '';
          return `  - \`${ex.exerciseId}\` **${ex.exerciseName}**${statusTag}: ${ex.completedSetsCount}/${ex.prescribedSets} séries realizadas${uncompletedPart}${weightPart}${eqPart}`;
        }).join('\n');
        return `- **${s.date} — ${s.dayName}** (Ficha v${s.planVersionExecuted}): ${s.status === 'completed' ? 'Concluído' : 'Parcial'} (${s.durationMinutes} min • ${s.completedSetsCount} séries concluídas${s.uncompletedSetsCount > 0 ? `, ${s.uncompletedSetsCount} não realizadas` : ''})\n${exLines}`;
      }).join('\n');

    const substitutionsMd = substitutionsSummary.length === 0
      ? '_Nenhuma substituição realizada neste período._'
      : substitutionsSummary.map((sub) => {
        const scopeLabel = sub.scope === 'permanent' ? 'Permanente na ficha' : (sub.scope === 'favorite' ? 'Sessão + Alternativa Favorita' : 'Somente na sessão');
        const reasonPart = sub.reason ? ` • Motivo: "${sub.reason}"` : '';
        const splitPart = sub.setsCompletedBefore > 0 ? ` (${sub.setsCompletedBefore} série(s) no original + ${sub.remainingSetsAssigned} no substituto)` : '';
        return `- **${sub.date} (${sub.dayName})**: \`${sub.fromExerciseId}\` (${sub.fromExerciseName}) → \`${sub.toExerciseId}\` (${sub.toExerciseName}) • [${scopeLabel}]${splitPart}${reasonPart}`;
      }).join('\n');

    const planChangesMd = planVersionsInPeriod.length === 0
      ? '_Nenhuma alteração permanente na ficha neste período._'
      : planVersionsInPeriod.map((v) => `- **v${v.version}** (${(v.changedAt || '').slice(0, 10)} — ${v.originLabel}): ${v.reason || (v.diffSummary || []).join('; ')}`).join('\n');

    const muscleVolumeEntries = Object.entries(muscleVolumeDistribution).sort((a, b) => b[1] - a[1]);
    const volumeMd = muscleVolumeEntries.length === 0
      ? '_Sem volume muscular calculado (catálogo não vinculado ou sem séries concluídas)._'
      : muscleVolumeEntries.map(([mId, sets]) => {
        const secSets = secondaryMuscleVolumeDistribution[mId] || 0;
        return `- **${CatalogService.getMuscleLabel(mId)}**: ${sets} séries diretas${secSets > 0 ? ` (+${secSets} secundárias)` : ''}`;
      }).join('\n');

    const prioritiesMd = priorityComparison.length === 0
      ? '_Nenhuma prioridade muscular declarada em avaliação vigente._'
      : priorityComparison.map((p) => `- **${p.muscleLabel}** (Prioridade ${p.priority}/5): ${p.directSetsExecuted} séries diretas realizadas${p.secondarySetsExecuted > 0 ? ` (+${p.secondarySetsExecuted} secundárias)` : ''}`).join('\n');

    const loadsMd = exerciseLoadHistory.length === 0
      ? '_Nenhum registro de carga no período._'
      : exerciseLoadHistory.map((item) => {
        const eqNote = item.equipmentLabel ? ` [Aparelho: ${item.equipmentLabel}]` : '';
        const loadStr = item.maxWeightKg !== null ? `Máx: ${item.maxWeightKg} kg` : 'Sem carga externa';
        return `- \`${item.exerciseId}\` **${item.exerciseName}** (${item.loadMode})${eqNote}: ${item.totalCompletedSets} séries concluídas • ${loadStr}`;
      }).join('\n');

    const markdown = `# Relatório Semanal Treine-me — ${profile.displayName}
**Período:** ${periodStart} a ${periodEnd} | **Gerado em:** ${new Date().toLocaleDateString('pt-BR')}

## 1. Ficha e Versão Vigente
- **Ficha Ativa:** ${activePlan?.name || 'Nenhuma ficha ativa'} (Versão inicial: v${originalPlanVersion} → Versão vigente: v${activePlan?.version || 1})
- **Divisão:** ${activeStrategy?.split || 'Personalizada'}
- **Alterações Permanentes no Período:** ${planVersionsInPeriod.length} | **Ajustes Temporários em Sessão:** ${temporaryChangesSummary.length}

## 2. Resumo de Adesão e Execução
- **Treinos Programados:** ${plannedCount}
- **Treinos Concluídos:** ${completedSessions.length} (${adherenceRate}% de adesão)
- **Treinos Parciais:** ${partialSessions.length}
- **Treinos Perdidos:** ${missedCount}
- **Volume Total:** ${totalVolumeKg.toLocaleString('pt-BR')} kg levantados em ${totalSetsCompleted} séries efetivas (${totalSetsUncompleted} séries não realizadas)

## 3. Detalhes das Sessões e Exercícios Efetivamente Executados
${sessionsMd}

## 4. Substituições de Exercícios
${substitutionsMd}

## 5. Alterações Manuais e Versionamento da Ficha
${planChangesMd}

## 6. Histórico Individual de Cargas (por exerciseId)
${loadsMd}

## 7. Volume por Grupo Muscular e Prioridades
### Volume Realizado
${volumeMd}

### Comparação com Prioridades Musculares
${prioritiesMd}

## 8. Evolução Corporal e Recuperação
- **Peso:** ${weightEndKg ? `${weightEndKg} kg (${weightDeltaKg >= 0 ? '+' : ''}${weightDeltaKg} kg no período)` : 'Não registrado no período'}
- **Desconfortos / Dores:** ${reportedPains.length > 0 ? reportedPains.join('; ') : 'Nenhum desconforto ou dor relatado'}
`;

    return {
      reportData,
      markdown,
      plainText: markdown.replace(/[#*`_]/g, '')
    };
  }
}
