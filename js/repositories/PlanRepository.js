import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';
import { PlanAnalyticsService } from '../services/PlanAnalyticsService.js';

export const PLAN_CHANGE_ORIGINS = {
  AI_IMPORT: 'ai-import',
  MANUAL_CREATION: 'manual-creation',
  MANUAL_EDIT: 'manual-edit',
  PERMANENT_SUBSTITUTION: 'permanent-substitution',
  PERSONAL_TRAINER: 'personal-trainer',
  VERSION_RESTORE: 'version-restore',
  IMPORTED_UPDATE: 'imported-update'
};

export const PLAN_ORIGIN_LABELS = {
  'ai-import': 'Importação de IA',
  'manual-creation': 'Criação manual',
  'manual-edit': 'Edição manual',
  'permanent-substitution': 'Substituição permanente',
  'personal-trainer': 'Orientação de personal presencial',
  'version-restore': 'Restauração de versão',
  'imported-update': 'Atualização importada'
};

export class PlanRepository extends BaseRepository {
  constructor() {
    super(STORES.PLANS);
  }

  /**
   * Valida estrutura e valores numéricos de uma ficha antes de salvar
   * @param {object} planData
   * @returns {{valid: boolean, errors: string[]}}
   */
  static validatePlanData(planData) {
    const errors = [];
    if (!planData || typeof planData !== 'object') {
      return { valid: false, errors: ['Dados da ficha inválidos.'] };
    }
    if (!planData.name || !String(planData.name).trim()) {
      errors.push('O nome da ficha é obrigatório.');
    }
    if (planData.durationWeeks !== undefined && (isNaN(planData.durationWeeks) || Number(planData.durationWeeks) < 1)) {
      errors.push('A duração da ficha deve ser de pelo menos 1 semana.');
    }
    if (planData.days && !Array.isArray(planData.days)) {
      errors.push('A lista de dias deve ser um array.');
    }

    (planData.days || []).forEach((day, dIdx) => {
      if (!day.name || !String(day.name).trim()) {
        errors.push(`O dia #${dIdx + 1} precisa de um nome.`);
      }
      (day.exercises || []).forEach((ex, eIdx) => {
        if (!ex.exerciseId) {
          errors.push(`Exercício #${eIdx + 1} do dia "${day.name || dIdx + 1}" está sem identificador.`);
        }
        const p = ex.prescription || {};
        if (p.sets !== undefined && (isNaN(p.sets) || Number(p.sets) < 1 || Number(p.sets) > 20)) {
          errors.push(`Séries inválidas em "${ex.name || ex.exerciseId}" (deve estar entre 1 e 20).`);
        }
        if (p.warmupSets !== undefined && p.warmupSets !== null && (isNaN(p.warmupSets) || Number(p.warmupSets) < 0 || Number(p.warmupSets) > 10)) {
          errors.push(`Séries de aquecimento inválidas em "${ex.name || ex.exerciseId}".`);
        }
        if (p.repsMin !== undefined && p.repsMin !== null && p.repsMax !== undefined && p.repsMax !== null) {
          if (Number(p.repsMin) < 1 || Number(p.repsMax) < Number(p.repsMin)) {
            errors.push(`Faixa de repetições inválida em "${ex.name || ex.exerciseId}" (mín deve ser <= máx).`);
          }
        }
        if (p.durationSecondsMin !== undefined && p.durationSecondsMin !== null && p.durationSecondsMax !== undefined && p.durationSecondsMax !== null) {
          if (Number(p.durationSecondsMin) < 1 || Number(p.durationSecondsMax) < Number(p.durationSecondsMin)) {
            errors.push(`Faixa de duração inválida em "${ex.name || ex.exerciseId}".`);
          }
        }
        if (p.targetRirMin !== undefined && p.targetRirMin !== null && p.targetRirMax !== undefined && p.targetRirMax !== null) {
          if (Number(p.targetRirMin) < 0 || Number(p.targetRirMax) < Number(p.targetRirMin)) {
            errors.push(`Faixa de RIR inválida em "${ex.name || ex.exerciseId}".`);
          }
        }
        if (p.restSeconds !== undefined && p.restSeconds !== null && Number(p.restSeconds) < 0) {
          errors.push(`Tempo de descanso inválido em "${ex.name || ex.exerciseId}".`);
        }
      });
    });

    return { valid: errors.length === 0, errors };
  }

