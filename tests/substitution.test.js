import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { closeDatabase } from '../js/database/db.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository } from '../js/repositories/PlanRepository.js';
import { WorkoutSessionRepository } from '../js/repositories/WorkoutSessionRepository.js';
import { ExerciseRepository, NATIVE_CATALOG_VERSION } from '../js/repositories/ExerciseRepository.js';
import { ExercisePreferenceRepository } from '../js/repositories/ExercisePreferenceRepository.js';
import { BodyEvolutionRepository } from '../js/repositories/BodyEvolutionRepository.js';
import { ExerciseHistoryService } from '../js/services/ExerciseHistoryService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const catalogData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/exercises.json'), 'utf-8'));
const byId = (id) => catalogData.find((e) => e.id === id);

describe('Substituição Inteligente durante Sessão, Histórico Independente e Edição Live (v0.10.0)', () => {
  let profileRepo;
  let planRepo;
  let sessionRepo;
  let exerciseRepo;
  let prefRepo;
  let bodyRepo;
  let prof;
  let plan;

  beforeEach(async () => {
    closeDatabase();
    profileRepo = new ProfileRepository();
    planRepo = new PlanRepository();
    sessionRepo = new WorkoutSessionRepository();
    exerciseRepo = new ExerciseRepository();
    prefRepo = new ExercisePreferenceRepository();
    bodyRepo = new BodyEvolutionRepository();

    await exerciseRepo.syncNativeCatalog(catalogData, NATIVE_CATALOG_VERSION);
    prof = await profileRepo.createProfile({ displayName: 'TEST_Substituicao_Atleta' });
    plan = await planRepo.savePlan(prof.id, {
      name: 'TEST_Ficha Upper',
      days: [
        {
          id: 'dia-a',
          name: 'Upper A',
          sequence: 1,
          exercises: [
            {
              exerciseId: 'supino-inclinado-halteres',
              name: 'Supino Inclinado com Halteres',
              loadMode: 'per-dumbbell',
              prescription: { sets: 3, repsMin: 8, repsMax: 10, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 },
              alternativeExerciseIds: ['supino-inclinado-maquina', 'supino-inclinado-barra']
            },
            {
              exerciseId: 'prancha-isometrica',
              name: 'Prancha Isométrica',
              loadMode: 'duration',
              prescription: { sets: 3, durationSecondsMin: 45, durationSecondsMax: 60, targetRirMin: 2, targetRirMax: 3, restSeconds: 60 }
            }
          ]
        }
      ]
    });
  });

  it('deve substituir antes da 1ª série (Opção A — somente na sessão), sem copiar cargas e preservando a ficha original', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const targetSeg = session.exercises[0];

    const { session: updated } = await sessionRepo.substituteExercise(
      prof.id,
      session.id,
      targetSeg.id,
      byId('supino-inclinado-maquina'),
      { scope: 'session', reason: 'Banco inclinado ocupado' }
    );

    expect(updated.exercises.length).toBe(2);
    expect(updated.exercises[0].exerciseId).toBe('supino-inclinado-maquina');
    expect(updated.exercises[0].originalExerciseId).toBe('supino-inclinado-halteres');
    expect(updated.exercises[0].sets.length).toBe(3);
    expect(updated.exercises[0].sets.every((s) => s.weight === null && s.exerciseId === 'supino-inclinado-maquina')).toBe(true);

    // Ficha original permanece inalterada!
    const currentPlan = await planRepo.getById(plan.id);
    expect(currentPlan.version).toBe(1);
    expect(currentPlan.days[0].exercises[0].exerciseId).toBe('supino-inclinado-halteres');
  });

  it('deve substituir após 1 série concluída preservando integralmente a série feita e atribuindo apenas as 2 restantes ao substituto sem duplicar volume', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const origSeg = session.exercises[0];

    // Realiza 1 série no exercício original: 22kg x 10 reps
    await sessionRepo.updateSet(prof.id, session.id, origSeg.id, origSeg.sets[0].id, {
      weight: 22,
      reps: 10,
      rir: 2,
      completed: true
    });

    // Substitui por Supino Inclinado na Máquina
    const { session: afterSub, newSegment } = await sessionRepo.substituteExercise(
      prof.id,
      session.id,
      origSeg.id,
      byId('supino-inclinado-maquina'),
      { scope: 'session', reason: 'Dor leve no punho com halter', keepOnlyRemainingSets: true }
    );

    // Agora o slot tem 2 segmentos: 1 série no original + 2 séries no substituto = 3 séries totais (ZERO duplicidade!)
    const slotSegments = afterSub.exercises.filter((e) => e.slotId === afterSub.exercises[0].slotId);
    expect(slotSegments.length).toBe(2);

    const originalSegment = slotSegments[0];
    const substituteSegment = slotSegments[1];

    expect(originalSegment.exerciseId).toBe('supino-inclinado-halteres');
    expect(originalSegment.status).toBe('partially_substituted');
    expect(originalSegment.sets.length).toBe(1);
    expect(originalSegment.sets[0].completed).toBe(true);
    expect(originalSegment.sets[0].weight).toBe(22);
    expect(originalSegment.sets[0].exerciseId).toBe('supino-inclinado-halteres');

    expect(substituteSegment.id).toBe(newSegment.id);
    expect(substituteSegment.exerciseId).toBe('supino-inclinado-maquina');
    expect(substituteSegment.sets.length).toBe(2);
    expect(substituteSegment.sets.every((s) => !s.completed && s.weight === null && s.exerciseId === 'supino-inclinado-maquina')).toBe(true);

    // Soma de séries planejadas no slot = 1 + 2 = 3 (igual à prescrição original!)
    expect(originalSegment.sets.length + substituteSegment.sets.length).toBe(3);
  });

  it('deve aplicar substituição permanente (Opção B) criando nova versão da ficha e preservando versão anterior', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const origSeg = session.exercises[0];

    await sessionRepo.substituteExercise(
      prof.id,
      session.id,
      origSeg.id,
      byId('supino-inclinado-articulado'),
      { scope: 'permanent', reason: 'Preferência pela máquina articulada' }
    );
    const updatedPlan = await planRepo.applyPermanentSubstitution(
      prof.id,
      plan.id,
      'dia-a',
      'supino-inclinado-halteres',
      byId('supino-inclinado-articulado'),
      null,
      'Preferência pela máquina articulada'
    );

    expect(updatedPlan.version).toBe(2);
    expect(updatedPlan.days[0].exercises[0].exerciseId).toBe('supino-inclinado-articulado');

    const versions = await planRepo.getVersionHistory(prof.id, plan.id);
    expect(versions.length).toBe(2);
    expect(versions[0].version).toBe(2);
    expect(versions[0].origin).toBe('permanent-substitution');
    expect(versions[1].version).toBe(1);
    expect(versions[1].newSnapshot.days[0].exercises[0].exerciseId).toBe('supino-inclinado-halteres');
  });

  it('deve suportar Opção C (salvar alternativa favorita sem alterar a ficha)', async () => {
    await prefRepo.addPreferredAlternative(prof.id, 'supino-inclinado-halteres', 'supino-inclinado-smith');
    const pref = await prefRepo.getPreference(prof.id, 'supino-inclinado-halteres');
    expect(pref.preferredAlternativeIds).toContain('supino-inclinado-smith');

    const currentPlan = await planRepo.getById(plan.id);
    expect(currentPlan.version).toBe(1);
    expect(currentPlan.days[0].exercises[0].exerciseId).toBe('supino-inclinado-halteres');
  });

  it('deve suportar substituições consecutivas e retorno ao exercício original mantendo todos os segmentos íntegros e recuperáveis após recarregamento', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const seg1 = session.exercises[0];

    // Série 1 no original (halteres)
    await sessionRepo.updateSet(prof.id, session.id, seg1.id, seg1.sets[0].id, { weight: 20, reps: 10, completed: true });

    // Substitui para máquina (restam 2 séries)
    const r1 = await sessionRepo.substituteExercise(prof.id, session.id, seg1.id, byId('supino-inclinado-maquina'), { scope: 'session' });
    const seg2 = r1.newSegment;

    // Série 2 na máquina
    await sessionRepo.updateSet(prof.id, session.id, seg2.id, seg2.sets[0].id, { weight: 50, reps: 10, completed: true });

    // Retorna ao exercício original (halteres) para a última série!
    const r2 = await sessionRepo.substituteExercise(prof.id, session.id, seg2.id, byId('supino-inclinado-halteres'), { scope: 'session', reason: 'Banco vagou' });
    const seg3 = r2.newSegment;
    expect(seg3.substitutionInfo.isReturnToOriginal).toBe(true);
    expect(seg3.sets.length).toBe(1);

    await sessionRepo.updateSet(prof.id, session.id, seg3.id, seg3.sets[0].id, { weight: 20, reps: 9, completed: true });

    // Simula fechamento e recarregamento do app!
    closeDatabase();
    const freshRepo = new WorkoutSessionRepository();
    const recovered = await freshRepo.getActiveSession(prof.id);

    const slotSegments = recovered.exercises.filter((e) => e.slotId === seg1.slotId);
    expect(slotSegments.length).toBe(3);
    expect(slotSegments[0].exerciseId).toBe('supino-inclinado-halteres');
    expect(slotSegments[0].sets[0].weight).toBe(20);
    expect(slotSegments[1].exerciseId).toBe('supino-inclinado-maquina');
    expect(slotSegments[1].sets[0].weight).toBe(50);
    expect(slotSegments[2].exerciseId).toBe('supino-inclinado-halteres');
    expect(slotSegments[2].sets[0].reps).toBe(9);
  });

  it('deve manter histórico e PRs estritamente independentes por exerciseId (nunca copiar cargas entre exercícios)', async () => {
    // Sessão 1 com Supino Inclinado Halteres (24kg)
    const s1 = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const exHalter = s1.exercises[0];
    await sessionRepo.updateSet(prof.id, s1.id, exHalter.id, exHalter.sets[0].id, { weight: 24, reps: 10, rir: 2, completed: true });
    await sessionRepo.updateSet(prof.id, s1.id, exHalter.id, exHalter.sets[1].id, { weight: 24, reps: 10, rir: 2, completed: true });
    await sessionRepo.updateSet(prof.id, s1.id, exHalter.id, exHalter.sets[2].id, { weight: 24, reps: 10, rir: 2, completed: true });
    await sessionRepo.finishSession(prof.id, s1.id, { perceivedEffort: 8 }, false);
    await bodyRepo.checkAndUpdatePersonalRecord(prof.id, 'supino-inclinado-halteres', 'Supino Inclinado com Halteres', 24, 10);

    const historySessions = await sessionRepo.getSessionHistory(prof.id);
    const prs = await bodyRepo.getPersonalRecords(prof.id);

    const histHalter = ExerciseHistoryService.getExerciseHistory('supino-inclinado-halteres', historySessions, prs, plan.days[0].exercises[0].prescription, byId('supino-inclinado-halteres'));
    expect(histHalter.isFirstExecution).toBe(false);
    expect(histHalter.lastWeight).toBe(24);
    expect(histHalter.personalRecord.weightKg).toBe(24);
    expect(histHalter.progression.action).toBe('increase');

    // Para Supino Inclinado na Máquina (nunca executado), deve apresentar primeira execução SEM copiar 24kg!
    const histMaquina = ExerciseHistoryService.getExerciseHistory('supino-inclinado-maquina', historySessions, prs, plan.days[0].exercises[0].prescription, byId('supino-inclinado-maquina'));
    expect(histMaquina.isFirstExecution).toBe(true);
    expect(histMaquina.lastWeight).toBeNull();
    expect(histMaquina.personalRecord).toBeNull();
  });

  it('deve bloquear substituição incompatível (reps <-> duration) sem ajuste explícito e permitir quando ajustado', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const plankSeg = session.exercises[1]; // duration

    // Tentar trocar Prancha (duration) por Abdominal Infra (reps) sem adjustedPrescription -> erro!
    await expect(
      sessionRepo.substituteExercise(prof.id, session.id, plankSeg.id, byId('abdominal-infra-paralela'), { scope: 'session' })
    ).rejects.toThrow(/Modalidade incompatível/);

    // Com prescrição explícita ajustada -> sucesso e limpa campos de duration!
    const { session: ok } = await sessionRepo.substituteExercise(
      prof.id,
      session.id,
      plankSeg.id,
      byId('abdominal-infra-paralela'),
      {
        scope: 'session',
        adjustedPrescription: { sets: 3, repsMin: 12, repsMax: 15, restSeconds: 60 }
      }
    );

    const replaced = ok.exercises[1];
    expect(replaced.exerciseId).toBe('abdominal-infra-paralela');
    expect(replaced.recordType).toBe('reps');
    expect(replaced.prescription.repsMin).toBe(12);
    expect(replaced.prescription.durationSecondsMin).toBeNull();
  });

  it('deve proteger séries concluídas contra exclusão silenciosa durante edição temporária da sessão', async () => {
    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const ex = session.exercises[0];

    await sessionRepo.updateSet(prof.id, session.id, ex.id, ex.sets[0].id, { weight: 20, reps: 10, completed: true });

    // Não permite remover série concluída sem allowCompleted: true
    await expect(
      sessionRepo.removeSet(prof.id, session.id, ex.id, ex.sets[0].id)
    ).rejects.toThrow(/Confirmação obrigatória/);

    // Permite remover série pendente
    const afterRemove = await sessionRepo.removeSet(prof.id, session.id, ex.id, ex.sets[2].id);
    expect(afterRemove.exercises[0].sets.length).toBe(2);
    expect(afterRemove.exercises[0].sets[0].completed).toBe(true);
  });
});
