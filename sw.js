/**
 * Service Worker do Treine-me v0.10.0
 * Garante funcionamento offline 100%, cache versionado e compatibilidade com subdiretórios
 * Atualizações em background sem recarregar nem interromper sessões ativas.
 */

const CACHE_NAME = 'treine-me-v0.10.0';

// Lista de arquivos estáticos indispensáveis ao funcionamento offline
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tokens.css',
  './css/components.css',
  './css/layout.css',
  './css/app.css',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/exercises/placeholder.svg',
  './assets/vendor/chart.umd.js',
  './assets/vendor/xlsx.full.min.js',
  './data/exercises.json',
  './data/generic-plans/full-body-3x.json',
  './data/generic-plans/upper-lower-4x.json',
  './data/generic-plans/template-vazio.json',
  './schemas/workout-plan.schema.json',
  './schemas/weekly-report.schema.json',
  './templates/modelo-treino.csv',
  './templates/modelo-treino.json',
  './templates/modelo-personalizacao.json',
  './js/app.js',
  './js/router.js',
  './js/database/db.js',
  './js/utils/uuid.js',
  './js/security/crypto.js',
  './js/repositories/BaseRepository.js',
  './js/repositories/ProfileRepository.js',
  './js/repositories/SettingsRepository.js',
  './js/repositories/AssessmentRepository.js',
  './js/repositories/StrategyRepository.js',
  './js/repositories/ExerciseRepository.js',
  './js/repositories/ExercisePreferenceRepository.js',
  './js/repositories/PlanRepository.js',
  './js/repositories/WorkoutSessionRepository.js',
  './js/repositories/BodyEvolutionRepository.js',
  './js/repositories/GoalRepository.js',
  './js/repositories/ReportRepository.js',
  './js/services/CatalogService.js',
  './js/services/AlternativeExerciseService.js',
  './js/services/ExerciseHistoryService.js',
  './js/services/PlanAnalyticsService.js',
  './js/services/ProgressionEngine.js',
  './js/services/RestTimer.js',
  './js/services/PromptGenerator.js',
  './js/services/WeeklyReportService.js',
  './js/services/ImportExportService.js',
  './js/services/BackupService.js',
  './js/views/LibraryView.js',
  './js/views/PlanEditorView.js',
  './js/views/SubstitutionModal.js',
  './js/views/SessionAdjustmentModal.js',
  './js/components/icons.js',
  './js/components/MuscleMap.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Faz o cache com tratamento de erro pontual para não travar a instalação
      return Promise.allSettled(
        PRECACHE_ASSETS.map((asset) =>
          cache.add(asset).catch((err) => {
            console.warn(`[SW] Não foi possível cachear asset ${asset}:`, err);
          })
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          // Remove estritamente caches antigos pertencentes ao Treine-me
          if (key.startsWith('treine-me-') && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Ignora chamadas não GET ou esquemas como chrome-extension
  if (event.request.method !== 'GET' || !event.request.url.startsWith('http')) {
    return;
  }

  // Estratégia: Cache First com fallback de rede e atualização em background
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Tenta buscar versão atualizada na rede sem bloquear
        fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse.clone()));
            }
          })
          .catch(() => {});
        return cachedResponse;
      }

      return fetch(event.request).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // Se a rota for navegação e a rede falhar, retorna o index.html do cache
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