  /**
   * Salva ficha de treino (criação inicial ou nova versão preservando histórico em PLAN_VERSIONS)
   * @param {string} profileId
   * @param {object} planData
   * @param {object} [options] - { origin, reason, createVersion = true }
   * @returns {Promise<object>}
   */
  async savePlan(profileId, planData, options = {}) {
    if (!profileId) throw new Error('profileId obrigatório para salvar ficha.');

    const validation = PlanRepository.validatePlanData({
      ...planData,
      name: planData.name || 'Ficha de Treino'
    });
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }

    const planId = planData.id || planData.planId || generateUUID();
    const existingPlan = await this.getById(planId);
    const isUpdate = Boolean(existingPlan && existingPlan.profileId === profileId);
    const now = new Date().toISOString();

    // Se estiver ativando, desativa os outros planos ativos do perfil
    if (planData.isActive !== false && !planData.isArchived) {
      const existingList = await this.getAllByProfile(profileId);
      for (const item of existingList) {
        if (item.isActive && item.id !== planId) {
          item.isActive = false;
          await this.put(item);
        }
      }
    }

    const previousVersion = isUpdate ? (existingPlan.version || 1) : null;
    const nextVersion = isUpdate
      ? (options.createVersion !== false ? previousVersion + 1 : previousVersion)
      : (planData.version || 1);

    const origin = options.origin || (isUpdate ? PLAN_CHANGE_ORIGINS.MANUAL_EDIT : PLAN_CHANGE_ORIGINS.MANUAL_CREATION);
    const reason = options.reason || '';

    // Normaliza sequências de dias e ordens de exercícios
    const normalizedDays = (planData.days || []).map((day, dIdx) => ({
      id: day.id || `dia-${generateUUID().slice(0, 8)}`,
      name: String(day.name || `Treino ${dIdx + 1}`).trim(),
      sequence: dIdx + 1,
      suggestedWeekday: day.suggestedWeekday !== undefined ? day.suggestedWeekday : null,
      muscleFocus: day.muscleFocus || '',
      exercises: (day.exercises || []).map((ex, eIdx) => ({
        ...ex,
        exerciseId: ex.exerciseId,
        name: ex.name,
        loadMode: ex.loadMode || 'per-dumbbell',
        order: eIdx + 1,
        prescription: {
          warmupSets: ex.prescription?.warmupSets ?? 0,
          sets: Number(ex.prescription?.sets ?? 3),
          repsMin: ex.prescription?.repsMin ?? null,
          repsMax: ex.prescription?.repsMax ?? null,
          durationSecondsMin: ex.prescription?.durationSecondsMin ?? null,
          durationSecondsMax: ex.prescription?.durationSecondsMax ?? null,
          targetRirMin: ex.prescription?.targetRirMin ?? null,
          targetRirMax: ex.prescription?.targetRirMax ?? null,
          restSeconds: Number(ex.prescription?.restSeconds ?? 90)
        },
        alternativeExerciseIds: Array.isArray(ex.alternativeExerciseIds) ? [...ex.alternativeExerciseIds] : [],
        notes: ex.notes || '',
        personalNotes: ex.personalNotes || ''
      }))
    }));

    const plan = {
      schemaVersion: 1,
      type: 'workout-plan',
      id: planId,
      planId,
      profileId,
      version: nextVersion,
      name: String(planData.name || 'Ficha de Treino').trim(),
      description: planData.description || '',
      durationWeeks: Number(planData.durationWeeks || 8),
      weeklyFrequency: Number(planData.weeklyFrequency || normalizedDays.length || 3),
      startDate: planData.startDate || (existingPlan?.startDate) || now.split('T')[0],
      endDate: planData.endDate || null,
      isActive: planData.isArchived ? false : (planData.isActive !== false),
      isArchived: Boolean(planData.isArchived),
      lastChangeOrigin: origin,
      lastChangeReason: reason,
      phases: planData.phases || [],
      days: normalizedDays,
      createdAt: existingPlan?.createdAt || planData.createdAt || now,
      updatedAt: now
    };

    await this.put(plan);

    // Registra snapshot versionado em PLAN_VERSIONS
    if (options.createVersion !== false) {
      await this._recordPlanVersion({
        profileId,
        planId,
        version: nextVersion,
        previousVersion,
        origin,
        reason,
        previousSnapshot: isUpdate ? JSON.parse(JSON.stringify(existingPlan)) : null,
        newSnapshot: JSON.parse(JSON.stringify(plan)),
        changedAt: now
      });
    }

