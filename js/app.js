import { openDatabase } from './database/db.js';
import { ProfileRepository } from './repositories/ProfileRepository.js';
import { SettingsRepository } from './repositories/SettingsRepository.js';
import { AssessmentRepository } from './repositories/AssessmentRepository.js';
import { StrategyRepository } from './repositories/StrategyRepository.js';
import { ExerciseRepository, NATIVE_CATALOG_VERSION } from './repositories/ExerciseRepository.js';
import { ExercisePreferenceRepository } from './repositories/ExercisePreferenceRepository.js';
import { PlanRepository } from './repositories/PlanRepository.js';
import { WorkoutSessionRepository } from './repositories/WorkoutSessionRepository.js';
import { BodyEvolutionRepository } from './repositories/BodyEvolutionRepository.js';
import { GoalRepository } from './repositories/GoalRepository.js';
import { ReportRepository } from './repositories/ReportRepository.js';
import { RestTimer } from './services/RestTimer.js';
import { AppRouter } from './router.js';

class TreineMeApp {
  constructor() {
    this.profileRepo = new ProfileRepository();
    this.settingsRepo = new SettingsRepository();
    this.assessmentRepo = new AssessmentRepository();
    this.strategyRepo = new StrategyRepository();
    this.exerciseRepo = new ExerciseRepository();
    this.preferenceRepo = new ExercisePreferenceRepository();
    this.planRepo = new PlanRepository();
    this.sessionRepo = new WorkoutSessionRepository();
    this.bodyRepo = new BodyEvolutionRepository();
    this.goalRepo = new GoalRepository();
    this.reportRepo = new ReportRepository();

    this.activeProfile = null;
    this.router = new AppRouter(this);

    // Inicialização do Cronômetro Inteligente com vínculo ao DOM
    this.restTimer = new RestTimer(
      (remaining, total) => this.onTimerTick(remaining, total),
      () => this.onTimerComplete()
    );
  }

  async init() {
    try {
      await openDatabase();

      // Sincronização versionada do catálogo nativo (sem tocar em exercícios customizados)
      try {
        const resp = await fetch('data/exercises.json');
        if (resp.ok) {
          const exercisesData = await resp.json();
          await this.exerciseRepo.syncNativeCatalog(exercisesData, NATIVE_CATALOG_VERSION);
        }
      } catch (err) {
        console.warn('Sincronização do catálogo pulada ou offline:', err);
      }

      // Inicializa Perfil Ativo
      const activeId = await this.settingsRepo.getActiveProfileId();
      if (activeId) {
        this.activeProfile = await this.profileRepo.getById(activeId);
      }

      this.updateHeaderProfileName();
      this.bindGlobalEvents();
      this.initTimerControls();

      // Registra Service Worker se suportado
      this.registerServiceWorker();

      // Inicia na rota correta
      if (!this.activeProfile) {
        this.router.navigateTo('onboarding');
      } else {
        this.router.navigateTo('dashboard');
      }
    } catch (err) {
      console.error('Erro na inicialização do Treine-me:', err);
      document.getElementById('view-container').innerHTML = `
        <div class="card card-secondary text-center p-6">
          <h2 class="text-danger font-bold mb-2">Erro ao Iniciar</h2>
          <p class="text-sm text-secondary">${err.message}</p>
        </div>
      `;
    }
  }

  async getActiveProfile() {
    if (!this.activeProfile) {
      const activeId = await this.settingsRepo.getActiveProfileId();
      if (activeId) {
        this.activeProfile = await this.profileRepo.getById(activeId);
      }
    }
    return this.activeProfile;
  }

  updateHeaderProfileName() {
    const el = document.getElementById('header-profile-name');
    if (el) {
      el.textContent = this.activeProfile ? this.activeProfile.displayName : 'Entrar';
    }
  }

