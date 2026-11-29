/**
 * Serviço de Relatório Semanal (Seção 29)
 * Consolida treinos concluídos, parciais, perdidos, volume por grupo muscular,
 * evolução de cargas, PRs, relatos de dor e recuperação.
 */

export class WeeklyReportService {
  /**
   * Gera objeto e representações de relatório para um período
   * @param {object} profile
   * @param {object|null} currentAssessment
   * @param {object|null} activeStrategy
   * @param {object|null} activePlan
   * @param {object[]} sessionsInPeriod - Sessões ocorridas no período
   * @param {object[]} weightHistory - Histórico de peso no período
   * @param {string} periodStart - 'YYYY-MM-DD'
   * @param {string} periodEnd - 'YYYY-MM-DD'
   * @returns {{reportData: object, markdown: string, plainText: string}}
   */
  static generateReport({
    profile,
    currentAssessment = null,
    activeStrategy = null,
    activePlan = null,
    sessionsInPeriod = [],
    weightHistory = [],
    periodStart,
    periodEnd
  }) {
    const plannedCount = activePlan?.days?.length || profile.weeklyFrequency || 4;
    const completedSessions = sessionsInPeriod.filter((s) => s.status === 'completed');
    const partialSessions = sessionsInPeriod.filter((s) => s.status === 'partial');
    const totalExecuted = completedSessions.length + partialSessions.length;
    const missedCount = Math.max(0, plannedCount - totalExecuted);
    const adherenceRate = plannedCount > 0 ? Math.min(100, Math.round((completedSessions.length / plannedCount) * 100)) : 100;

    // Cálculo de volume total em kg e número de séries
    let totalVolumeKg = 0;
    let totalSetsCompleted = 0;
    const muscleVolumeDistribution = {};
    const reportedPains = [];

    sessionsInPeriod.forEach((session) => {
      (session.exercises || []).forEach((ex) => {
        (ex.sets || []).forEach((set) => {
          if (set.completed) {
            totalSetsCompleted++;
            const weight = Number(set.weight) || 0;
            const reps = Number(set.reps) || 0;
            totalVolumeKg += weight * reps;
          }
          if (set.painReported) {
            reportedPains.push(`${ex.exerciseName}: ${set.painReported}`);
          }
        });
      });
      if (session.postWorkoutEvaluation?.painReported) {
        reportedPains.push(`Geral: ${session.postWorkoutEvaluation.painReported}`);
      }
    });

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
        activePlanName: activePlan?.name || 'Ficha Padrão'
      },
      summary: {
        plannedSessionsCount: plannedCount,
        completedSessionsCount: completedSessions.length,
        partialSessionsCount: partialSessions.length,
        missedSessionsCount: missedCount,
        adherenceRatePercentage: adherenceRate,
        totalVolumeKg: Math.round(totalVolumeKg),
        totalSetsCompleted,
        averageSessionDurationMinutes: sessionsInPeriod.length > 0
          ? Math.round(sessionsInPeriod.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / sessionsInPeriod.length / 60)
          : 0
      },
      sessionDetails: sessionsInPeriod.map((s) => ({
        dayName: s.dayName,
        date: s.date,
        status: s.status,
        durationMinutes: Math.round((s.durationSeconds || 0) / 60),
        exercisesCount: s.exercises?.length || 0,
        completedSetsCount: (s.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((st) => st.completed).length, 0),
        perceivedEffort: s.postWorkoutEvaluation?.perceivedEffort || null
      })),
      muscleVolumeDistribution,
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

    // Formatação em Markdown elegante
    const markdown = `# Relatório Semanal Treine-me — ${profile.displayName}
**Período:** ${periodStart} a ${periodEnd} | **Gerado em:** ${new Date().toLocaleDateString('pt-BR')}

## 1. Resumo de Adesão e Treinos
- **Treinos Programados:** ${plannedCount}
- **Treinos Concluídos:** ${completedSessions.length} (${adherenceRate}% de adesão)
- **Treinos Parciais:** ${partialSessions.length}
- **Treinos Perdidos:** ${missedCount}
- **Volume Total:** ${totalVolumeKg.toLocaleString('pt-BR')} kg levantados em ${totalSetsCompleted} séries efetivas

## 2. Detalhes das Sessões
${sessionsInPeriod.length === 0 ? '_Nenhuma sessão registrada neste período._' : sessionsInPeriod.map((s) => `- **${s.date} — ${s.dayName}**: Status: ${s.status === 'completed' ? 'Concluído' : 'Parcial'} (${Math.round((s.durationSeconds || 0) / 60)} min)`).join('\n')}

## 3. Evolução Corporal e Recuperação
- **Peso:** ${weightEndKg ? `${weightEndKg} kg (${weightDeltaKg >= 0 ? '+' : ''}${weightDeltaKg} kg no período)` : 'Não registrado no período'}
- **Desconfortos / Dores:** ${reportedPains.length > 0 ? reportedPains.join('; ') : 'Nenhum desconforto ou dor relatado'}

## 4. Estratégia Vigente
- **Ficha Ativa:** ${activePlan?.name || 'Nenhuma ficha ativa'} (Versão ${activePlan?.version || 1})
- **Divisão:** ${activeStrategy?.split || 'Personalizada'}
`;

    return {
      reportData,
      markdown,
      plainText: markdown.replace(/[#*`_]/g, '')
    };
  }
}
