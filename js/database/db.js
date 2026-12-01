/**
 * Módulo de Banco de Dados Local-First com IndexedDB
 * Gerencia conexão, versionamento, índices e transações atômicas.
 */

export const DB_NAME = 'TreineMeDB';
export const DB_VERSION = 2;

export const STORES = {
  PROFILES: 'profiles',
  SETTINGS: 'settings',
  OBJECTIVES: 'objectives',
  PHYSICAL_ASSESSMENTS: 'physicalAssessments',
  MUSCLE_PRIORITIES: 'musclePriorities',
  TRAINING_STRATEGIES: 'trainingStrategies',
  EXERCISES: 'exercises',
  EXERCISE_PREFERENCES: 'exercisePreferences',
  SUBSTITUTION_HISTORY: 'substitutionHistory',
  PLANS: 'plans',
  PLAN_VERSIONS: 'planVersions',
  SCHEDULED_WORKOUTS: 'scheduledWorkouts',
  WORKOUT_SESSIONS: 'workoutSessions',
  SESSION_EXERCISES: 'sessionExercises',
  EXERCISE_SETS: 'exerciseSets',
  BODY_MEASUREMENTS: 'bodyMeasurements',
  PROGRESS_PHOTOS: 'progressPhotos',
  DAILY_LOGS: 'dailyLogs',
  PERSONAL_RECORDS: 'personalRecords',
  GOALS: 'goals',
  WEEKLY_REPORTS: 'weeklyReports',
  TRAINING_UPDATES: 'trainingUpdates',
  BACKUP_HISTORY: 'backupHistory',
  IMPORT_HISTORY: 'importHistory',
  MIGRATIONS: 'migrations'
};

let dbInstance = null;

/**
 * Abre e inicializa a conexão com o IndexedDB do Treine-me
 * @returns {Promise<IDBDatabase>}
 */
export function openDatabase() {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error('Falha ao abrir IndexedDB:', event.target.error);
      reject(event.target.error);
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;

      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
        console.warn('Banco de dados fechado por mudança de versão.');
      };

      resolve(dbInstance);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const transaction = event.target.transaction;
      const oldVersion = event.oldVersion || 0;
      createSchema(db, transaction, oldVersion);
    };
  });
}

/**
 * Fecha a conexão com o banco (útil em testes ou trocas)
 */
export function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

/**
 * Criação formal de todas as tabelas, índices e migrações incrementais sem perda de dados
 * @param {IDBDatabase} db
 * @param {IDBTransaction} transaction
 * @param {number} oldVersion
 */
