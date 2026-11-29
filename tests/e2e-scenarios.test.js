import { describe, it, expect, beforeEach } from 'vitest';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository } from '../js/repositories/PlanRepository.js';
import { AssessmentRepository } from '../js/repositories/AssessmentRepository.js';
import { StrategyRepository } from '../js/repositories/StrategyRepository.js';
import { WorkoutSessionRepository } from '../js/repositories/WorkoutSessionRepository.js';
import { BodyEvolutionRepository } from '../js/repositories/BodyEvolutionRepository.js';
import { ProgressionEngine } from '../js/services/ProgressionEngine.js';
import { WeeklyReportService } from '../js/services/WeeklyReportService.js';
import { ImportExportService } from '../js/services/ImportExportService.js';
import { BackupService } from '../js/services/BackupService.js';
import { closeDatabase } from '../js/database/db.js';

describe('Cenários Obrigatórios de Homologação (Seção 41)', () => {
  let profileRepo;
  let planRepo;
  let assessmentRepo;
  let strategyRepo;
  let sessionRepo;
  let bodyRepo;

  beforeEach(() => {
    closeDatabase();
    profileRepo = new ProfileRepository();
    planRepo = new PlanRepository();
    assessmentRepo = new AssessmentRepository();
    strategyRepo = new StrategyRepository();
    sessionRepo = new WorkoutSessionRepository();
    bodyRepo = new BodyEvolutionRepository();
  });

  // CENÁRIO 1: Usuário iniciante auxiliado pelo ChatGPT
  it('Cenário 1 — Usuário iniciante importa pacote completo do ChatGPT e cria perfil com avaliação e ficha', async () => {
    const rawPackageJson = {
      schemaVersion: 1,
      type: 'personalization-package',
      packageId: 'pkg-chatgpt-001',
      createdAt: '2026-11-28T10:00:00Z',
      source: { type: 'external-training-assistant', name: 'ChatGPT' },
      target: { mode: 'create-profile', profileId: null },
      profile: {
        displayName: 'Lucas Iniciante',
        age: 26,
        weightKg: 72.0,
        experienceLevel: 'iniciante',
        weeklyFrequency: 3
      },
      objectives: {
        originalDescription: 'Quero ter mais disposição e construir massa muscular',
        primary: 'Hipertrofia e saúde geral'
      },
      assessment: {
        assessmentDate: '2026-11-28',
        developmentPriorities: [
          { muscleId: 'peitoral', priority: 5, justification: 'Base superior' },
          { muscleId: 'quadriceps', priority: 4, justification: 'Estabilidade inferior' }
        ]
      },
      strategy: {
        split: 'full-body',
        weeklyFrequency: 3,
        phases: [{ id: 'fase-1', name: 'Adaptação', startWeek: 1, endWeek: 4 }]
      },
      workoutPlan: {
        schemaVersion: 1,
        type: 'workout-plan',
        planId: 'plano-fullbody-lucas',
        name: 'Full Body 3x Personalizado',
        durationWeeks: 8,
        days: [
          {
            id: 'dia-1',
            name: 'Treino A',
            sequence: 1,
            exercises: [
              {
                exerciseId: 'agachamento-livre-barra',
                name: 'Agachamento Livre',
                loadMode: 'total-weight',
                prescription: { sets: 3, repsMin: 8, repsMax: 10, restSeconds: 120 }
              }
            ]
          }
        ]
      }
    };

    // Valida pacote
    const validation = ImportExportService.detectAndValidateJson(rawPackageJson);
    expect(validation.valid).toBe(true);

    // Cria perfil a partir do pacote
    const prof = await profileRepo.createProfile(rawPackageJson.profile);
    expect(prof.id).toBeDefined();
    expect(prof.displayName).toBe('Lucas Iniciante');

    // Salva avaliação e estratégia
    await assessmentRepo.saveAssessment(prof.id, rawPackageJson.assessment);
    await strategyRepo.saveStrategy(prof.id, rawPackageJson.strategy);
    await planRepo.savePlan(prof.id, rawPackageJson.workoutPlan);

    // Verifica integridade
    const currentAssessment = await assessmentRepo.getCurrentAssessment(prof.id);
    expect(currentAssessment.developmentPriorities.length).toBe(2);
    expect(currentAssessment.developmentPriorities[0].muscleId).toBe('peitoral');

    const activePlan = await planRepo.getActivePlan(prof.id);
    expect(activePlan.name).toBe('Full Body 3x Personalizado');
    expect(activePlan.days[0].exercises[0].exerciseId).toBe('agachamento-livre-barra');
  });

  // CENÁRIO 2: Usuário manual (cria perfil, executa treino, registra séries e valida progressão)
  it('Cenário 2 — Usuário manual executa sessão, registra cargas e motor sugere aumento', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'Mariana Manual' });
    const plan = await planRepo.savePlan(prof.id, {
      name: 'Ficha Upper/Lower',
      days: [
        {
          id: 'dia-upper',
          name: 'Upper A',
          sequence: 1,
          exercises: [
            {
              exerciseId: 'supino-inclinado-halteres',
              name: 'Supino Inclinado com Halteres',
              loadMode: 'per-dumbbell',
              prescription: { sets: 2, repsMin: 8, repsMax: 10, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 }
            }
          ]
        }
      ]
    });

    // Inicia treino
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    expect(session.status).toBe('in_progress');
    const ex = session.exercises[0];

    // Registra Série 1: 18kg, 10 reps (bateu teto de 10)
    await sessionRepo.updateSet(prof.id, session.id, ex.exerciseId, ex.sets[0].id, {
      weight: 18,
      reps: 10,
      rir: 2,
      completed: true
    });

    // Registra Série 2: 18kg, 10 reps (bateu teto de 10)
    const updatedSession = await sessionRepo.updateSet(prof.id, session.id, ex.exerciseId, ex.sets[1].id, {
      weight: 18,
      reps: 10,
      rir: 2,
      completed: true
    });

    const updatedEx = updatedSession.exercises[0];

    // Avalia progressão de carga
    const prog = ProgressionEngine.evaluateProgress(updatedEx.prescription, updatedEx.sets, updatedEx.loadMode);
    expect(prog.action).toBe('increase');
    expect(prog.recommendedLoadChange).toBe(1); // +1kg por halter

    // Finaliza treino
    const finished = await sessionRepo.finishSession(prof.id, session.id, { perceivedEffort: 8 }, false);
    expect(finished.status).toBe('completed');
  });

  // CENÁRIO 4: Múltiplos perfis locais com isolamento e proteção por PIN
  it('Cenário 4 — Dois perfis locais no mesmo dispositivo mantêm dados e PINs isolados', async () => {
    const profA = await profileRepo.createProfile({ displayName: 'Atleta A' }, '1234');
    const profB = await profileRepo.createProfile({ displayName: 'Atleta B' });

    expect(await profileRepo.checkPin(profA.id, '1234')).toBe(true);
    expect(await profileRepo.checkPin(profA.id, '0000')).toBe(false);
    expect(await profileRepo.checkPin(profB.id, 'qualquer')).toBe(true); // sem pin

    // Adiciona pesagens
    await bodyRepo.addWeight(profA.id, 80.0);
    await bodyRepo.addWeight(profB.id, 65.0);

    const weightsA = await bodyRepo.getWeightHistory(profA.id);
    const weightsB = await bodyRepo.getWeightHistory(profB.id);

    expect(weightsA.length).toBe(1);
    expect(weightsA[0].weightKg).toBe(80.0);

    expect(weightsB.length).toBe(1);
    expect(weightsB[0].weightKg).toBe(65.0);
  });

  // CENÁRIO 5: Acompanhamento semanal para o Personal
  it('Cenário 5 — Exporta relatório semanal em Markdown e texto pronto para envio ao assistente', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'Carlos Acompanhamento' });
    const plan = await planRepo.savePlan(prof.id, {
      name: 'Ficha ABC',
      days: [{ id: 'd1', name: 'Treino 1', exercises: [] }]
    });

    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    await sessionRepo.finishSession(prof.id, session.id, { perceivedEffort: 8, notes: 'Ótimo treino' }, false);

    const sessions = await sessionRepo.getSessionHistory(prof.id);
    const report = WeeklyReportService.generateReport({
      profile: prof,
      activePlan: plan,
      sessionsInPeriod: sessions,
      periodStart: '2026-11-20',
      periodEnd: '2026-11-28'
    });

    expect(report.reportData.summary.completedSessionsCount).toBe(1);
    expect(report.markdown).toContain('Carlos Acompanhamento');
    expect(report.markdown).toContain('Treino 1');
    expect(report.markdown).not.toContain('password'); // Nunca exporta segredos
  });

  // CENÁRIO 7: Recuperação de sessão após fechamento acidental
  it('Cenário 7 — Fecha navegador durante treino e recupera sessão ativa intacta', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'Roberta Resiliente' });
    const plan = await planRepo.savePlan(prof.id, {
      name: 'Ficha Rápida',
      days: [
        {
          id: 'd1',
          name: 'Pernas',
          sequence: 1,
          exercises: [
            {
              exerciseId: 'leg-press-45',
              name: 'Leg Press',
              prescription: { sets: 3, repsMin: 10, repsMax: 12, restSeconds: 90 }
            }
          ]
        }
      ]
    });

    // Inicia treino e preenche 1 série
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    await sessionRepo.updateSet(prof.id, session.id, 'leg-press-45', session.exercises[0].sets[0].id, {
      weight: 160,
      reps: 12,
      completed: true
    });

    // Simula fechar e reabrir aplicação (fechar DB e instanciar repo novamente)
    closeDatabase();
    const freshSessionRepo = new WorkoutSessionRepository();

    const recovered = await freshSessionRepo.getActiveSession(prof.id);
    expect(recovered).toBeDefined();
    expect(recovered.id).toBe(session.id);
    expect(recovered.status).toBe('in_progress');
    expect(recovered.exercises[0].sets[0].completed).toBe(true);
    expect(recovered.exercises[0].sets[0].weight).toBe(160);
  });
});
