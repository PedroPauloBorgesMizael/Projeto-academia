import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { closeDatabase } from '../js/database/db.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository, PLAN_CHANGE_ORIGINS } from '../js/repositories/PlanRepository.js';
import { AssessmentRepository } from '../js/repositories/AssessmentRepository.js';
import { PlanAnalyticsService } from '../js/services/PlanAnalyticsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const catalogData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/exercises.json'), 'utf-8'));

describe('Editor Completo de Fichas, Versionamento, Restauração e Indicadores Musculares (v0.10.0)', () => {
  let profileRepo;
  let planRepo;
  let assessmentRepo;
  let prof;

  beforeEach(async () => {
    closeDatabase();
    profileRepo = new ProfileRepository();
    planRepo = new PlanRepository();
    assessmentRepo = new AssessmentRepository();
    prof = await profileRepo.createProfile({ displayName: 'TEST_Editor_Atleta' });
  });

  it('deve criar ficha, adicionar/remover/reordenar dias (ABC -> ABCD), editar exercícios/prescrições e versionar cada alteração', async () => {
    // 1. Cria ficha ABC inicial (v1)
    const v1 = await planRepo.savePlan(prof.id, {
      name: 'TEST_Ficha ABC',
      durationWeeks: 8,
      days: [
        {
          id: 'dia-a',
          name: 'Treino A - Peito',
          sequence: 1,
          exercises: [
            {
              exerciseId: 'supino-reto-barra',
              name: 'Supino Reto com Barra',
              loadMode: 'total-weight',
              prescription: { warmupSets: 1, sets: 3, repsMin: 8, repsMax: 10, targetRirMin: 2, targetRirMax: 3, restSeconds: 120 },
              alternativeExerciseIds: ['supino-reto-halteres']
            }
          ]
        },
        {
          id: 'dia-b',
          name: 'Treino B - Costas',
          sequence: 2,
          exercises: [
            {
              exerciseId: 'puxada-alta-frontal',
              name: 'Puxada Alta Frontal',
              loadMode: 'machine',
              prescription: { sets: 4, repsMin: 8, repsMax: 12, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 }
            }
          ]
        },
        {
          id: 'dia-c',
          name: 'Treino C - Pernas',
          sequence: 3,
          exercises: [
            {
              exerciseId: 'agachamento-livre-barra',
              name: 'Agachamento Livre com Barra',
              loadMode: 'total-weight',
              prescription: { sets: 4, repsMin: 6, repsMax: 8, targetRirMin: 2, targetRirMax: 3, restSeconds: 150 }
            }
          ]
        }
      ]
    }, { origin: PLAN_CHANGE_ORIGINS.AI_IMPORT, reason: 'Importado da IA' });

    expect(v1.version).toBe(1);
    expect(v1.days.length).toBe(3);

    // 2. Transforma ABC em ABCD, reordena dias, adiciona exercício, altera séries/reps/RIR/descanso e configura alternativas (v2)
    const draftV2 = JSON.parse(JSON.stringify(v1));
    draftV2.name = 'TEST_Ficha ABCD Editada';
    // Adiciona Dia D de especialização em ombros
    draftV2.days.push({
      id: 'dia-d',
      name: 'Treino D - Especialização Ombros',
      sequence: 4,
      muscleFocus: 'Deltoides laterais',
      exercises: [
        {
          exerciseId: 'elevacao-lateral-halteres',
          name: 'Elevação Lateral com Halteres',
          loadMode: 'per-dumbbell',
          prescription: { sets: 4, repsMin: 12, repsMax: 15, targetRirMin: 1, targetRirMax: 2, restSeconds: 60 },
          alternativeExerciseIds: ['elevacao-lateral-polia', 'elevacao-lateral-maquina']
        },
        {
          exerciseId: 'desenvolvimento-halteres',
          name: 'Desenvolvimento com Halteres',
          loadMode: 'per-dumbbell',
          prescription: { sets: 3, repsMin: 8, repsMax: 10, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 },
          alternativeExerciseIds: ['desenvolvimento-maquina']
        }
      ]
    });
    // Reordena exercícios do Dia D (coloca Desenvolvimento antes da Elevação Lateral)
    const [el] = draftV2.days[3].exercises.splice(0, 1);
    draftV2.days[3].exercises.push(el);
    // Edita prescrição do Supino no Dia A
    draftV2.days[0].exercises[0].prescription.sets = 4;
    draftV2.days[0].exercises[0].prescription.repsMax = 12;
    draftV2.days[0].exercises[0].prescription.restSeconds = 105;
    draftV2.days[0].exercises[0].alternativeExerciseIds = ['supino-reto-halteres', 'supino-maquina', 'supino-reto-articulado'];

    const v2 = await planRepo.savePlan(prof.id, draftV2, {
      origin: PLAN_CHANGE_ORIGINS.MANUAL_EDIT,
      reason: 'Transformação ABC para ABCD'
    });

    expect(v2.version).toBe(2);
    expect(v2.days.length).toBe(4);
    expect(v2.days[3].exercises[0].exerciseId).toBe('desenvolvimento-halteres');
    expect(v2.days[0].exercises[0].prescription.sets).toBe(4);
    expect(v2.days[0].exercises[0].alternativeExerciseIds.length).toBe(3);

    // 3. Verifica histórico de versões preservado e restaura v1 criando v3!
    const versionsBeforeRestore = await planRepo.getVersionHistory(prof.id, v1.id);
    expect(versionsBeforeRestore.length).toBe(2);
    const v1Record = versionsBeforeRestore.find((v) => v.version === 1);
    expect(v1Record).toBeDefined();

    const v3 = await planRepo.restoreVersion(prof.id, v1.id, v1Record.id, 'Voltando para ABC');
    expect(v3.version).toBe(3);
    expect(v3.days.length).toBe(3);
    expect(v3.name).toBe('TEST_Ficha ABC');

    const allVersions = await planRepo.getVersionHistory(prof.id, v1.id);
    expect(allVersions.length).toBe(3);
    expect(allVersions[0].origin).toBe(PLAN_CHANGE_ORIGINS.VERSION_RESTORE);
  });

  it('deve validar dados inválidos na prescrição antes de salvar', async () => {
    await expect(
      planRepo.savePlan(prof.id, {
        name: 'TEST_Invalida',
        days: [
          {
            id: 'd1',
            name: 'Dia 1',
            exercises: [
              {
                exerciseId: 'supino-reto-barra',
                name: 'Supino',
                prescription: { sets: 3, repsMin: 12, repsMax: 8, restSeconds: 90 }
              }
            ]
          }
        ]
      })
    ).rejects.toThrow(/Faixa de repetições inválida/);
  });

  it('deve calcular indicadores de planejamento muscular (séries diretas, secundárias separadas, frequência, duração estimada e prioridades)', async () => {
    const assessment = await assessmentRepo.saveAssessment(prof.id, {
      developmentPriorities: [
        { muscleId: 'deltoides-laterais', priority: 5, justification: 'Largura' },
        { muscleId: 'peitoral', priority: 4, justification: 'Base' }
      ]
    });

    const plan = {
      name: 'TEST_Plan Analytics',
      days: [
        {
          id: 'd1',
          name: 'Upper 1',
          sequence: 1,
          exercises: [
            { exerciseId: 'supino-reto-barra', name: 'Supino Reto', loadMode: 'total-weight', prescription: { sets: 4, repsMin: 8, repsMax: 10, restSeconds: 120 } },
            { exerciseId: 'elevacao-lateral-halteres', name: 'Elevação Lateral', loadMode: 'per-dumbbell', prescription: { sets: 4, repsMin: 12, repsMax: 15, restSeconds: 60 } }
          ]
        },
        {
          id: 'd2',
          name: 'Upper 2',
          sequence: 2,
          exercises: [
            { exerciseId: 'elevacao-lateral-polia', name: 'Elevação Lateral Polia', loadMode: 'machine', prescription: { sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 } }
          ]
        }
      ]
    };

    const analytics = PlanAnalyticsService.analyzePlan(plan, catalogData, assessment);

    expect(analytics.daysCount).toBe(2);
    expect(analytics.exercisesCount).toBe(3);
    expect(analytics.directSetsByMuscle['peitoral']).toBe(4);
    expect(analytics.directSetsByMuscle['deltoides-laterais']).toBe(7);
    expect(analytics.weeklyFrequencyByMuscle['deltoides-laterais']).toBe(2);
    // Tríceps aparece como secundário do supino, separado das diretas!
    expect(analytics.directSetsByMuscle['triceps']).toBeUndefined();
    expect(analytics.secondarySetsByMuscle['triceps']).toBe(4);
    expect(analytics.avgSessionDurationMinutes).toBeGreaterThan(0);
    expect(analytics.priorityComparison.length).toBe(2);
    expect(analytics.priorityComparison[0].muscleId).toBe('deltoides-laterais');
    expect(analytics.priorityComparison[0].directSetsPlanned).toBe(7);
  });

  it('deve duplicar, arquivar e reativar fichas sem perder o histórico de versões', async () => {
    const p1 = await planRepo.savePlan(prof.id, {
      name: 'TEST_Original',
      days: [{ id: 'd1', name: 'Dia 1', exercises: [] }]
    });
    const copy = await planRepo.duplicatePlan(prof.id, p1.id, 'TEST_Copia');
    expect(copy.id).not.toBe(p1.id);
    expect(copy.isActive).toBe(false);

    await planRepo.setArchiveStatus(prof.id, p1.id, true);
    expect((await planRepo.getById(p1.id)).isArchived).toBe(true);

    await planRepo.activatePlan(prof.id, p1.id);
    expect((await planRepo.getById(p1.id)).isActive).toBe(true);
    expect((await planRepo.getById(p1.id)).isArchived).toBe(false);
  });
});
