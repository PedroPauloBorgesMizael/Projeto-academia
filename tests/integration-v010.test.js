import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDatabase, closeDatabase, DB_NAME, STORES } from '../js/database/db.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository, PLAN_CHANGE_ORIGINS } from '../js/repositories/PlanRepository.js';
import { WorkoutSessionRepository } from '../js/repositories/WorkoutSessionRepository.js';
import { ExerciseRepository, NATIVE_CATALOG_VERSION } from '../js/repositories/ExerciseRepository.js';
import { ExercisePreferenceRepository } from '../js/repositories/ExercisePreferenceRepository.js';
import { ImportExportService } from '../js/services/ImportExportService.js';
import { PromptGenerator } from '../js/services/PromptGenerator.js';
import { WeeklyReportService } from '../js/services/WeeklyReportService.js';
import { CatalogService } from '../js/services/CatalogService.js';
import { BackupService } from '../js/services/BackupService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const catalogData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/exercises.json'), 'utf-8'));

describe('Integração, Retrocompatibilidade, Relatório Semanal com Substituições e Migração v1->v2', () => {
  let profileRepo;
  let planRepo;
  let sessionRepo;
  let exerciseRepo;
  let prefRepo;

  beforeEach(async () => {
    closeDatabase();
    profileRepo = new ProfileRepository();
    planRepo = new PlanRepository();
    sessionRepo = new WorkoutSessionRepository();
    exerciseRepo = new ExerciseRepository();
    prefRepo = new ExercisePreferenceRepository();
    await exerciseRepo.syncNativeCatalog(catalogData, NATIVE_CATALOG_VERSION);
  });

  it('deve importar JSON antigo sem alternativeExerciseIds e JSON novo com alternativeExerciseIds', async () => {
    const legacyPlanJson = {
      schemaVersion: 1,
      type: 'workout-plan',
      planId: 'legacy-plan-001',
      name: 'TEST_Ficha Legada Sem Alternativas',
      days: [
        {
          id: 'd1',
          name: 'Treino A',
          sequence: 1,
          exercises: [
            {
              exerciseId: 'supino-reto-barra',
              name: 'Supino Reto com Barra',
              loadMode: 'total-weight',
              prescription: { sets: 3, repsMin: 8, repsMax: 10, restSeconds: 120 }
            }
          ]
        }
      ]
    };

    const valLegacy = ImportExportService.detectAndValidateJson(legacyPlanJson);
    expect(valLegacy.valid).toBe(true);

    const modernPlanJson = {
      ...legacyPlanJson,
      planId: 'modern-plan-002',
      name: 'TEST_Ficha Moderna Com Alternativas',
      days: [
        {
          ...legacyPlanJson.days[0],
          exercises: [
            {
              ...legacyPlanJson.days[0].exercises[0],
              alternativeExerciseIds: ['supino-reto-halteres', 'supino-maquina', 'supino-reto-articulado']
            }
          ]
        }
      ]
    };

    const valModern = ImportExportService.detectAndValidateJson(modernPlanJson);
    expect(valModern.valid).toBe(true);

    const prof = await profileRepo.createProfile({ displayName: 'TEST_Import_Atleta' });
    const saved = await planRepo.savePlan(prof.id, valModern.data);
    expect(saved.days[0].exercises[0].alternativeExerciseIds).toEqual(['supino-reto-halteres', 'supino-maquina', 'supino-reto-articulado']);
  });

  it('deve exportar ficha modificada em JSON e reimportá-la preservando integridade total (round-trip)', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'TEST_Roundtrip' });
    const original = await planRepo.savePlan(prof.id, {
      name: 'TEST_Ficha Exportada',
      durationWeeks: 10,
      days: [
        {
          id: 'd1',
          name: 'Treino A',
          muscleFocus: 'Peitoral',
          exercises: [
            {
              exerciseId: 'supino-inclinado-halteres',
              name: 'Supino Inclinado com Halteres',
              loadMode: 'per-dumbbell',
              prescription: { warmupSets: 2, sets: 4, repsMin: 8, repsMax: 10, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 },
              alternativeExerciseIds: ['supino-inclinado-barra', 'supino-inclinado-maquina'],
              notes: 'Descer devagar'
            }
          ]
        }
      ]
    });

    const exportedJson = ImportExportService.exportWorkoutPlanToJson(original);
    const jsonString = JSON.stringify(exportedJson);
    const revalidated = ImportExportService.detectAndValidateJson(jsonString);

    expect(revalidated.valid).toBe(true);
    expect(revalidated.type).toBe('workout-plan');
    expect(revalidated.data.days[0].exercises[0].prescription.warmupSets).toBe(2);
    expect(revalidated.data.days[0].exercises[0].alternativeExerciseIds).toEqual(['supino-inclinado-barra', 'supino-inclinado-maquina']);
  });

  it('deve gerar prompt atualizado com catálogo compacto, regras de alternativas e exportações filtradas por equipamento', () => {
    const prompt = PromptGenerator.generateOnboardingPrompt(
      { displayName: 'TEST_User', availableEquipment: ['halteres', 'peso-corporal'] },
      catalogData
    );
    expect(prompt).toContain('alternativeExerciseIds');
    expect(prompt).toContain('NUNCA transfira cargas entre exercícios diferentes');
    expect(prompt).toContain('CATÁLOGO COMPACTO');

    const compactFiltered = CatalogService.exportCompactCatalogForAI(catalogData, ['halteres']);
    expect(compactFiltered.totalExercises).toBeGreaterThan(15);
    expect(compactFiltered.exercises.every((e) => e.equipment === 'halteres')).toBe(true);
    // Compacto não deve carregar descrições longas desnecessárias
    expect(compactFiltered.exercises[0].instructions).toBeUndefined();
  });

  it('deve gerar relatório semanal fiel refletindo substituições parciais sem marcar exercício original como 100% concluído', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'TEST_Relatorio_Sub' });
    const plan = await planRepo.savePlan(prof.id, {
      name: 'TEST_Ficha Relatório',
      days: [
        {
          id: 'd1',
          name: 'Upper A',
          exercises: [
            {
              exerciseId: 'supino-inclinado-halteres',
              name: 'Supino Inclinado com Halteres',
              loadMode: 'per-dumbbell',
              prescription: { sets: 3, repsMin: 8, repsMax: 10, restSeconds: 90 }
            }
          ]
        }
      ]
    });

    const session = await sessionRepo.startSession(prof.id, plan, plan.days[0]);
    const orig = session.exercises[0];
    // Conclui 1 série no original (20kg)
    await sessionRepo.updateSet(prof.id, session.id, orig.id, orig.sets[0].id, { weight: 20, reps: 10, completed: true });

    // Substitui por Supino Inclinado Máquina para as 2 séries restantes (45kg)
    const { session: subSession, substitutionEvent, newSegment } = await sessionRepo.substituteExercise(
      prof.id,
      session.id,
      orig.id,
      catalogData.find((e) => e.id === 'supino-inclinado-maquina'),
      { scope: 'session', reason: 'Halter de 22kg ocupado' }
    );
    await prefRepo.logSubstitution(prof.id, substitutionEvent);

    await sessionRepo.updateSet(prof.id, subSession.id, newSegment.id, newSegment.sets[0].id, { weight: 45, reps: 10, completed: true });
    await sessionRepo.updateSet(prof.id, subSession.id, newSegment.id, newSegment.sets[1].id, { weight: 45, reps: 9, completed: true });

    const finished = await sessionRepo.finishSession(prof.id, subSession.id, { perceivedEffort: 8 }, false);
    const versions = await planRepo.getVersionHistory(prof.id, plan.id);
    const subHist = await prefRepo.getSubstitutionHistory(prof.id);

    const today = finished.date;
    const report = WeeklyReportService.generateReport({
      profile: prof,
      activePlan: plan,
      sessionsInPeriod: [finished],
      periodStart: today,
      periodEnd: today,
      catalog: catalogData,
      planVersions: versions,
      substitutionHistory: subHist
    });

    expect(report.reportData.summary.substitutionsCount).toBe(1);
    expect(report.reportData.summary.totalSetsCompleted).toBe(3);
    // Verifica que o exercício original tem apenas 1/3 séries (PARCIALMENTE SUBSTITUÍDO) e NÃO 3/3!
    const origEntry = report.reportData.sessionDetails[0].executedExercises[0];
    expect(origEntry.exerciseId).toBe('supino-inclinado-halteres');
    expect(origEntry.status).toBe('partially_substituted');
    expect(origEntry.completedSetsCount).toBe(1);
    expect(origEntry.prescribedSets).toBe(3);

    const subEntry = report.reportData.sessionDetails[0].executedExercises[1];
    expect(subEntry.exerciseId).toBe('supino-inclinado-maquina');
    expect(subEntry.completedSetsCount).toBe(2);

    // Histórico individual separado por exerciseId
    expect(report.reportData.exerciseLoadHistory.length).toBe(2);
    expect(report.markdown).toContain('PARCIALMENTE SUBSTITUÍDO');
    expect(report.markdown).toContain('Halter de 22kg ocupado');
  });

  it('deve restaurar backup antigo no formato v1 (sem stores v2) mantendo compatibilidade total', async () => {
    const legacyV1Backup = {
      schemaVersion: 1,
      type: 'treine-me-backup',
      backupId: 'backup-v1-legacy-test',
      createdAt: '2026-11-28T10:00:00.000Z',
      formatVersion: '1.0.0',
      scope: 'single-profile',
      targetProfileId: 'prof-legacy-v1',
      encrypted: false,
      cryptoMetadata: null,
      includesPhotos: false,
      stores: {
        profiles: [{ id: 'prof-legacy-v1', displayName: 'TEST_Backup_Legado_v1', hasPin: false, isArchived: false }],
        plans: [{ id: 'plan-legacy-v1', planId: 'plan-legacy-v1', profileId: 'prof-legacy-v1', name: 'Ficha v1', version: 1, isActive: true, days: [] }]
      }
    };

    const res = await BackupService.restoreBackup(legacyV1Backup, null);
    expect(res.success).toBe(true);
    expect(res.recordsCount).toBe(2);

    const restoredProf = await profileRepo.getById('prof-legacy-v1');
    expect(restoredProf.displayName).toBe('TEST_Backup_Legado_v1');
    const restoredPlan = await planRepo.getById('plan-legacy-v1');
    expect(restoredPlan.name).toBe('Ficha v1');
  });

  it('deve executar migração formal de IndexedDB v1 para v2 preservando 100% dos dados pré-existentes', async () => {
    closeDatabase();
    // Apaga o DB de teste e cria explicitamente um banco na VERSÃO 1 populado com perfil, ficha e sessão
    await new Promise((resolve) => {
      const delReq = indexedDB.deleteDatabase(DB_NAME);
      delReq.onsuccess = () => resolve();
      delReq.onerror = () => resolve();
    });

    await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        const pStore = db.createObjectStore(STORES.PROFILES, { keyPath: 'id' });
        pStore.createIndex('createdAt', 'createdAt');
        const exStore = db.createObjectStore(STORES.EXERCISES, { keyPath: 'id' });
        exStore.createIndex('primaryMuscle', 'primaryMuscle');
        exStore.createIndex('profileId', 'profileId');
        const planStore = db.createObjectStore(STORES.PLANS, { keyPath: 'id' });
        planStore.createIndex('profileId', 'profileId');
        const sessStore = db.createObjectStore(STORES.WORKOUT_SESSIONS, { keyPath: 'id' });
        sessStore.createIndex('profileId', 'profileId');
        db.createObjectStore(STORES.MIGRATIONS, { keyPath: 'version' });
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        const tx = db.transaction([STORES.PROFILES, STORES.PLANS, STORES.WORKOUT_SESSIONS], 'readwrite');
        tx.objectStore(STORES.PROFILES).put({ id: 'legacy-u1', displayName: 'TEST_Usuario_V1', hasPin: true, createdAt: '2026-01-01T00:00:00Z' });
        tx.objectStore(STORES.PLANS).put({ id: 'legacy-p1', profileId: 'legacy-u1', name: 'Ficha V1 Preservada', version: 1, isActive: true, days: [] });
        tx.objectStore(STORES.WORKOUT_SESSIONS).put({ id: 'legacy-s1', profileId: 'legacy-u1', dayName: 'Treino Antigo', status: 'completed', date: '2026-01-02', exercises: [] });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
      };
      req.onerror = (e) => reject(e.target.error);
    });

    // Agora abre via openDatabase() (que migra v1 -> v2)
    const migratedDb = await openDatabase();
    expect(migratedDb.version).toBe(2);
    expect(migratedDb.objectStoreNames.contains(STORES.EXERCISE_PREFERENCES)).toBe(true);
    expect(migratedDb.objectStoreNames.contains(STORES.SUBSTITUTION_HISTORY)).toBe(true);

    // Confere preservação integral dos dados v1!
    const preservedProfile = await profileRepo.getById('legacy-u1');
    expect(preservedProfile).toBeDefined();
    expect(preservedProfile.displayName).toBe('TEST_Usuario_V1');
    expect(preservedProfile.hasPin).toBe(true);

    const preservedPlan = await planRepo.getById('legacy-p1');
    expect(preservedPlan).toBeDefined();
    expect(preservedPlan.name).toBe('Ficha V1 Preservada');

    const preservedSession = await sessionRepo.getById('legacy-s1');
    expect(preservedSession).toBeDefined();
    expect(preservedSession.dayName).toBe('Treino Antigo');
  });
});
