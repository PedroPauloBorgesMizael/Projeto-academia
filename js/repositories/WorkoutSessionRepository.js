import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';
import { CatalogService } from '../services/CatalogService.js';

export class WorkoutSessionRepository extends BaseRepository {
  constructor() {
    super(STORES.WORKOUT_SESSIONS);
  }

  /**
   * Cria lista de séries iniciais respeitando séries de aquecimento + séries de trabalho
   */
  _buildInitialSets({ sessionExerciseId, sessionId, profileId, exerciseId, prescription }) {
    const warmupCount = Math.max(0, Number(prescription?.warmupSets || 0));
    const workCount = Math.max(1, Number(prescription?.sets || 3));
    const restSeconds = Number(prescription?.restSeconds ?? 90);
    const sets = [];
    let setNumber = 1;

    for (let w = 0; w < warmupCount; w++) {
      sets.push({
        id: generateUUID(),
        sessionExerciseId,
        sessionId,
        profileId,
        exerciseId,
        setNumber: setNumber++,
        setType: 'warmup',
        weight: null,
        reps: null,
        durationSeconds: null,
        rir: null,
        completed: false,
        restSeconds: Math.min(60, restSeconds),
        completedAt: null,
        painReported: null,
        notes: ''
      });
    }

    for (let s = 0; s < workCount; s++) {
      sets.push({
        id: generateUUID(),
        sessionExerciseId,
        sessionId,
        profileId,
        exerciseId,
        setNumber: setNumber++,
        setType: 'work',
        weight: null,
        reps: null,
        durationSeconds: null,
        rir: null,
        completed: false,
        restSeconds,
        completedAt: null,
        painReported: null,
        notes: ''
      });
    }

    return sets;
  }

  /**
   * Encontra um exercício na sessão pelo sessionExerciseId (preferencial) ou exerciseId (retrocompatível)
   */
  _findSessionExercise(session, sessionExerciseIdOrExerciseId) {
    if (!session || !Array.isArray(session.exercises)) return null;
    const byId = session.exercises.find((e) => e.id === sessionExerciseIdOrExerciseId);
    if (byId) return byId;
    // Se houver múltiplos segmentos do mesmo exerciseId, prioriza o ativo/não-substituído
    const activeByExId = session.exercises.find(
      (e) => e.exerciseId === sessionExerciseIdOrExerciseId && e.status !== 'partially_substituted'
    );
    if (activeByExId) return activeByExId;
    return session.exercises.find((e) => e.exerciseId === sessionExerciseIdOrExerciseId) || null;
  }

