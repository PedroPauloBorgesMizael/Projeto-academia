import { BaseRepository } from './BaseRepository.js';
import { STORES, openDatabase } from '../database/db.js';
import { generateUUID } from '../utils/uuid.js';

export class WorkoutSessionRepository extends BaseRepository {
  constructor() {
    super(STORES.WORKOUT_SESSIONS);
  }

  /**
   * Inicia nova sessão de treino congelando a prescrição vigente do dia da ficha
   * @param {string} profileId
   * @param {object} plan
   * @param {object} day
   * @returns {Promise<object>}
   */
  async startSession(profileId, plan, day) {
    if (!profileId) throw new Error('profileId obrigatório para iniciar sessão.');
    const sessionId = generateUUID();
    const now = new Date().toISOString();

    // Congela a prescrição completa dos exercícios no momento da execução
    const sessionExercises = (day.exercises || []).map((ex, index) => {
      const sessionExerciseId = generateUUID();
      const targetSetsCount = ex.prescription?.sets || 3;

      // Pré-inicializa as séries estruturadas
      const sets = [];
      for (let s = 1; s <= targetSetsCount; s++) {
        sets.push({
          id: generateUUID(),
          sessionExerciseId,
          sessionId,
          profileId,
          exerciseId: ex.exerciseId,
          setNumber: s,
          setType: 'work', // 'warmup' | 'work' | 'drop'
          weight: null,
          reps: null,
          durationSeconds: null,
          rir: null,
          completed: false,
          restSeconds: ex.prescription?.restSeconds || 90,
          completedAt: null,
          painReported: null,
          notes: ''
        });
      }

      return {
        id: sessionExerciseId,
        sessionId,
        profileId,
        exerciseId: ex.exerciseId,
        exerciseName: ex.name,
        loadMode: ex.loadMode || 'per-dumbbell',
        order: index + 1,
        prescription: JSON.parse(JSON.stringify(ex.prescription || {})),
        alternativeExerciseIds: ex.alternativeExerciseIds || [],
        notes: ex.notes || '',
        status: 'pending', // 'pending' | 'in_progress' | 'completed' | 'skipped'
        sets
      };
    });

    const session = {
      id: sessionId,
      profileId,
      planId: plan ? plan.id : null,
      planName: plan ? plan.name : 'Treino Livre',
      planVersion: plan ? plan.version : 1,
      dayId: day.id,
      dayName: day.name,
      date: now.split('T')[0],
      startTime: now,
      endTime: null,
      durationSeconds: 0,
      status: 'in_progress', // 'in_progress' | 'paused' | 'completed' | 'partial' | 'cancelled'
      exercises: sessionExercises,
      postWorkoutEvaluation: null, // { perceivedEffort, energyLevel, qualityRating, painReported, notes }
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
   * Atualiza uma série específica na sessão em andamento
   * @param {string} profileId
   * @param {string} sessionId
   * @param {string} exerciseId
   * @param {string} setId
   * @param {object} patchData
   * @returns {Promise<object>}
   */
  async updateSet(profileId, sessionId, exerciseId, setId, patchData) {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) {
      throw new Error('Sessão não encontrada ou não pertence ao perfil.');
    }

    const ex = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) throw new Error('Exercício não encontrado na sessão.');

    const setItem = ex.sets.find((s) => s.id === setId);
    if (!setItem) throw new Error('Série não encontrada.');

    Object.assign(setItem, patchData);
    if (patchData.completed && !setItem.completedAt) {
      setItem.completedAt = new Date().toISOString();
    } else if (patchData.completed === false) {
      setItem.completedAt = null;
    }

    // Atualiza status do exercício
    const allCompleted = ex.sets.every((s) => s.completed);
    const someCompleted = ex.sets.some((s) => s.completed);
    if (allCompleted) {
      ex.status = 'completed';
    } else if (someCompleted) {
      ex.status = 'in_progress';
    }

    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Adiciona série extra ao exercício na sessão
   * @param {string} profileId
   * @param {string} sessionId
   * @param {string} exerciseId
   * @param {string} setType
   * @returns {Promise<object>}
   */
  async addExtraSet(profileId, sessionId, exerciseId, setType = 'work') {
    const session = await this.getById(sessionId);
    if (!session || session.profileId !== profileId) throw new Error('Sessão inválida.');

    const ex = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) throw new Error('Exercício não encontrado.');

    const newSet = {
      id: generateUUID(),
      sessionExerciseId: ex.id,
      sessionId,
      profileId,
      exerciseId,
      setNumber: ex.sets.length + 1,
      setType,
      weight: ex.sets.length > 0 ? ex.sets[ex.sets.length - 1].weight : null,
      reps: ex.sets.length > 0 ? ex.sets[ex.sets.length - 1].reps : null,
      durationSeconds: null,
      rir: null,
      completed: false,
      restSeconds: ex.prescription?.restSeconds || 90,
      completedAt: null,
      painReported: null,
      notes: ''
    };

    ex.sets.push(newSet);
    session.updatedAt = new Date().toISOString();
    await this.put(session);
    return session;
  }

  /**
   * Finaliza sessão (integral ou parcial) com avaliação pós-treino
   * @param {string} profileId
   * @param {string} sessionId
   * @param {object} evaluation - { perceivedEffort, energyLevel, qualityRating, painReported, notes }
   * @param {boolean} isPartial
   * @returns {Promise<object>}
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

    // Também sincroniza as séries no store individual EXERCISE_SETS para otimização de consultas históricas e de volume
    const db = await openDatabase();
    const transaction = db.transaction([STORES.EXERCISE_SETS], 'readwrite');
    const setStore = transaction.objectStore(STORES.EXERCISE_SETS);

    session.exercises.forEach((ex) => {
      ex.sets.forEach((set) => {
        setStore.put(set);
      });
    });

    await this.put(session);
    return session;
  }

  /**
   * Cancela sessão com confirmação
   * @param {string} profileId
   * @param {string} sessionId
   * @returns {Promise<boolean>}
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
   * @param {string} profileId
   * @returns {Promise<object[]>}
   */
  async getSessionHistory(profileId) {
    const list = await this.getAllByProfile(profileId);
    return list
      .filter((s) => s.status !== 'cancelled')
      .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  }
}