  bindGlobalEvents() {
    // Clique nas abas da navegação inferior
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.addEventListener('click', (e) => {
        const targetView = e.currentTarget.dataset.nav;
        if (targetView) {
          // Inicia a atração gravitacional líquida imediatamente ao toque
          this.router.updateLiquidIndicator(targetView);
          this.router.navigateTo(targetView);
        }
      });
    });

    // Clique no atalho da Biblioteca no topo
    document.getElementById('library-btn')?.addEventListener('click', async () => {
      const active = await this.getActiveProfile();
      if (!active) return;
      this.router.navigateTo('library');
    });

    // Clique no seletor de perfil no topo
    document.getElementById('profile-btn')?.addEventListener('click', () => {
      this.showProfileSwitchModal();
    });
  }

  // Controles do Cronômetro Flutuante
  initTimerControls() {
    const timerBar = document.getElementById('floating-timer');
    const pauseBtn = document.getElementById('timer-pause');
    const stopBtn = document.getElementById('timer-stop');
    const add15Btn = document.getElementById('timer-add15');
    const add30Btn = document.getElementById('timer-add30');

    pauseBtn?.addEventListener('click', () => {
      if (this.restTimer.isPaused) {
        this.restTimer.resume();
        pauseBtn.innerHTML = '⏸';
      } else {
        this.restTimer.pause();
        pauseBtn.innerHTML = '▶';
      }
    });

    stopBtn?.addEventListener('click', () => {
      this.restTimer.stop();
      if (timerBar) timerBar.style.display = 'none';
    });

    add15Btn?.addEventListener('click', () => this.restTimer.addSeconds(15));
    add30Btn?.addEventListener('click', () => this.restTimer.addSeconds(30));
  }

  onTimerTick(remaining, total) {
    const timerBar = document.getElementById('floating-timer');
    const display = document.getElementById('timer-display');
    const pauseBtn = document.getElementById('timer-pause');

    if (timerBar) timerBar.style.display = 'flex';
    if (pauseBtn) pauseBtn.innerHTML = this.restTimer.isPaused ? '▶' : '⏸';

    if (display) {
      const mins = Math.floor(remaining / 60);
      const secs = remaining % 60;
      display.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
  }

  onTimerComplete() {
    const timerBar = document.getElementById('floating-timer');
    if (timerBar) timerBar.style.display = 'none';
  }

  // Modal de Troca de Perfil com Proteção de PIN (Seção 9)
  async showProfileSwitchModal() {
    const profiles = await this.profileRepo.listActiveProfiles();
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <h2 class="card-title mb-2">Alternar Perfil</h2>
      <p class="text-xs text-secondary mb-4">Selecione o perfil que está treinando neste dispositivo:</p>

      <div class="flex flex-col gap-2 mb-4">
        ${profiles.map((p) => `
          <div class="card p-3 flex items-center justify-between profile-select-row" data-profile-id="${p.id}" style="cursor:pointer; border:${p.id === this.activeProfile?.id ? '1px solid var(--primary)' : '1px solid var(--border)'};">
            <div>
              <h3 class="font-bold text-sm text-main">${p.displayName}</h3>
              <span class="text-xs text-muted">${p.hasPin ? '🔒 Protegido por PIN' : 'Sem PIN'}</span>
            </div>
            ${p.id === this.activeProfile?.id ? '<span class="badge badge-primary">Ativo</span>' : ''}
          </div>
        `).join('')}
      </div>

      <div class="flex gap-2">
        <button id="btn-close-profile-modal" class="btn btn-secondary flex-1">Fechar</button>
        <button id="btn-add-another-profile" class="btn btn-primary flex-1">+ Novo Perfil</button>
      </div>
    `;

    modal.classList.add('active');

    document.getElementById('btn-close-profile-modal')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('btn-add-another-profile')?.addEventListener('click', () => {
      modal.classList.remove('active');
      this.router.navigateTo('onboarding');
    });

    modalBody.querySelectorAll('.profile-select-row').forEach((row) => {
      row.addEventListener('click', async (e) => {
        const targetId = e.currentTarget.dataset.profileId;
        const targetProfile = await this.profileRepo.getById(targetId);
        if (!targetProfile) return;

        if (targetProfile.hasPin) {
          const pinInput = prompt(`Digite o PIN do perfil "${targetProfile.displayName}":`);
          if (!pinInput) return;
          const isCorrect = await this.profileRepo.checkPin(targetId, pinInput);
          if (!isCorrect) {
            return alert('PIN incorreto!');
          }
        }

        await this.settingsRepo.setActiveProfileId(targetId);
        this.activeProfile = targetProfile;
        this.updateHeaderProfileName();
        modal.classList.remove('active');
        this.router.navigateTo('dashboard');
      });
    });
  }

  // Modal de Configuração de PIN
  showPinConfigModal(profile) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <h2 class="card-title mb-2">Configurar PIN Local</h2>
      <p class="text-xs text-secondary mb-4">O PIN é armazenado com hash criptográfico (PBKDF2 + Salt) no seu aparelho.</p>

      <form id="pin-form">
        <div class="form-group">
          <label class="form-label">Novo PIN (4 a 6 dígitos)</label>
          <input type="password" id="input-new-pin" class="input-field" maxlength="6" required placeholder="Digite o novo PIN">
        </div>

        <div class="form-group">
          <label class="form-label">Confirmar PIN</label>
          <input type="password" id="input-confirm-pin" class="input-field" maxlength="6" required placeholder="Confirme o PIN">
        </div>

        <div class="flex gap-2 mt-4">
          <button type="button" id="btn-cancel-pin" class="btn btn-secondary flex-1">Cancelar</button>
          ${profile.hasPin ? '<button type="button" id="btn-remove-pin" class="btn btn-danger flex-1">Remover PIN</button>' : ''}
          <button type="submit" class="btn btn-primary flex-1">Salvar</button>
        </div>
      </form>
    `;

    modal.classList.add('active');

    document.getElementById('btn-cancel-pin')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('btn-remove-pin')?.addEventListener('click', async () => {
      if (confirm('Deseja remover a proteção de PIN deste perfil?')) {
        await this.profileRepo.updatePin(profile.id, null);
        this.activeProfile = await this.profileRepo.getById(profile.id);
        modal.classList.remove('active');
        alert('PIN removido com sucesso!');
        this.router.navigateTo('profile');
      }
    });

    document.getElementById('pin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p1 = document.getElementById('input-new-pin').value;
      const p2 = document.getElementById('input-confirm-pin').value;

      if (p1 !== p2) {
        return alert('Os PINs informados não coincidem!');
      }

      await this.profileRepo.updatePin(profile.id, p1);
      this.activeProfile = await this.profileRepo.getById(profile.id);
      modal.classList.remove('active');
      alert('PIN atualizado com sucesso!');
      this.router.navigateTo('profile');
    });
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then((reg) => console.log('Service Worker do Treine-me ativo:', reg.scope))
        .catch((err) => console.warn('Falha ao registrar Service Worker:', err));
    }
  }
}

// Inicializa a aplicação ao carregar o DOM
window.addEventListener('DOMContentLoaded', () => {
  const app = new TreineMeApp();
  window.treineMe = app;
  app.init();
});