    return plan;
  }

  /**
   * Grava registro imutável de versão no store PLAN_VERSIONS
   */
  async _recordPlanVersion({
    profileId,
    planId,
    version,
    previousVersion,
    origin,
    reason,
    previousSnapshot,
    newSnapshot,
    changedAt
  }) {
    const db = await openDatabase();
    const diffSummary = PlanAnalyticsService.computePlanDiff(previousSnapshot, newSnapshot);
    const versionRecord = {
      id: `${planId}:v${version}:${generateUUID().slice(0, 6)}`,
      planId,
      profileId,
      version,
      previousVersion,
      changedAt: changedAt || new Date().toISOString(),
      origin: origin || PLAN_CHANGE_ORIGINS.MANUAL_EDIT,
      reason: reason || '',
      diffSummary,
      previousSnapshot,
      newSnapshot
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.PLAN_VERSIONS], 'readwrite');
      const store = tx.objectStore(STORES.PLAN_VERSIONS);
      const req = store.put(versionRecord);
      req.onsuccess = () => resolve(versionRecord);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Consulta histórico completo de versões de uma ficha (mais recente primeiro)
   * @param {string} profileId
   * @param {string} planId
   * @returns {Promise<object[]>}
   */
  async getVersionHistory(profileId, planId) {
    if (!profileId || !planId) {
      throw new Error('profileId e planId são obrigatórios para consultar versões.');
    }
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.PLAN_VERSIONS], 'readonly');
      const store = tx.objectStore(STORES.PLAN_VERSIONS);
      const index = store.index('planId');
      const req = index.getAll(IDBKeyRange.only(planId));
      req.onsuccess = (e) => {
        const list = (e.target.result || [])
          .filter((v) => v.profileId === profileId)
          .sort((a, b) => b.version - a.version || new Date(b.changedAt) - new Date(a.changedAt));
        resolve(list);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Consulta todas as versões de fichas de um perfil (útil para relatórios semanais)
   */
  async getAllVersionsByProfile(profileId) {
    if (!profileId) throw new Error('profileId obrigatório.');
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORES.PLAN_VERSIONS], 'readonly');
      const store = tx.objectStore(STORES.PLAN_VERSIONS);
      const index = store.index('profileId');
      const req = index.getAll(IDBKeyRange.only(profileId));
      req.onsuccess = (e) => {
        const list = (e.target.result || []).sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt));
        resolve(list);
      };
      req.onerror = (e) => reject(e.target.error);
    });
  }

  /**
   * Restaura uma versão anterior criando SEMPRE uma nova versão (nunca sobrescrevendo o passado)
   * @param {string} profileId
   * @param {string} planId
   * @param {string} versionId
   * @param {string} reason
   * @returns {Promise<object>}
   */
  async restoreVersion(profileId, planId, versionId, reason = '') {
    const versions = await this.getVersionHistory(profileId, planId);
    const targetVersion = versions.find((v) => v.id === versionId);
    if (!targetVersion || !targetVersion.newSnapshot) {
      throw new Error('Versão solicitada não encontrada.');
    }

    const currentPlan = await this.getById(planId);
    if (!currentPlan || currentPlan.profileId !== profileId) {
      throw new Error('Ficha não encontrada ou pertence a outro perfil.');
    }

    const restoredData = JSON.parse(JSON.stringify(targetVersion.newSnapshot));
    restoredData.id = planId;
    restoredData.planId = planId;
    restoredData.isActive = currentPlan.isActive;
    restoredData.isArchived = false;

    return this.savePlan(profileId, restoredData, {
      origin: PLAN_CHANGE_ORIGINS.VERSION_RESTORE,
      reason: reason || `Restauração da versão v${targetVersion.version}`
    });
  }

  /**
   * Aplica substituição permanente de um exercício em um dia específico da ficha,
   * criando nova versão com origem 'permanent-substitution' e preservando a versão anterior.
   */
  async applyPermanentSubstitution(profileId, planId, dayId, oldExerciseId, newExercise, adjustedPrescription = null, reason = '') {
    const plan = await this.getById(planId);
    if (!plan || plan.profileId !== profileId) {
      throw new Error('Ficha não encontrada para substituição permanente.');
    }

    const cloned = JSON.parse(JSON.stringify(plan));
    const day = (cloned.days || []).find((d) => d.id === dayId);
    if (!day) {
      throw new Error('Dia de treino não encontrado na ficha.');
    }

    const exIdx = (day.exercises || []).findIndex((e) => e.exerciseId === oldExerciseId);
    if (exIdx === -1) {
      throw new Error('Exercício original não encontrado neste dia da ficha.');
    }

    const prevEx = day.exercises[exIdx];
    const altSet = new Set(prevEx.alternativeExerciseIds || []);
    altSet.add(oldExerciseId);
    altSet.delete(newExercise.id || newExercise.exerciseId);

    day.exercises[exIdx] = {
      ...prevEx,
      exerciseId: newExercise.id || newExercise.exerciseId,
      name: newExercise.name,
      loadMode: newExercise.loadMode || prevEx.loadMode,
      prescription: adjustedPrescription ? { ...prevEx.prescription, ...adjustedPrescription } : prevEx.prescription,
      alternativeExerciseIds: Array.from(altSet)
    };

    return this.savePlan(profileId, cloned, {
      origin: PLAN_CHANGE_ORIGINS.PERMANENT_SUBSTITUTION,
      reason: reason || `Substituição permanente: ${prevEx.name} → ${newExercise.name}`
    });
  }

  /**
   * Obtém a ficha ativa (não arquivada) do perfil
   * @param {string} profileId
   * @returns {Promise<object|null>}
   */
  async getActivePlan(profileId) {
    const list = (await this.getAllByProfile(profileId)).filter((p) => !p.isArchived);
    const active = list.find((p) => p.isActive);
    if (active) return active;
    if (list.length > 0) {
      return list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0];
    }
    return null;
  }

  /**
   * Ativa uma ficha específica e desativa as demais do perfil
   */
  async activatePlan(profileId, planId) {
    const list = await this.getAllByProfile(profileId);
    const target = list.find((p) => p.id === planId);
    if (!target) throw new Error('Ficha não encontrada.');

    for (const item of list) {
      const shouldBeActive = item.id === planId;
      if (item.isActive !== shouldBeActive || (shouldBeActive && item.isArchived)) {
        item.isActive = shouldBeActive;
        if (shouldBeActive) item.isArchived = false;
        await this.put(item);
      }
    }
    return this.getById(planId);
  }

  /**
   * Arquiva ou desarquiva uma ficha sem excluir histórico
   */
  async setArchiveStatus(profileId, planId, archived = true) {
    const plan = await this.getById(planId);
    if (!plan || plan.profileId !== profileId) {
      throw new Error('Ficha não encontrada.');
    }
    plan.isArchived = Boolean(archived);
    if (plan.isArchived) {
      plan.isActive = false;
    }
    await this.put(plan);
    return plan;
  }

  /**
   * Renomeia uma ficha criando nova versão rastreável
   */
  async renamePlan(profileId, planId, newName) {
    const plan = await this.getById(planId);
    if (!plan || plan.profileId !== profileId) {
      throw new Error('Ficha não encontrada.');
    }
    return this.savePlan(profileId, { ...plan, name: newName }, {
      origin: PLAN_CHANGE_ORIGINS.MANUAL_EDIT,
      reason: `Renomeada de "${plan.name}" para "${newName}"`
    });
  }

  /**
   * Duplica ficha para novos ciclos
   * @param {string} profileId
   * @param {string} planId
   * @param {string} newName
   * @returns {Promise<object>}
   */
  async duplicatePlan(profileId, planId, newName) {
    const original = await this.getById(planId);
    if (!original || original.profileId !== profileId) {
      throw new Error('Ficha original não encontrada ou pertence a outro perfil.');
    }

    const cloned = JSON.parse(JSON.stringify(original));
    const newId = generateUUID();
    cloned.id = newId;
    cloned.planId = newId;
    cloned.name = newName || `${original.name} (Cópia)`;
    cloned.version = 1;
    cloned.isActive = false;
    cloned.isArchived = false;

    return this.savePlan(profileId, cloned, {
      origin: PLAN_CHANGE_ORIGINS.MANUAL_CREATION,
      reason: `Duplicada a partir de "${original.name}" (v${original.version || 1})`
    });
  }
}
