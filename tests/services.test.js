import { describe, it, expect, beforeEach } from 'vitest';
import { ProgressionEngine } from '../js/services/ProgressionEngine.js';
import { WeeklyReportService } from '../js/services/WeeklyReportService.js';
import { ImportExportService } from '../js/services/ImportExportService.js';
import { BackupService } from '../js/services/BackupService.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { PlanRepository } from '../js/repositories/PlanRepository.js';
import { closeDatabase } from '../js/database/db.js';

describe('Motor de Progressão de Carga (ProgressionEngine)', () => {
  const prescription = {
    sets: 3,
    repsMin: 8,
    repsMax: 12,
    targetRirMin: 1,
    targetRirMax: 3
  };

  it('deve sugerir aumento quando bater o teto de repetições em todas as séries de trabalho', () => {
    const workSets = [
      { setType: 'work', completed: true, weight: 20, reps: 12, rir: 2, painReported: null },
      { setType: 'work', completed: true, weight: 20, reps: 12, rir: 2, painReported: null },
      { setType: 'work', completed: true, weight: 20, reps: 12, rir: 1, painReported: null }
    ];

    const result = ProgressionEngine.evaluateProgress(prescription, workSets, 'per-dumbbell');
    expect(result.action).toBe('increase');
    expect(result.recommendedLoadChange).toBe(1); // 1kg por halter
    expect(result.reason).toContain('Meta máxima atingida');
  });

  it('deve suspender progressão e emitir aviso caso haja dor ou desconforto relatado', () => {
    const workSets = [
      { setType: 'work', completed: true, weight: 20, reps: 12, rir: 2, painReported: 'fisgada no ombro' },
      { setType: 'work', completed: true, weight: 20, reps: 12, rir: 2, painReported: null }
    ];

    const result = ProgressionEngine.evaluateProgress(prescription, workSets, 'per-dumbbell');
    expect(result.action).toBe('pain_warning');
    expect(result.recommendedLoadChange).toBe(0);
    expect(result.explanation).toContain('Progressão suspensa');
  });

  it('deve sugerir manutenção quando o atleta estiver progredindo dentro da faixa', () => {
    const workSets = [
      { setType: 'work', completed: true, weight: 20, reps: 10, rir: 2, painReported: null },
      { setType: 'work', completed: true, weight: 20, reps: 9, rir: 2, painReported: null },
      { setType: 'work', completed: true, weight: 20, reps: 9, rir: 2, painReported: null }
    ];

    const result = ProgressionEngine.evaluateProgress(prescription, workSets, 'per-dumbbell');
    expect(result.action).toBe('maintain');
    expect(result.recommendedLoadChange).toBe(0);
  });

  it('deve sugerir deload/reavaliação quando repetições caírem abaixo do mínimo prescrito', () => {
    const workSets = [
      { setType: 'work', completed: true, weight: 25, reps: 6, rir: 0, painReported: null },
      { setType: 'work', completed: true, weight: 25, reps: 5, rir: 0, painReported: null }
    ];

    const result = ProgressionEngine.evaluateProgress(prescription, workSets, 'total-weight');
    expect(result.action).toBe('deload');
    expect(result.recommendedLoadChange).toBe(-2); // -2kg na barra
  });
});

describe('Serviço de Importação e Exportação (ImportExportService)', () => {
  it('deve higienizar contra CSV Formula Injection e XSS', () => {
    expect(ImportExportService.sanitizeValue('=1+1')).toBe("'=1+1");
    expect(ImportExportService.sanitizeValue('+cmd|calc')).toBe("'+cmd|calc");
    expect(ImportExportService.sanitizeValue('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
    expect(ImportExportService.sanitizeValue('Supino')).toBe('Supino');

    const rawScript = '<script>alert("hack")</script>';
    expect(ImportExportService.sanitizeHtml(rawScript)).toBe('&lt;script&gt;alert(&quot;hack&quot;)&lt;/script&gt;');
  });

  it('deve detectar e validar pacotes de personalização válidos e rejeitar inválidos', () => {
    const validPkg = {
      schemaVersion: 1,
      type: 'personalization-package',
      packageId: 'pkg-1',
      source: { name: 'ChatGPT' },
      target: { mode: 'create-profile' }
    };
    const resValid = ImportExportService.detectAndValidateJson(validPkg);
    expect(resValid.valid).toBe(true);

    const invalidPkg = {
      type: 'personalization-package'
    };
    const resInvalid = ImportExportService.detectAndValidateJson(invalidPkg);
    expect(resInvalid.valid).toBe(false);
    expect(resInvalid.errors.length).toBeGreaterThan(0);
  });

  it('deve converter CSV em objeto de WorkoutPlan estruturado', () => {
    const csvContent = `diaId,diaNome,sequencia,exercicioId,exercicioNome,ordem,modoCarga,series,repsMin,repsMax,descansoSegundos,rirMin,rirMax,observacoes
dia-a,Peito,1,supino-reto-barra,Supino Reto,1,total-weight,3,8,10,120,2,3,Aquecer`;

    const { plan, errors } = ImportExportService.parseWorkoutPlanCsv(csvContent);
    expect(errors.length).toBe(0);
    expect(plan.days.length).toBe(1);
    expect(plan.days[0].exercises[0].exerciseId).toBe('supino-reto-barra');
    expect(plan.days[0].exercises[0].prescription.sets).toBe(3);
  });
});

describe('Serviço de Backup e Restauração Criptografada', () => {
  beforeEach(() => {
    closeDatabase();
  });

  it('deve criar backup criptografado com senha e restaurá-lo com fidelidade total', async () => {
    const profileRepo = new ProfileRepository();
    const planRepo = new PlanRepository();

    const prof = await profileRepo.createProfile({ displayName: 'Atleta do Backup' });
    await planRepo.savePlan(prof.id, {
      name: 'Ficha Salva no Backup',
      days: [{ id: 'd1', name: 'Treino 1', sequence: 1, exercises: [] }]
    });

    const backupPassword = 'minha-chave-secreta-2026';
    const backupData = await BackupService.createBackup(prof.id, false, backupPassword);

    expect(backupData.encrypted).toBe(true);
    expect(backupData.cryptoMetadata.algorithm).toBe('AES-GCM');
    expect(backupData.stores.ciphertext).toBeDefined();

    // Simula exclusão dos dados
    await profileRepo.deleteProfileCascade(prof.id);
    expect(await profileRepo.getById(prof.id)).toBeUndefined();

    // Restaura o backup com a senha
    const restoreResult = await BackupService.restoreBackup(backupData, backupPassword);
    expect(restoreResult.success).toBe(true);

    // Confere se o perfil e suas fichas foram recuperados com perfeição
    const restoredProf = await profileRepo.getById(prof.id);
    expect(restoredProf).toBeDefined();
    expect(restoredProf.displayName).toBe('Atleta do Backup');

    const restoredPlans = await planRepo.getAllByProfile(prof.id);
    expect(restoredPlans.length).toBe(1);
    expect(restoredPlans[0].name).toBe('Ficha Salva no Backup');
  });
});