function createSchema(db, transaction, oldVersion = 0) {
  // 1. Profiles
  if (!db.objectStoreNames.contains(STORES.PROFILES)) {
    const store = db.createObjectStore(STORES.PROFILES, { keyPath: 'id' });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 2. Settings (por profileId ou chave global)
  if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
    const store = db.createObjectStore(STORES.SETTINGS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
  }

  // 3. Objectives
  if (!db.objectStoreNames.contains(STORES.OBJECTIVES)) {
    const store = db.createObjectStore(STORES.OBJECTIVES, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 4. Physical Assessments
  if (!db.objectStoreNames.contains(STORES.PHYSICAL_ASSESSMENTS)) {
    const store = db.createObjectStore(STORES.PHYSICAL_ASSESSMENTS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('assessmentDate', 'assessmentDate', { unique: false });
    store.createIndex('isCurrent', 'isCurrent', { unique: false });
  }

  // 5. Muscle Priorities
  if (!db.objectStoreNames.contains(STORES.MUSCLE_PRIORITIES)) {
    const store = db.createObjectStore(STORES.MUSCLE_PRIORITIES, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('assessmentId', 'assessmentId', { unique: false });
    store.createIndex('muscleId', 'muscleId', { unique: false });
  }

  // 6. Training Strategies
  if (!db.objectStoreNames.contains(STORES.TRAINING_STRATEGIES)) {
    const store = db.createObjectStore(STORES.TRAINING_STRATEGIES, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('isActive', 'isActive', { unique: false });
  }

  // 7. Exercises (catálogo geral e exercícios customizados por profileId)
  let exercisesStore;
  if (!db.objectStoreNames.contains(STORES.EXERCISES)) {
    exercisesStore = db.createObjectStore(STORES.EXERCISES, { keyPath: 'id' });
    exercisesStore.createIndex('primaryMuscle', 'primaryMuscle', { unique: false });
    exercisesStore.createIndex('profileId', 'profileId', { unique: false });
  } else if (transaction) {
    exercisesStore = transaction.objectStore(STORES.EXERCISES);
  }
  if (exercisesStore) {
    if (!exercisesStore.indexNames.contains('equipment')) {
      exercisesStore.createIndex('equipment', 'equipment', { unique: false });
    }
    if (!exercisesStore.indexNames.contains('movementPattern')) {
      exercisesStore.createIndex('movementPattern', 'movementPattern', { unique: false });
    }
  }

  // 7b. Exercise Preferences (favoritos, alternativas preferidas, evitados, rótulo de máquina por perfil) — Migração v2
  if (!db.objectStoreNames.contains(STORES.EXERCISE_PREFERENCES)) {
    const store = db.createObjectStore(STORES.EXERCISE_PREFERENCES, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('exerciseId', 'exerciseId', { unique: false });
  }

  // 7c. Substitution History (rastreabilidade de substituições por perfil) — Migração v2
  if (!db.objectStoreNames.contains(STORES.SUBSTITUTION_HISTORY)) {
    const store = db.createObjectStore(STORES.SUBSTITUTION_HISTORY, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('sessionId', 'sessionId', { unique: false });
    store.createIndex('fromExerciseId', 'fromExerciseId', { unique: false });
    store.createIndex('toExerciseId', 'toExerciseId', { unique: false });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 8. Plans
  if (!db.objectStoreNames.contains(STORES.PLANS)) {
    const store = db.createObjectStore(STORES.PLANS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('isActive', 'isActive', { unique: false });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 9. Plan Versions
  if (!db.objectStoreNames.contains(STORES.PLAN_VERSIONS)) {
    const store = db.createObjectStore(STORES.PLAN_VERSIONS, { keyPath: 'id' });
    store.createIndex('planId', 'planId', { unique: false });
    store.createIndex('profileId', 'profileId', { unique: false });
  }

  // 10. Scheduled Workouts
  if (!db.objectStoreNames.contains(STORES.SCHEDULED_WORKOUTS)) {
    const store = db.createObjectStore(STORES.SCHEDULED_WORKOUTS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('date', 'date', { unique: false });
    store.createIndex('status', 'status', { unique: false });
  }

  // 11. Workout Sessions
  if (!db.objectStoreNames.contains(STORES.WORKOUT_SESSIONS)) {
    const store = db.createObjectStore(STORES.WORKOUT_SESSIONS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('planId', 'planId', { unique: false });
    store.createIndex('date', 'date', { unique: false });
    store.createIndex('status', 'status', { unique: false });
  }

  // 12. Session Exercises
  if (!db.objectStoreNames.contains(STORES.SESSION_EXERCISES)) {
    const store = db.createObjectStore(STORES.SESSION_EXERCISES, { keyPath: 'id' });
    store.createIndex('sessionId', 'sessionId', { unique: false });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('exerciseId', 'exerciseId', { unique: false });
  }

  // 13. Exercise Sets
  if (!db.objectStoreNames.contains(STORES.EXERCISE_SETS)) {
    const store = db.createObjectStore(STORES.EXERCISE_SETS, { keyPath: 'id' });
    store.createIndex('sessionExerciseId', 'sessionExerciseId', { unique: false });
    store.createIndex('sessionId', 'sessionId', { unique: false });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('exerciseId', 'exerciseId', { unique: false });
  }

  // 14. Body Measurements
  if (!db.objectStoreNames.contains(STORES.BODY_MEASUREMENTS)) {
    const store = db.createObjectStore(STORES.BODY_MEASUREMENTS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('date', 'date', { unique: false });
  }

  // 15. Progress Photos
  if (!db.objectStoreNames.contains(STORES.PROGRESS_PHOTOS)) {
    const store = db.createObjectStore(STORES.PROGRESS_PHOTOS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('date', 'date', { unique: false });
    store.createIndex('pose', 'pose', { unique: false });
  }

  // 16. Daily Logs (recuperação, sono, água)
  if (!db.objectStoreNames.contains(STORES.DAILY_LOGS)) {
    const store = db.createObjectStore(STORES.DAILY_LOGS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('date', 'date', { unique: false });
  }

  // 17. Personal Records
  if (!db.objectStoreNames.contains(STORES.PERSONAL_RECORDS)) {
    const store = db.createObjectStore(STORES.PERSONAL_RECORDS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('exerciseId', 'exerciseId', { unique: false });
  }

  // 18. Goals
  if (!db.objectStoreNames.contains(STORES.GOALS)) {
    const store = db.createObjectStore(STORES.GOALS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('status', 'status', { unique: false });
  }

  // 19. Weekly Reports
  if (!db.objectStoreNames.contains(STORES.WEEKLY_REPORTS)) {
    const store = db.createObjectStore(STORES.WEEKLY_REPORTS, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('periodEnd', 'periodEnd', { unique: false });
  }

  // 20. Training Updates
  if (!db.objectStoreNames.contains(STORES.TRAINING_UPDATES)) {
    const store = db.createObjectStore(STORES.TRAINING_UPDATES, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('status', 'status', { unique: false });
  }

  // 21. Backup History
  if (!db.objectStoreNames.contains(STORES.BACKUP_HISTORY)) {
    const store = db.createObjectStore(STORES.BACKUP_HISTORY, { keyPath: 'id' });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 22. Import History
  if (!db.objectStoreNames.contains(STORES.IMPORT_HISTORY)) {
    const store = db.createObjectStore(STORES.IMPORT_HISTORY, { keyPath: 'id' });
    store.createIndex('profileId', 'profileId', { unique: false });
    store.createIndex('createdAt', 'createdAt', { unique: false });
  }

  // 23. Migrations
  let migrationsStore;
  if (!db.objectStoreNames.contains(STORES.MIGRATIONS)) {
    migrationsStore = db.createObjectStore(STORES.MIGRATIONS, { keyPath: 'version' });
  } else if (transaction) {
    migrationsStore = transaction.objectStore(STORES.MIGRATIONS);
  }

  if (migrationsStore) {
    const now = new Date().toISOString();
    if (oldVersion < 1) {
      migrationsStore.put({
        version: 1,
        appliedAt: now,
        description: 'Schema inicial Treine-me (23 object stores)'
      });
    }
    if (oldVersion < 2) {
      migrationsStore.put({
        version: 2,
        appliedAt: now,
        description: 'Treine-me v0.10.0: índices equipment/movementPattern em exercises, stores exercisePreferences e substitutionHistory'
      });
    }
  }
}