  /**
   * Inicia nova sessão de treino congelando integralmente a prescrição vigente do dia da ficha
   * @param {string} profileId
   * @param {object} plan
   * @param {object} day
   * @returns {Promise<object>}
   */
  async startSession(profileId, plan, day) {
    if (!profileId) throw new Error('profileId obrigatório para iniciar sessão.');
    const sessionId = generateUUID();
    const now = new Date().toISOString();

    // Congela a prescrição completa dos exercícios no momento da criação da sessão (Seção 10)
    const sessionExercises = (day.exercises || []).map((ex, index) => {
      const sessionExerciseId = generateUUID();
      const slotId = `slot-${index + 1}-${generateUUID().slice(0, 6)}`;
      const frozenPrescription = JSON.parse(JSON.stringify(ex.prescription || { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 }));

      const sets = this._buildInitialSets({
        sessionExerciseId,
        sessionId,
        profileId,
        exerciseId: ex.exerciseId,
        prescription: frozenPrescription
      });

      return {
        id: sessionExerciseId,
        slotId,
        sessionId,
        profileId,
        exerciseId: ex.exerciseId,
        exerciseName: ex.name,
        originalExerciseId: ex.exerciseId,
        originalExerciseName: ex.name,
        loadMode: ex.loadMode || 'per-dumbbell',
        recordType: ex.loadMode === 'duration' ? 'duration' : (ex.recordType || 'reps'),
        order: index + 1,
        prescription: frozenPrescription,
        originalPrescription: JSON.parse(JSON.stringify(frozenPrescription)),
        alternativeExerciseIds: Array.isArray(ex.alternativeExerciseIds) ? [...ex.alternativeExerciseIds] : [],
        notes: ex.notes || '',
        equipmentLabel: ex.equipmentLabel || '',
        substitutionInfo: null,
        isTemporary: false,
        isTemporarilyModified: false,
        status: 'pending', // 'pending' | 'in_progress' | 'completed' | 'skipped' | 'partially_substituted'
        sets
      };
    });

    const session = {
      id: sessionId,
      profileId,
      planId: plan ? plan.id : null,
      planName: plan ? plan.name : 'Treino Livre',
      planVersion: plan ? (plan.version || 1) : 1,
      frozenDaySnapshot: JSON.parse(JSON.stringify(day || {})),
      dayId: day.id,
      dayName: day.name,
      date: now.split('T')[0],
      startTime: now,
      endTime: null,
      durationSeconds: 0,
      status: 'in_progress', // 'in_progress' | 'paused' | 'completed' | 'partial' | 'cancelled'
      exercises: sessionExercises,
      substitutions: [],
      temporaryAdjustments: [],
      postWorkoutEvaluation: null,
      createdAt: now,
      updatedAt: now
    };

    await this.put(session);
    return session;
  }

  /**
   * Obtém a sessão em andamento do perfil para recuperação instantânea
   * @param {string} profileId
   * @returns {Promise<object|null>}
   */
  async getActiveSession(profileId) {
    if (!profileId) return null;
    const list = await this.getAllByProfile(profileId);
    return list.find((s) => s.status === 'in_progress' || s.status === 'paused') || null;
  }

