import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { closeDatabase } from '../js/database/db.js';
import { ExerciseRepository, NATIVE_CATALOG_VERSION } from '../js/repositories/ExerciseRepository.js';
import { ExercisePreferenceRepository } from '../js/repositories/ExercisePreferenceRepository.js';
import { ProfileRepository } from '../js/repositories/ProfileRepository.js';
import { CatalogService } from '../js/services/CatalogService.js';
import { AlternativeExerciseService, SAFETY_PAIN_NOTICE } from '../js/services/AlternativeExerciseService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const catalogData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../data/exercises.json'), 'utf-8'));

describe('Catálogo Nativo de Exercícios, Pesquisa, Filtros e Isolamento (v0.10.0)', () => {
  let exerciseRepo;
  let prefRepo;
  let profileRepo;

  beforeEach(async () => {
    closeDatabase();
    exerciseRepo = new ExerciseRepository();
    prefRepo = new ExercisePreferenceRepository();
    profileRepo = new ProfileRepository();
    await exerciseRepo.syncNativeCatalog(catalogData, NATIVE_CATALOG_VERSION);
  });

  it('deve possuir entre 150 e 200 exercícios distintos com IDs únicos e todos os 25 IDs legados preservados', () => {
    expect(catalogData.length).toBeGreaterThanOrEqual(150);
    expect(catalogData.length).toBeLessThanOrEqual(200);

    const ids = new Set(catalogData.map((e) => e.id));
    expect(ids.size).toBe(catalogData.length);

    const legacyIds = [
      'supino-reto-barra', 'supino-inclinado-halteres', 'crucifixo-polia-crossover',
      'peck-deck', 'puxada-alta-frontal', 'remada-curvada-barra', 'remada-baixa-triangulo',
      'remada-serrote-halteres', 'desenvolvimento-halteres', 'elevacao-lateral-halteres',
      'crucifixo-inverso-maquina', 'face-pull', 'rosca-direta-barra-w',
      'rosca-martelo-halteres', 'triceps-pulley-corda', 'triceps-testa-barra-w',
      'agachamento-livre-barra', 'leg-press-45', 'cadeira-extensora', 'mesa-flexora',
      'stiff-barra', 'elevacao-pelvica-barra', 'panturrilha-em-pe-maquina',
      'abdominal-infra-paralela', 'prancha-isometrica'
    ];
    for (const id of legacyIds) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('deve conter exclusivamente grupos musculares oficiais válidos e cobrir todos os 19 grupos', () => {
    const validMuscles = new Set(CatalogService.getValidMuscles());
    const coveredPrimary = new Set();

    for (const ex of catalogData) {
      expect(validMuscles.has(ex.primaryMuscle)).toBe(true);
      coveredPrimary.add(ex.primaryMuscle);
      for (const sec of ex.secondaryMuscles || []) {
        expect(validMuscles.has(sec)).toBe(true);
      }
    }
    expect(coveredPrimary.size).toBe(19);
  });

  it('deve conter modalidades de carga válidas e referências de alternativas 100% existentes no catálogo', () => {
    const validLoadModes = new Set([
      'per-dumbbell', 'total-weight', 'bodyweight',
      'bodyweight-plus-weight', 'assisted', 'machine', 'duration'
    ]);
    const idSet = new Set(catalogData.map((e) => e.id));

    for (const ex of catalogData) {
      expect(validLoadModes.has(ex.loadMode)).toBe(true);
      expect(ex.movementPattern).toBeTruthy();
      expect(ex.alternatives.length).toBeGreaterThanOrEqual(3);
      for (const altId of ex.alternatives) {
        expect(idSet.has(altId)).toBe(true);
        expect(altId).not.toBe(ex.id);
      }
    }
  });

  it('deve pesquisar por nome, sinônimos e tolerar ausência de acentos e diferenças de maiúsculas/minúsculas', () => {
    // Sem acento e caixa mista: "elevacao pelvica" deve encontrar "Elevação Pélvica com Barra"
    const res1 = CatalogService.filterExercises(catalogData, { query: 'ELEVACAO pelvica' });
    expect(res1.some((e) => e.id === 'elevacao-pelvica-barra')).toBe(true);

    // Sinônimo em inglês: "skull crusher" deve encontrar "Tríceps Testa com Barra W"
    const res2 = CatalogService.filterExercises(catalogData, { query: 'skull crusher' });
    expect(res2.some((e) => e.id === 'triceps-testa-barra-w')).toBe(true);

    // Pesquisa com acento: "tríceps francês"
    const res3 = CatalogService.filterExercises(catalogData, { query: 'triceps frances' });
    expect(res3.some((e) => e.id === 'triceps-frances-halteres')).toBe(true);
  });

  it('deve filtrar corretamente por grupo muscular, equipamento, padrão de movimento e favoritos', async () => {
    const prof = await profileRepo.createProfile({ displayName: 'TEST_Filtro_Atleta' });
    await prefRepo.toggleFavorite(prof.id, 'supino-inclinado-halteres', true);
    const prefMap = await prefRepo.getAllPreferencesMap(prof.id);

    const byMuscle = CatalogService.filterExercises(catalogData, { muscle: 'peitoral-superior' });
    expect(byMuscle.length).toBeGreaterThanOrEqual(5);
    expect(byMuscle.every((e) => e.primaryMuscle === 'peitoral-superior')).toBe(true);

    const byEquipment = CatalogService.filterExercises(catalogData, { equipment: 'barra-w' });
    expect(byEquipment.length).toBeGreaterThanOrEqual(3);
    expect(byEquipment.every((e) => e.equipment === 'barra-w')).toBe(true);

    const byPattern = CatalogService.filterExercises(catalogData, { movementPattern: 'dobradica-quadril' });
    expect(byPattern.some((e) => e.id === 'stiff-barra')).toBe(true);
    expect(byPattern.every((e) => e.movementPattern === 'dobradica-quadril')).toBe(true);

    const byFav = CatalogService.filterExercises(catalogData, { onlyFavorites: true }, prefMap);
    expect(byFav.length).toBe(1);
    expect(byFav[0].id).toBe('supino-inclinado-halteres');
  });

  it('deve cadastrar exercícios personalizados com isolamento estrito por perfil e proteger catálogo nativo', async () => {
    const profA = await profileRepo.createProfile({ displayName: 'TEST_Custom_A' });
    const profB = await profileRepo.createProfile({ displayName: 'TEST_Custom_B' });

    const customA = await exerciseRepo.createCustomExercise(profA.id, {
      name: 'TEST_Supino Máquina Especial Academia A',
      primaryMuscle: 'peitoral',
      equipment: 'maquina-articulada',
      movementPattern: 'empurrar-horizontal',
      loadMode: 'machine'
    });

    const availA = await exerciseRepo.getAvailableExercises(profA.id);
    const availB = await exerciseRepo.getAvailableExercises(profB.id);

    expect(availA.some((e) => e.id === customA.id)).toBe(true);
    expect(availB.some((e) => e.id === customA.id)).toBe(false);

    // Perfil B não pode editar nem excluir o exercício do Perfil A
    await expect(exerciseRepo.updateCustomExercise(profB.id, customA.id, { name: 'Hack' })).rejects.toThrow();
    await expect(exerciseRepo.deleteCustomExercise(profB.id, customA.id)).rejects.toThrow();

    // Nenhum perfil pode editar ou excluir exercício nativo
    await expect(exerciseRepo.updateCustomExercise(profA.id, 'supino-reto-barra', { name: 'Alterado' })).rejects.toThrow();
    await expect(exerciseRepo.deleteCustomExercise(profA.id, 'supino-reto-barra')).rejects.toThrow();

    // Re-sincronizar catálogo nativo preserva o exercício personalizado de A
    await exerciseRepo.syncNativeCatalog(catalogData, '0.10.1');
    const customAfterSync = await exerciseRepo.getExerciseForProfile(customA.id, profA.id);
    expect(customAfterSync).toBeDefined();
    expect(customAfterSync.name).toBe('TEST_Supino Máquina Especial Academia A');
  });

  it('deve classificar alternativas sem promover padrões diferentes a equivalência direta e exibir aviso em contexto de dor', async () => {
    const source = catalogData.find((e) => e.id === 'supino-reto-barra');
    const result = AlternativeExerciseService.getAlternatives(source, catalogData, {
      hasPainContext: true,
      prescribedAlternativeIds: ['supino-maquina']
    });

    expect(result.safetyNotice).toBe(SAFETY_PAIN_NOTICE);
    expect(result.alternatives.length).toBeGreaterThanOrEqual(3);
    // Alternativa prescrita na ficha deve liderar a lista
    expect(result.alternatives[0].exerciseId).toBe('supino-maquina');
    expect(result.alternatives[0].isPrescribed).toBe(true);

    // Crucifixo (aducao-ombros) trabalha peitoral mas tem padrão distinto de empurrar-horizontal -> NUNCA 'direct'
    const flyAlt = result.alternatives.find((a) => a.exerciseId === 'peck-deck' || a.exerciseId === 'crucifixo-polia-crossover');
    if (flyAlt) {
      expect(flyAlt.tier).not.toBe('direct');
      expect(flyAlt.tier).not.toBe('different-equipment');
    }
  });
});