  /**
   * Atualiza uma série específica na sessão em andamento (suporta sessionExerciseId ou exerciseId)
   * @param {string} profileId
   * @param {string} sessionId
   * @param {string} sessionExerciseIdOrExerciseId
   * @param {string} setId
   * @param {object} patchData
   * @returns {Promise<object>}
   */
  async updateSet(profileId, sessionId, sessionExerciseIdOrExerciseId, setId, patchData) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) {
      throw new Error('Sessão não encontrada ou não pertence ao perfil.');
    }

    // Procura o exercício que efetivamente contém o setId (mais seguro em sessões com segmentos)
    let ex = session.exercises.find((e) => (e.sets || []).some((s) => s.id === setId));
    if (!ex) {
      ex = this._findSessionExercise(session, sessionExerciseIdOrExerciseId);
    }
    if (!ex) throw new Error('Exercício não encontrado na sessão.');

    const setItem = ex.sets.find((s) => s.id === setId);
    if (!setItem) throw new Error('Série não encontrada.');

    Object.assign(setItem, patchData);
    // Garante que o exerciseId da série permaneça vinculado ao exercício efetivo do segmento
    setItem.exerciseId = ex.exerciseId;

    if (patchData.completed && !setItem.completedAt) {
      setItem.completedAt = new Date().toISOString();
    } else if (patchData.completed === false) {
      setItem.completedAt = null;
    }

    // Atualiza status do exercício (sem sobrescrever partially_substituted se for um segmento fechado)
    if (ex.status !== 'partially_substituted' && ex.status !== 'skipped') {
      const allCompleted = ex.sets.length > 0 && ex.sets.every((s) => s.completed);
      const someCompleted = ex.sets.some((s) => s.completed);
      if (allCompleted) {
        ex.status = 'completed';
      } else if (someCompleted) {
        ex.status = 'in_progress';
      } else {
        ex.status = 'pending';
      }
    }

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Substitui um exercício durante a sessão ativa (Seção 6)
   * - Antes da 1ª série concluída: substitui no mesmo bloco sem copiar cargas.
   * - Após 1+ séries concluídas: preserva integralmente as séries realizadas no exercício original
   *   e cria um segmento vinculado apenas com as séries restantes para o novo exercício (sem duplicar volume).
   * - Suporta substituições consecutivas e retorno ao exercício original na mesma sessão.
   * - Bloqueia cópia cega quando há mudança de modalidade (reps <-> duration) exigindo prescrição explícita.
   *
   * @param {string} profileId
   * @param {string} sessionId
   * @param {string} targetId - sessionExerciseId ou exerciseId
   * @param {object} newExercise - Objeto do catálogo/customizado
   * @param {object} [options] - { scope, reason, adjustedPrescription, keepOnlyRemainingSets, equipmentLabel }
   * @returns {Promise<{session: object, substitutionEvent: object, newSegment: object}>}
   */
  async substituteExercise(profileId, sessionId, targetId, newExercise, options = {}) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) {
      throw new Error('Sessão não encontrada ou não pertence ao perfil.');
    }
    if (!newExercise || !(newExercise.id || newExercise.exerciseId)) {
      throw new Error('Exercício substituto inválido.');
    }

    const newExerciseId = newExercise.id || newExercise.exerciseId;
    const targetEx = this._findSessionExercise(session, targetId);
    if (!targetEx) {
      throw new Error('Exercício de origem não encontrado na sessão.');
    }
    if (targetEx.exerciseId === newExerciseId) {
      throw new Error('Selecione um exercício diferente do atual.');
    }

    const oldRecordType = targetEx.recordType || (targetEx.loadMode === 'duration' ? 'duration' : 'reps');
    const newRecordType = newExercise.recordType || (newExercise.loadMode === 'duration' ? 'duration' : 'reps');
    const isModalityIncompatible = !CatalogService.areModalitiesCompatible(
      { recordType: oldRecordType, loadMode: targetEx.loadMode },
      { recordType: newRecordType, loadMode: newExercise.loadMode }
    );

    if (isModalityIncompatible && !options.adjustedPrescription) {
      throw new Error(
        'Modalidade incompatível (repetições vs duração). Informe explicitamente a prescrição ajustada antes de confirmar a substituição.'
      );
    }

    const now = new Date().toISOString();
    const scope = options.scope || 'session'; // 'session' | 'permanent' | 'favorite'
    const reason = String(options.reason || '').trim();
    const completedSets = (targetEx.sets || []).filter((s) => s.completed);
    const uncompletedWorkSets = (targetEx.sets || []).filter((s) => !s.completed && (s.setType || 'work') === 'work');
    const totalUncompleted = (targetEx.sets || []).filter((s) => !s.completed).length;

    const basePrescription = options.adjustedPrescription
      ? { ...targetEx.prescription, ...options.adjustedPrescription }
      : JSON.parse(JSON.stringify(targetEx.prescription || {}));

    // Garante limpeza de campos incompatíveis quando muda de reps <-> duration
    if (newRecordType === 'duration') {
      basePrescription.repsMin = null;
      basePrescription.repsMax = null;
      basePrescription.durationSecondsMin = Number(basePrescription.durationSecondsMin || 30);
      basePrescription.durationSecondsMax = Number(basePrescription.durationSecondsMax || 60);
    } else if (isModalityIncompatible) {
      basePrescription.durationSecondsMin = null;
      basePrescription.durationSecondsMax = null;
      basePrescription.repsMin = Number(basePrescription.repsMin || 8);
      basePrescription.repsMax = Number(basePrescription.repsMax || 12);
    }

    const isReturnToOriginal = Boolean(targetEx.originalExerciseId && targetEx.originalExerciseId === newExerciseId);
    const slotId = targetEx.slotId || `slot-${targetEx.id}`;
    const existingSlotSegments = session.exercises.filter((e) => (e.slotId || e.id) === slotId);
    const segmentIndex = existingSlotSegments.length;

    const substitutionInfo = {
      substitutedFromId: targetEx.exerciseId,
      substitutedFromName: targetEx.exerciseName,
      scope,
      reason,
      substitutedAt: now,
      segmentIndex,
      isReturnToOriginal
    };

    let newSegment;
    let remainingSetsAssigned = 0;

    if (completedSets.length === 0) {
      // CASO 1: Nenhuma série concluída ainda -> substitui no próprio card, SEM copiar cargas!
      const setsCount = Math.max(1, Number(options.adjustedPrescription?.sets ?? basePrescription.sets ?? targetEx.sets.length ?? 3));
      basePrescription.sets = setsCount;

      targetEx.slotId = slotId;
      targetEx.originalExerciseId = targetEx.originalExerciseId || targetEx.exerciseId;
      targetEx.originalExerciseName = targetEx.originalExerciseName || targetEx.exerciseName;
      targetEx.exerciseId = newExerciseId;
      targetEx.exerciseName = newExercise.name;
      targetEx.loadMode = newExercise.loadMode || 'per-dumbbell';
      targetEx.recordType = newRecordType;
      targetEx.equipmentLabel = options.equipmentLabel !== undefined ? options.equipmentLabel : '';
      targetEx.prescription = basePrescription;
      targetEx.substitutionInfo = substitutionInfo;
      targetEx.status = 'pending';
      targetEx.sets = this._buildInitialSets({
        sessionExerciseId: targetEx.id,
        sessionId,
        profileId,
        exerciseId: newExerciseId,
        prescription: basePrescription
      });

      remainingSetsAssigned = targetEx.sets.filter((s) => s.setType === 'work').length;
      newSegment = targetEx;
    } else {
      // CASO 2: Já há séries concluídas -> preserva integralmente as séries concluídas no exercício original
      // e cria um novo segmento vinculado apenas com as séries restantes (sem duplicar volume!)
      targetEx.slotId = slotId;
      targetEx.sets = completedSets.map((s, idx) => ({ ...s, setNumber: idx + 1 }));
      targetEx.status = 'partially_substituted';

      const defaultRemaining = Math.max(1, uncompletedWorkSets.length || totalUncompleted || 1);
      const desiredSetsCount = options.keepOnlyRemainingSets === false
        ? Math.max(1, Number(options.adjustedPrescription?.sets ?? basePrescription.sets ?? 3))
        : Math.max(1, Number(options.adjustedPrescription?.sets ?? defaultRemaining));

      const segmentPrescription = {
        ...basePrescription,
        warmupSets: 0,
        sets: desiredSetsCount
      };

      const newSessionExerciseId = generateUUID();
      const newSets = this._buildInitialSets({
        sessionExerciseId: newSessionExerciseId,
        sessionId,
        profileId,
        exerciseId: newExerciseId,
        prescription: segmentPrescription
      });

      newSegment = {
        id: newSessionExerciseId,
        slotId,
        sessionId,
        profileId,
        exerciseId: newExerciseId,
        exerciseName: newExercise.name,
        originalExerciseId: targetEx.originalExerciseId || targetEx.exerciseId,
        originalExerciseName: targetEx.originalExerciseName || targetEx.exerciseName,
        loadMode: newExercise.loadMode || 'per-dumbbell',
        recordType: newRecordType,
        order: targetEx.order,
        prescription: segmentPrescription,
        originalPrescription: targetEx.originalPrescription || JSON.parse(JSON.stringify(targetEx.prescription || {})),
        alternativeExerciseIds: Array.isArray(targetEx.alternativeExerciseIds) ? [...targetEx.alternativeExerciseIds] : [],
        notes: newExercise.notes || '',
        equipmentLabel: options.equipmentLabel !== undefined ? options.equipmentLabel : '',
        substitutionInfo,
        isTemporary: scope !== 'permanent',
        isTemporarilyModified: false,
        status: 'pending',
        sets: newSets
      };

      const targetIndex = session.exercises.findIndex((e) => e.id === targetEx.id);
      session.exercises.splice(targetIndex + 1, 0, newSegment);
      session.exercises.forEach((item, idx) => { item.order = idx + 1; });

      remainingSetsAssigned = desiredSetsCount;
    }

    const substitutionEvent = {
      id: generateUUID(),
      sessionId,
      planId: session.planId,
      planVersion: session.planVersion,
      dayId: session.dayId,
      slotId,
      fromExerciseId: substitutionInfo.substitutedFromId,
      fromExerciseName: substitutionInfo.substitutedFromName,
      toExerciseId: newExerciseId,
      toExerciseName: newExercise.name,
      scope,
      reason,
      setsCompletedBefore: completedSets.length,
      remainingSetsAssigned,
      isReturnToOriginal,
      createdAt: now
    };

    if (!Array.isArray(session.substitutions)) session.substitutions = [];
    session.substitutions.push(substitutionEvent);
    session.updatedAt = now;

    await this.put(session);
    return { session, substitutionEvent, newSegment };
  }

  /**
   * Adiciona série extra ao exercício na sessão (suporta sessionExerciseId ou exerciseId)
   */
  async addExtraSet(profileId, sessionId, targetId, setType = 'work') {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = this._findSessionExercise(session, targetId);
    if (!ex) throw new Error('Exercício não encontrado.');

    const lastSet = ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : null;
    const newSet = {
      id: generateUUID(),
      sessionExerciseId: ex.id,
      sessionId,
      profileId,
      exerciseId: ex.exerciseId,
      setNumber: ex.sets.length + 1,
      setType,
      weight: lastSet ? lastSet.weight : null,
      reps: lastSet ? lastSet.reps : null,
      durationSeconds: lastSet ? lastSet.durationSeconds : null,
      rir: null,
      completed: false,
      restSeconds: ex.prescription?.restSeconds || 90,
      completedAt: null,
      painReported: null,
      notes: ''
    };

    ex.sets.push(newSet);
    ex.isTemporarilyModified = true;
    if (ex.status === 'completed') ex.status = 'in_progress';

    if (!Array.isArray(session.temporaryAdjustments)) session.temporaryAdjustments = [];
    session.temporaryAdjustments.push({
      type: 'add-set',
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      setType,
      at: new Date().toISOString()
    });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Remove uma série da sessão (impede exclusão silenciosa de série concluída salvo confirmação explícita)
   */
  async removeSet(profileId, sessionId, targetId, setId, { allowCompleted = false } = {}) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = session.exercises.find((e) => (e.sets || []).some((s) => s.id === setId))
      || this._findSessionExercise(session, targetId);
    if (!ex) throw new Error('Exercício não encontrado.');

    const targetSet = ex.sets.find((s) => s.id === setId);
    if (!targetSet) throw new Error('Série não encontrada.');

    if (targetSet.completed && !allowCompleted) {
      throw new Error('Confirmação obrigatória para remover uma série já concluída.');
    }

    ex.sets = ex.sets.filter((s) => s.id !== setId).map((s, idx) => ({ ...s, setNumber: idx + 1 }));
    ex.isTemporarilyModified = true;

    if (ex.sets.length > 0 && ex.sets.every((s) => s.completed)) {
      ex.status = 'completed';
    } else if (ex.sets.some((s) => s.completed)) {
      ex.status = 'in_progress';
    } else {
      ex.status = 'pending';
    }

    if (!Array.isArray(session.temporaryAdjustments)) session.temporaryAdjustments = [];
    session.temporaryAdjustments.push({
      type: 'remove-set',
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      wasCompleted: Boolean(targetSet.completed),
      at: new Date().toISOString()
    });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Altera temporariamente parâmetros da prescrição durante a sessão ativa (Seção 9)
   * Nunca exclui séries já realizadas silenciosamente.
   */
  async updateSessionExercisePrescription(profileId, sessionId, targetId, patchPrescription) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = this._findSessionExercise(session, targetId);
    if (!ex) throw new Error('Exercício não encontrado.');

    const completedCount = (ex.sets || []).filter((s) => s.completed).length;
    const requestedSets = patchPrescription.sets !== undefined ? Number(patchPrescription.sets) : ex.sets.length;

    if (requestedSets < completedCount) {
      throw new Error(`Não é possível reduzir para ${requestedSets} séries pois ${completedCount} já foram concluídas.`);
    }

    ex.prescription = {
      ...ex.prescription,
      ...patchPrescription,
      sets: requestedSets
    };

    // Ajusta quantidade de séries pendentes mantendo intactas todas as concluídas
    const currentTotal = ex.sets.length;
    if (requestedSets > currentTotal) {
      const toAdd = requestedSets - currentTotal;
      for (let i = 0; i < toAdd; i++) {
        ex.sets.push({
          id: generateUUID(),
          sessionExerciseId: ex.id,
          sessionId,
          profileId,
          exerciseId: ex.exerciseId,
          setNumber: ex.sets.length + 1,
          setType: 'work',
          weight: null,
          reps: null,
          durationSeconds: null,
          rir: null,
          completed: false,
          restSeconds: Number(ex.prescription.restSeconds ?? 90),
          completedAt: null,
          painReported: null,
          notes: ''
        });
      }
    } else if (requestedSets < currentTotal) {
      let toRemove = currentTotal - requestedSets;
      for (let i = ex.sets.length - 1; i >= 0 && toRemove > 0; i--) {
        if (!ex.sets[i].completed) {
          ex.sets.splice(i, 1);
          toRemove--;
        }
      }
      ex.sets.forEach((s, idx) => { s.setNumber = idx + 1; });
    }

    // Atualiza restSeconds nas séries não concluídas
    if (patchPrescription.restSeconds !== undefined) {
      ex.sets.forEach((s) => {
        if (!s.completed) s.restSeconds = Number(patchPrescription.restSeconds);
      });
    }

    ex.isTemporarilyModified = true;
    if (!Array.isArray(session.temporaryAdjustments)) session.temporaryAdjustments = [];
    session.temporaryAdjustments.push({
      type: 'adjust-prescription',
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      patch: patchPrescription,
      at: new Date().toISOString()
    });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Adiciona exercício temporário durante a sessão ativa (não altera a ficha permanente)
   */
  async addTemporaryExercise(profileId, sessionId, exerciseMeta, customPrescription = null) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const exerciseId = exerciseMeta.id || exerciseMeta.exerciseId;
    const isDuration = exerciseMeta.recordType === 'duration' || exerciseMeta.loadMode === 'duration';
    const prescription = customPrescription || (isDuration
      ? { sets: 3, durationSecondsMin: 30, durationSecondsMax: 60, targetRirMin: 2, targetRirMax: 3, restSeconds: 60 }
      : { sets: 3, repsMin: 8, repsMax: 12, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 });

    const sessionExerciseId = generateUUID();
    const sets = this._buildInitialSets({
      sessionExerciseId,
      sessionId,
      profileId,
      exerciseId,
      prescription
    });

    const newItem = {
      id: sessionExerciseId,
      slotId: `temp-${generateUUID().slice(0, 6)}`,
      sessionId,
      profileId,
      exerciseId,
      exerciseName: exerciseMeta.name,
      originalExerciseId: null,
      originalExerciseName: null,
      loadMode: exerciseMeta.loadMode || 'per-dumbbell',
      recordType: isDuration ? 'duration' : 'reps',
      order: session.exercises.length + 1,
      prescription,
      originalPrescription: null,
      alternativeExerciseIds: Array.isArray(exerciseMeta.alternatives) ? [...exerciseMeta.alternatives] : [],
      notes: '',
      equipmentLabel: '',
      substitutionInfo: null,
      isTemporary: true,
      isTemporarilyModified: true,
      status: 'pending',
      sets
    };

    session.exercises.push(newItem);
    if (!Array.isArray(session.temporaryAdjustments)) session.temporaryAdjustments = [];
    session.temporaryAdjustments.push({
      type: 'add-exercise',
      exerciseId,
      exerciseName: exerciseMeta.name,
      at: new Date().toISOString()
    });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Pula um exercício da sessão (exige confirmação caso haja séries concluídas)
   */
  async skipExercise(profileId, sessionId, targetId, { allowWithCompleted = false } = {}) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = this._findSessionExercise(session, targetId);
    if (!ex) throw new Error('Exercício não encontrado.');

    const hasCompleted = (ex.sets || []).some((s) => s.completed);
    if (hasCompleted && !allowWithCompleted) {
      throw new Error('Este exercício já possui séries concluídas. Confirme antes de pular o restante.');
    }

    ex.status = ex.status === 'skipped' ? (hasCompleted ? 'in_progress' : 'pending') : 'skipped';
    ex.isTemporarilyModified = true;

    if (!Array.isArray(session.temporaryAdjustments)) session.temporaryAdjustments = [];
    session.temporaryAdjustments.push({
      type: ex.status === 'skipped' ? 'skip-exercise' : 'unskip-exercise',
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      at: new Date().toISOString()
    });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Reordena exercícios pendentes na sessão ativa
   */
  async reorderExercisesInSession(profileId, sessionId, sessionExerciseId, direction) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const idx = session.exercises.findIndex((e) => e.id === sessionExerciseId);
    if (idx === -1) throw new Error('Exercício não encontrado.');

    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= session.exercises.length) {
      return session;
    }

    const [moved] = session.exercises.splice(idx, 1);
    session.exercises.splice(targetIdx, 0, moved);
    session.exercises.forEach((e, i) => { e.order = i + 1; });

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Define rótulo opcional do aparelho/máquina utilizado naquele exercício da sessão (Seção 7)
   */
  async setExerciseEquipmentLabel(profileId, sessionId, sessionExerciseId, equipmentLabel) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = this._findSessionExercise(session, sessionExerciseId);
    if (!ex) throw new Error('Exercício não encontrado.');

    ex.equipmentLabel = String(equipmentLabel || '').trim();
    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Finaliza sessão (integral ou parcial) com avaliação pós-treino
   * Sincroniza séries no store EXERCISE_SETS utilizando o exerciseId efetivo de cada segmento
   */
  async finishSession(profileId, sessionId, evaluation = {}, isPartial = false) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const now = new Date().toISOString();
    const startMs = new Date(session.startTime).getTime();
    const endMs = new Date(now).getTime();
    const durationSeconds = Math.max(0, Math.round((endMs - startMs) / 1000));

    session.endTime = now;
    session.durationSeconds = durationSeconds;
    session.status = isPartial ? 'partial' : 'completed';
    session.postWorkoutEvaluation = evaluation;
    session.updatedAt = now;

    // Sincroniza todas as séries no store EXERCISE_SETS garantindo exerciseId efetivo e equipamento
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORES.EXERCISE_SETS], 'readwrite');
      const setStore = transaction.objectStore(STORES.EXERCISE_SETS);
      transaction.onerror = (e) => reject(e.target.error);
      transaction.oncomplete = () => resolve();

      session.exercises.forEach((ex) => {
        (ex.sets || []).forEach((set) => {
          setStore.put({
            ...set,
            exerciseId: ex.exerciseId,
            equipmentLabel: ex.equipmentLabel || ''
          });
        });
      });
    });

    await this.put(session);
    return session;
  }

  /**
   * Cancela sessão com confirmação
   */
  async cancelSession(profileId, sessionId) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    session.status = 'cancelled';
    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return true;
  }

  /**
   * Obtém histórico de treinos do perfil ordenado por data decrescente
   */
  async getSessionHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list
      .filter((s) => s.status !== 'cancelled')
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  }
}
