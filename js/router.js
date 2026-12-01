import { renderIcon } from './components/icons.js';
import { MuscleMap } from './components/MuscleMap.js';
import { ProgressionEngine } from './services/ProgressionEngine.js';
import { PromptGenerator } from './services/PromptGenerator.js';
import { WeeklyReportService } from './services/WeeklyReportService.js';
import { ImportExportService } from './services/ImportExportService.js';
import { BackupService } from './services/BackupService.js';
import { CatalogService } from './services/CatalogService.js';
import { ExerciseHistoryService } from './services/ExerciseHistoryService.js';
import { PLAN_CHANGE_ORIGINS } from './repositories/PlanRepository.js';
import { LibraryView } from './views/LibraryView.js';
import { PlanEditorView } from './views/PlanEditorView.js';
import { SubstitutionModal } from './views/SubstitutionModal.js';
import { SessionAdjustmentModal } from './views/SessionAdjustmentModal.js';

const esc = (v) => ImportExportService.sanitizeHtml(String(v ?? ''));

export class AppRouter {
  constructor(appContext) {
    this.ctx = appContext;
    this.currentView = 'dashboard';
    this.workoutDisplayMode = 'all'; // 'all' | 'single'
    this.singleExerciseIndex = 0;
    this.lastIndicatorLeft = null;
    this.bounceTimer = null;
    this.collapsedExercises = new Set(); // sessionExerciseIds encolhidos na sessão de treino
    this.showArchivedPlans = false;

    this.libraryView = new LibraryView(this.ctx, this);
    this.planEditorView = new PlanEditorView(this.ctx, this);

    // Reposiciona o líquido gravitacional em redimensionamentos de tela
    window.addEventListener('resize', () => {
      this.updateLiquidIndicator(this.currentView, true);
    });
  }

  updateLiquidIndicator(viewName, immediate = false) {
    const bottomNav = document.getElementById('bottom-nav');
    const blob = document.getElementById('nav-liquid-blob');
    if (!bottomNav || !blob) return;

    const activeBtn = bottomNav.querySelector(`.nav-item[data-nav="${viewName}"]`);
    if (!activeBtn) return;

    const targetLeft = activeBtn.offsetLeft;
    const targetWidth = activeBtn.offsetWidth;

    // No primeiro carregamento ou resize, posiciona sem transição para não saltar da borda
    if (immediate || this.lastIndicatorLeft === null) {
      blob.style.transition = 'none';
      blob.style.left = `${targetLeft}px`;
      blob.style.width = `${targetWidth}px`;
      blob.classList.add('active');
      this.lastIndicatorLeft = targetLeft;
      void blob.offsetWidth;
      blob.style.transition = '';
      return;
    }

    if (this.lastIndicatorLeft === targetLeft) {
      return;
    }

    this.lastIndicatorLeft = targetLeft;

    // Ativa a física de esticamento gravitacional líquido
    blob.classList.remove('grav-bounce');
    blob.classList.add('grav-stretch');

    // Desliza diretamente para a nova coordenada
    blob.style.left = `${targetLeft}px`;
    blob.style.width = `${targetWidth}px`;
    blob.classList.add('active');

    // Ao alcançar o alvo, acomoda-se com rebote elástico líquido
    clearTimeout(this.bounceTimer);
    this.bounceTimer = setTimeout(() => {
      blob.classList.remove('grav-stretch');
      blob.classList.add('grav-bounce');
      setTimeout(() => blob.classList.remove('grav-bounce'), 400);
    }, 280);
  }

  async navigateTo(viewName, params = {}) {
    this.currentView = viewName;
    const container = document.getElementById('view-container');
    const bottomNav = document.getElementById('bottom-nav');

    // Atualiza botões da navegação inferior e atalho da biblioteca
    const navHighlight = viewName === 'plan-editor' ? 'workout' : viewName;
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.nav === navHighlight);
    });
    document.getElementById('library-btn')?.classList.toggle('active', viewName === 'library');

    // Se não houver perfil ativo e não for onboarding, redireciona para onboarding
    const activeProfile = await this.ctx.getActiveProfile();
    if (!activeProfile && viewName !== 'onboarding') {
      return this.renderOnboarding(container);
    }

    if (viewName === 'onboarding') {
      bottomNav.style.display = 'none';
      return this.renderOnboarding(container, params);
    }

    bottomNav.style.display = 'flex';

    // Move o líquido gravitacional verde para o botão ativo
    requestAnimationFrame(() => {
      if (['dashboard', 'workout', 'history', 'evolution', 'profile'].includes(navHighlight)) {
        this.updateLiquidIndicator(navHighlight);
      }
    });

    // Dispara animação suave de transição de página
    container.classList.remove('view-animated');
    void container.offsetWidth; // Force reflow para reiniciar animação CSS
    container.classList.add('view-animated');

    switch (viewName) {
      case 'dashboard':
        await this.renderDashboard(container);
        break;
      case 'workout':
        await this.renderWorkout(container, params);
        break;
      case 'library':
        await this.libraryView.render(container, params);
        break;
      case 'plan-editor':
        await this.planEditorView.open(container, params);
        break;
      case 'history':
        await this.renderHistory(container);
        break;
      case 'evolution':
        await this.renderEvolution(container);
        break;
      case 'profile':
        await this.renderProfile(container);
        break;
      default:
        await this.renderDashboard(container);
        break;
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==========================================
  // 1. ONBOARDING MULTIMODAL (Seção 8)
  // ==========================================
  async renderOnboarding(container, params = {}) {
    const profiles = await this.ctx.profileRepo.listActiveProfiles();
    const hasExistingProfiles = profiles.length > 0;

    container.innerHTML = `
      <div class="onboarding-wrapper">
        <div class="text-center mb-6">
          <svg class="app-logo mx-auto mb-2" viewBox="0 0 512 512" fill="none" style="width:48px;height:48px;margin:0 auto 12px;">
            <rect width="512" height="512" rx="112" fill="#202420"/>
            <rect x="100" y="244" width="312" height="24" rx="12" fill="#F4F5F4"/>
            <rect x="110" y="160" width="40" height="192" rx="16" fill="#BCF36B"/>
            <rect x="362" y="160" width="40" height="192" rx="16" fill="#BCF36B"/>
          </svg>
          <h1 class="empty-state-title" style="font-size: 1.5rem;">Bem-vindo ao Treine-me</h1>
          <p class="text-secondary text-sm">Plataforma Local-First de treinamento, evolução física e acompanhamento personalizado.</p>
        </div>

        <div class="flex flex-col gap-4">
          <!-- OPÇÃO 1: CONFIGURAÇÃO MANUAL / AUTONOMIA TOTAL -->
          <div class="card card-secondary" style="border: 1px solid var(--primary);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-primary">Autonomia Total</span>
              ${renderIcon('dumbbell', 20, 'text-primary')}
            </div>
            <h2 class="card-title mb-1">Começar Direto no App (Sem IA)</h2>
            <p class="text-secondary text-sm mb-4">
              Crie seu perfil em segundos, explore a biblioteca com mais de 180 exercícios e monte ou edite sua própria ficha offline.
            </p>
            <button id="btn-start-manual-onboarding" class="btn btn-primary btn-block">
              Criar Perfil e Treinar Agora
            </button>
          </div>

          <!-- OPÇÃO 2: CONFIGURAR COM IA EXTERNA (ASSISTENTE OPCIONAL) -->
          <div class="card">
            <div class="flex items-center justify-between mb-2">
              <span class="badge">Assistente Opcional</span>
              ${renderIcon('bot', 20)}
            </div>
            <h2 class="card-title mb-1">Personalizar com Inteligência Artificial</h2>
            <p class="text-secondary text-sm mb-4">
              Opcionalmente, converse com o ChatGPT para gerar um pacote inicial (perfil, avaliação e ficha) e depois edite livremente no app.
            </p>
            <div class="flex flex-col gap-2">
              <button id="btn-copy-ai-prompt" class="btn btn-secondary btn-block">
                ${renderIcon('copy', 16)} Copiar Prompt Oficial para ChatGPT
              </button>
              <button id="btn-open-chatgpt" class="btn btn-secondary btn-block text-xs">
                Abrir ChatGPT em Nova Aba ↗
              </button>
              <div class="mt-2">
                <label class="form-label text-xs">Já recebeu o pacote JSON do ChatGPT?</label>
                <textarea id="ai-json-input" class="input-field" rows="3" placeholder="Cole aqui o JSON gerado pela IA..." style="font-size:12px; font-family:monospace;"></textarea>
                <button id="btn-import-ai-package" class="btn btn-secondary btn-block mt-2">
                  ${renderIcon('upload', 16)} Importar e Criar Meu Perfil
                </button>
              </div>
            </div>
          </div>

          <!-- OPÇÃO 3: RESTAURAR BACKUP -->
          <div class="card">
            <div class="flex items-center justify-between mb-2">
              <span class="badge">Migração</span>
              ${renderIcon('download', 20)}
            </div>
            <h2 class="card-title mb-1">Restaurar Meus Dados</h2>
            <p class="text-secondary text-sm mb-4">
              Já utiliza o Treine-me em outro celular ou navegador? Importe seu arquivo de backup (.json).
            </p>
            <input type="file" id="backup-file-input" accept=".json" style="display: none;">
            <button id="btn-trigger-backup-restore" class="btn btn-secondary btn-block">
              Selecionar Arquivo de Backup
            </button>
          </div>

          ${hasExistingProfiles ? `
            <button id="btn-back-to-profiles" class="btn btn-secondary btn-block mt-2">
              ${renderIcon('chevronLeft', 16)} Voltar aos Perfis Existentes
            </button>
          ` : ''}
        </div>
      </div>
    `;

    // Eventos do Onboarding
    document.getElementById('btn-copy-ai-prompt')?.addEventListener('click', async () => {
      const exercises = await this.ctx.exerciseRepo.getAvailableExercises();
      const promptText = PromptGenerator.generateOnboardingPrompt(null, exercises);
      await navigator.clipboard.writeText(promptText);
      alert('Prompt Oficial copiado com sucesso! Agora abra o ChatGPT, cole o texto e converse com seu novo assistente.');
    });

    document.getElementById('btn-open-chatgpt')?.addEventListener('click', () => {
      window.open('https://chatgpt.com', '_blank');
    });

    document.getElementById('btn-import-ai-package')?.addEventListener('click', async () => {
      const rawText = document.getElementById('ai-json-input').value.trim();
      if (!rawText) return alert('Por favor, cole o JSON gerado pelo ChatGPT.');
      await this.processPersonalizationPackageImport(rawText);
    });

    document.getElementById('btn-start-manual-onboarding')?.addEventListener('click', () => {
      this.renderManualOnboardingForm(container);
    });

    document.getElementById('btn-trigger-backup-restore')?.addEventListener('click', () => {
      document.getElementById('backup-file-input').click();
    });

    document.getElementById('backup-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const text = await file.text();
      await this.processBackupRestore(text);
    });

    document.getElementById('btn-back-to-profiles')?.addEventListener('click', () => {
      this.ctx.showProfileSwitchModal();
    });
  }

  // Formulário Guiado de Onboarding Manual
  renderManualOnboardingForm(container) {
    container.innerHTML = `
      <div class="card">
        <h2 class="card-title mb-4">Novo Perfil de Treino</h2>
        <form id="manual-profile-form">
          <div class="form-group">
            <label class="form-label">Nome ou Apelido *</label>
            <input type="text" id="manual-name" class="input-field" required placeholder="Como quer ser chamado?">
          </div>

          <div class="grid grid-cols-2 gap-3" style="display:grid;grid-template-columns:1fr 1fr;">
            <div class="form-group">
              <label class="form-label">Peso (kg)</label>
              <input type="number" step="0.1" id="manual-weight" class="input-field" placeholder="Ex: 75.5">
            </div>
            <div class="form-group">
              <label class="form-label">Altura (cm)</label>
              <input type="number" id="manual-height" class="input-field" placeholder="Ex: 175">
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Qual é o seu objetivo principal?</label>
            <input type="text" id="manual-objective" class="input-field" placeholder="Ex: Ganhar massa muscular nos braços e costas">
          </div>

          <div class="form-group">
            <label class="form-label">Nível de Experiência</label>
            <select id="manual-experience" class="input-field">
              <option value="iniciante">Iniciante (pouco ou nenhum treino)</option>
              <option value="retornando">Retornando (já treinei antes)</option>
              <option value="intermediario" selected>Intermediário (treino com regularidade)</option>
              <option value="avancado">Avançado (anos de prática consistente)</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">Frequência Semanal Pretendida</label>
            <select id="manual-frequency" class="input-field">
              <option value="3">3 dias por semana (ex: Full Body)</option>
              <option value="4" selected>4 dias por semana (ex: Upper/Lower)</option>
              <option value="5">5 dias por semana</option>
              <option value="6">6 dias por semana (ex: Push/Pull/Legs)</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label">PIN de Segurança Local (Opcional)</label>
            <input type="password" id="manual-pin" class="input-field" maxlength="6" placeholder="4 a 6 dígitos (ou deixe em branco)">
            <span class="text-xs text-muted">Protege o acesso a este perfil no navegador.</span>
          </div>

          <div class="flex gap-2 mt-4">
            <button type="button" id="btn-cancel-manual" class="btn btn-secondary flex-1">Cancelar</button>
            <button type="submit" class="btn btn-primary flex-1">Criar Perfil</button>
          </div>
        </form>
      </div>
    `;

    document.getElementById('btn-cancel-manual')?.addEventListener('click', () => {
      this.renderOnboarding(container);
    });

    document.getElementById('manual-profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('manual-name').value.trim();
      const weight = parseFloat(document.getElementById('manual-weight').value) || null;
      const height = parseFloat(document.getElementById('manual-height').value) || null;
      const objective = document.getElementById('manual-objective').value.trim();
      const experience = document.getElementById('manual-experience').value;
      const frequency = parseInt(document.getElementById('manual-frequency').value, 10) || 4;
      const pin = document.getElementById('manual-pin').value.trim() || null;

      const profile = await this.ctx.profileRepo.createProfile({
        displayName: name,
        weightKg: weight,
        heightCm: height,
        experienceLevel: experience,
        weeklyFrequency: frequency
      }, pin);

      if (weight) {
        await this.ctx.bodyRepo.addWeight(profile.id, weight);
      }

      if (objective) {
        await this.ctx.assessmentRepo.saveAssessment(profile.id, {
          primaryObjectives: [objective],
          userObjectivesDescription: objective
        });
      }

      // Atribui modelo de treino genérico adequado à frequência
      let defaultPlanData;
      if (frequency === 3) {
        defaultPlanData = await (await fetch('data/generic-plans/full-body-3x.json')).json();
      } else {
        defaultPlanData = await (await fetch('data/generic-plans/upper-lower-4x.json')).json();
      }
      await this.ctx.planRepo.savePlan(profile.id, defaultPlanData);

      await this.ctx.settingsRepo.setActiveProfileId(profile.id);
      this.ctx.activeProfile = profile;
      this.ctx.updateHeaderProfileName();
      this.navigateTo('dashboard');
    });
  }

  // ==========================================
  // 2. DASHBOARD (Seção 11)
  // ==========================================
  async renderDashboard(container) {
    const profile = await this.ctx.getActiveProfile();
    const activePlan = await this.ctx.planRepo.getActivePlan(profile.id);
    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);
    const currentAssessment = await this.ctx.assessmentRepo.getCurrentAssessment(profile.id);
    const weightHistory = await this.ctx.bodyRepo.getWeightHistory(profile.id);
    const recentWeight = weightHistory.length > 0 ? weightHistory[weightHistory.length - 1].weightKg : (profile.weightKg || '--');

    // Identifica próximo treino
    let nextDay = null;
    if (activePlan && activePlan.days && activePlan.days.length > 0) {
      nextDay = activePlan.days[0];
    }

    // Calcula prioridades para o Mapa Muscular
    const prioritiesMap = {};
    if (currentAssessment && Array.isArray(currentAssessment.developmentPriorities)) {
      currentAssessment.developmentPriorities.forEach((p) => {
        prioritiesMap[p.muscleId] = p.priority;
      });
    }

    container.innerHTML = `
      <div class="dashboard-wrapper flex flex-col gap-4">
        <!-- Card de Boas-vindas e Resumo do Atleta -->
        <div class="card card-secondary">
          <div class="flex items-center justify-between mb-2">
            <div>
              <span class="text-xs text-muted">Bem-vindo(a),</span>
              <h1 class="card-title" style="font-size: 1.25rem;">${profile.displayName}</h1>
            </div>
            <span class="badge badge-primary">${profile.experienceLevel || 'Atleta'}</span>
          </div>
          <p class="text-sm text-secondary mb-3">
            <strong>Objetivo:</strong> ${currentAssessment?.primaryObjectives?.[0] || 'Construção e consistência muscular'}
          </p>

          <div class="grid grid-cols-2 gap-2" style="display:grid;grid-template-columns:1fr 1fr; background:var(--surface); border-radius:var(--radius-md); padding:var(--spacing-3);">
            <div>
              <span class="text-xs text-muted block">Peso Atual</span>
              <span class="text-lg font-bold text-main">${recentWeight} kg</span>
            </div>
            <div>
              <span class="text-xs text-muted block">Frequência Semanal</span>
              <span class="text-lg font-bold text-primary">${profile.weeklyFrequency || 4} dias/sem</span>
            </div>
          </div>
        </div>

        <!-- Card de Destaque: PRÓXIMO TREINO / RETOMAR TREINO -->
        <div class="card" style="border: 1px solid ${activeSession ? 'var(--warning)' : 'var(--primary)'};">
          <div class="flex items-center justify-between mb-2">
            <span class="badge ${activeSession ? 'badge-warning' : 'badge-primary'}">
              ${activeSession ? 'Sessão em Andamento' : 'Próximo Treino'}
            </span>
            ${renderIcon('dumbbell', 20, activeSession ? 'text-warning' : 'text-primary')}
          </div>

          <h2 class="card-title mb-1">
            ${activeSession ? activeSession.dayName : (nextDay ? nextDay.name : 'Nenhum treino programado')}
          </h2>
          <p class="text-sm text-secondary mb-4">
            ${activeSession
              ? `Iniciado às ${new Date(activeSession.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — Continue de onde parou.`
              : (activePlan ? `Ficha: ${activePlan.name} • ${nextDay?.exercises?.length || 0} exercícios previstos` : 'Crie ou importe uma ficha para começar')}
          </p>

          ${activeSession ? `
            <button id="btn-dashboard-resume" class="btn btn-primary btn-block btn-lg" style="background:var(--warning); color:#101210;">
              ${renderIcon('play', 20)} CONTINUAR TREINO EM ANDAMENTO
            </button>
          ` : (nextDay ? `
            <button id="btn-dashboard-start" class="btn btn-primary btn-block btn-lg">
              ${renderIcon('play', 20)} INICIAR TREINO AGORA
            </button>
          ` : `
            <button id="btn-dashboard-create-plan" class="btn btn-secondary btn-block">
              ${renderIcon('plus', 16)} Escolher ou Criar Ficha
            </button>
          `)}
        </div>

        <!-- Atalhos Rápidos de Autonomia -->
        <div class="grid-2">
          <button id="btn-dash-library" class="btn btn-secondary btn-block">
            ${renderIcon('bookOpen', 16)} Biblioteca
          </button>
          <button id="btn-dash-edit-plan" class="btn btn-secondary btn-block">
            ${renderIcon('edit', 16)} ${activePlan ? 'Editar Ficha' : 'Criar Ficha'}
          </button>
        </div>

        <!-- Mapa Muscular e Prioridades -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Mapa de Prioridades Musculares</h2>
            <span class="badge">${Object.keys(prioritiesMap).length} Prioridades</span>
          </div>
          ${MuscleMap.render(prioritiesMap, 'priority')}
        </div>
      </div>
    `;

    document.getElementById('btn-dashboard-resume')?.addEventListener('click', () => {
      this.navigateTo('workout');
    });

    document.getElementById('btn-dashboard-start')?.addEventListener('click', async () => {
      if (activePlan && nextDay) {
        await this.ctx.sessionRepo.startSession(profile.id, activePlan, nextDay);
        this.navigateTo('workout');
      }
    });

    document.getElementById('btn-dashboard-create-plan')?.addEventListener('click', () => {
      this.navigateTo('plan-editor', { createNew: true });
    });

    document.getElementById('btn-dash-library')?.addEventListener('click', () => {
      this.navigateTo('library');
    });

    document.getElementById('btn-dash-edit-plan')?.addEventListener('click', () => {
      if (activePlan) {
        this.navigateTo('plan-editor', { planId: activePlan.id });
      } else {
        this.navigateTo('plan-editor', { createNew: true });
      }
    });
  }

  // ==========================================
  // 3. WORKOUT (Fichas & Execução) — v0.10.0
  // ==========================================
  async renderWorkout(container, params = {}) {
    const profile = await this.ctx.getActiveProfile();
    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);

    // Se houver treino ativo, renderiza a tela de execução em tempo real!
    if (activeSession) {
      return this.renderActiveWorkoutSession(container, activeSession);
    }

    const allPlans = await this.ctx.planRepo.getAllByProfile(profile.id);
    const nonArchivedPlans = allPlans.filter((p) => !p.isArchived);
    const archivedPlans = allPlans.filter((p) => p.isArchived);
    const activePlan = nonArchivedPlans.find((p) => p.isActive) || nonArchivedPlans[0] || null;
    const otherPlans = nonArchivedPlans.filter((p) => !activePlan || p.id !== activePlan.id);

    container.innerHTML = `
      <div class="workout-plans-wrapper flex flex-col gap-4">
        <div class="card-header" style="margin-bottom:0;">
          <h1 class="card-title" style="font-size: 1.25rem;">Minhas Fichas de Treino</h1>
          <div class="flex gap-1">
            <button id="btn-workout-open-library" class="btn btn-secondary btn-sm" title="Biblioteca de Exercícios">
              ${renderIcon('bookOpen', 15)} Biblioteca
            </button>
            <button id="btn-import-plan" class="btn btn-secondary btn-icon" title="Importar Ficha (JSON/Excel/CSV)" style="width:38px;height:38px;min-width:38px;min-height:38px;">
              ${renderIcon('upload', 16)}
            </button>
          </div>
        </div>

        ${activePlan ? `
          <div class="card card-secondary" style="border: 1px solid var(--primary);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-primary">Ficha Ativa</span>
              <span class="text-xs text-muted">Versão v${activePlan.version || 1}</span>
            </div>
            <h2 class="card-title mb-1">${esc(activePlan.name)}</h2>
            <p class="text-sm text-secondary mb-3">${esc(activePlan.description || 'Ficha de treinamento vigente.')}</p>

            <!-- Ações completas de gerenciamento da ficha ativa -->
            <div class="flex gap-1 flex-wrap mb-4">
              <button id="btn-edit-active-plan" class="btn btn-primary btn-xs">
                ${renderIcon('edit', 13)} Editar Ficha
              </button>
              <button id="btn-duplicate-active-plan" class="btn btn-secondary btn-xs">
                ${renderIcon('copy', 13)} Duplicar
              </button>
              <button id="btn-export-active-plan" class="btn btn-secondary btn-xs">
                ${renderIcon('download', 13)} Exportar JSON
              </button>
              <button id="btn-archive-active-plan" class="btn btn-secondary btn-xs">
                ${renderIcon('archive', 13)} Arquivar
              </button>
            </div>

            <h3 class="text-xs uppercase text-muted font-bold mb-2 tracking-wider">Dias da Ficha (${activePlan.days?.length || 0})</h3>
            <div class="flex flex-col gap-2">
              ${(activePlan.days || []).map((day) => `
                <div class="card" style="padding: var(--spacing-3); display: flex; align-items: center; justify-content: space-between; gap:8px;">
                  <div style="min-width:0;">
                    <h4 class="font-bold text-sm text-main">${esc(day.name)}</h4>
                    <span class="text-xs text-secondary">${day.exercises?.length || 0} exercícios${day.muscleFocus ? ` • ${esc(day.muscleFocus)}` : ''}</span>
                  </div>
                  <button class="btn btn-primary btn-sm btn-start-day" data-day-id="${esc(day.id)}">
                    ${renderIcon('play', 14)} Iniciar
                  </button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : `
          <div class="empty-state card">
            ${renderIcon('dumbbell', 40, 'empty-state-icon')}
            <div class="empty-state-title">Nenhuma ficha ativa</div>
            <p class="empty-state-desc">Crie sua ficha do zero no editor ou carregue um modelo pronto para personalizar offline.</p>
            <div class="flex gap-2 justify-center flex-wrap">
              <button id="btn-empty-new-plan" class="btn btn-primary btn-sm">
                ${renderIcon('plus', 15)} Criar do Zero
              </button>
              <button id="btn-load-generic-plan" class="btn btn-secondary btn-sm">
                Modelo Upper/Lower 4x
              </button>
              <button id="btn-load-fb-plan" class="btn btn-secondary btn-sm">
                Modelo Full Body 3x
              </button>
            </div>
          </div>
        `}

        <!-- Ações de Criação / Modelos / Importação -->
        <div class="flex gap-2">
          <button id="btn-create-custom-plan" class="btn btn-primary flex-1">
            ${renderIcon('plus', 16)} Nova Ficha
          </button>
          <input type="file" id="plan-file-input" accept=".json,.xlsx,.csv" style="display:none;">
          <button id="btn-file-import-plan" class="btn btn-secondary flex-1">
            ${renderIcon('upload', 16)} Importar Arquivo
          </button>
        </div>

        <!-- Outras Fichas do Perfil -->
        ${otherPlans.length > 0 ? `
          <div class="card">
            <h2 class="card-title text-sm mb-2">Outras Fichas (${otherPlans.length})</h2>
            <div class="flex flex-col gap-2">
              ${otherPlans.map((p) => `
                <div class="card card-secondary p-3 flex items-center justify-between gap-2">
                  <div style="min-width:0;">
                    <div class="font-bold text-sm text-main">${esc(p.name)}</div>
                    <div class="text-xs text-muted">v${p.version || 1} • ${p.days?.length || 0} dia(s)</div>
                  </div>
                  <div class="flex gap-1">
                    <button class="btn btn-primary btn-xs btn-activate-plan" data-plan-id="${esc(p.id)}">Ativar</button>
                    <button class="btn btn-secondary btn-xs btn-edit-plan" data-plan-id="${esc(p.id)}">Editar</button>
                    <button class="btn btn-secondary btn-xs btn-archive-plan" data-plan-id="${esc(p.id)}" title="Arquivar">${renderIcon('archive', 12)}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Fichas Arquivadas -->
        ${archivedPlans.length > 0 ? `
          <div class="card">
            <div class="flex items-center justify-between">
              <span class="text-xs text-muted font-bold uppercase">Fichas Arquivadas (${archivedPlans.length})</span>
              <button id="btn-toggle-archived" class="btn btn-secondary btn-xs">
                ${this.showArchivedPlans ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            ${this.showArchivedPlans ? `
              <div class="flex flex-col gap-2 mt-3">
                ${archivedPlans.map((p) => `
                  <div class="card card-secondary p-2 flex items-center justify-between gap-2">
                    <div>
                      <div class="text-sm font-semibold text-secondary">${esc(p.name)}</div>
                      <div class="text-xs text-muted">v${p.version || 1} • Arquivada</div>
                    </div>
                    <button class="btn btn-secondary btn-xs btn-unarchive-plan" data-plan-id="${esc(p.id)}">Reativar</button>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `;

    // Eventos da tela de Fichas
    document.getElementById('btn-workout-open-library')?.addEventListener('click', () => {
      this.navigateTo('library');
    });

    document.querySelectorAll('.btn-start-day').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const dayId = e.currentTarget.dataset.dayId;
        const targetDay = activePlan.days.find((d) => d.id === dayId);
        if (targetDay) {
          this.collapsedExercises.clear();
          this.singleExerciseIndex = 0;
          await this.ctx.sessionRepo.startSession(profile.id, activePlan, targetDay);
          this.navigateTo('workout');
        }
      });
    });

    document.getElementById('btn-edit-active-plan')?.addEventListener('click', () => {
      if (activePlan) this.navigateTo('plan-editor', { planId: activePlan.id });
    });

    document.getElementById('btn-duplicate-active-plan')?.addEventListener('click', async () => {
      if (!activePlan) return;
      const newName = prompt('Nome para a cópia da ficha:', `${activePlan.name} (Cópia)`);
      if (newName === null) return;
      await this.ctx.planRepo.duplicatePlan(profile.id, activePlan.id, newName.trim() || undefined);
      this.renderWorkout(container);
    });

    document.getElementById('btn-export-active-plan')?.addEventListener('click', () => {
      if (!activePlan) return;
      const jsonObj = ImportExportService.exportWorkoutPlanToJson(activePlan);
      const blob = new Blob([JSON.stringify(jsonObj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `treine-me-${activePlan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-v${activePlan.version || 1}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btn-archive-active-plan')?.addEventListener('click', async () => {
      if (!activePlan) return;
      if (confirm(`Arquivar a ficha "${activePlan.name}"? Seu histórico de sessões permanece intacto.`)) {
        await this.ctx.planRepo.setArchiveStatus(profile.id, activePlan.id, true);
        this.renderWorkout(container);
      }
    });

    document.getElementById('btn-create-custom-plan')?.addEventListener('click', () => {
      this.navigateTo('plan-editor', { createNew: true });
    });
    document.getElementById('btn-empty-new-plan')?.addEventListener('click', () => {
      this.navigateTo('plan-editor', { createNew: true });
    });

    document.getElementById('btn-load-generic-plan')?.addEventListener('click', async () => {
      const genericPlan = await (await fetch('data/generic-plans/upper-lower-4x.json')).json();
      await this.ctx.planRepo.savePlan(profile.id, genericPlan, { origin: PLAN_CHANGE_ORIGINS.MANUAL_CREATION, reason: 'Modelo Upper/Lower 4x' });
      this.navigateTo('workout');
    });

    document.getElementById('btn-load-fb-plan')?.addEventListener('click', async () => {
      const genericPlan = await (await fetch('data/generic-plans/full-body-3x.json')).json();
      await this.ctx.planRepo.savePlan(profile.id, genericPlan, { origin: PLAN_CHANGE_ORIGINS.MANUAL_CREATION, reason: 'Modelo Full Body 3x' });
      this.navigateTo('workout');
    });

    const triggerFileImport = () => document.getElementById('plan-file-input')?.click();
    document.getElementById('btn-file-import-plan')?.addEventListener('click', triggerFileImport);
    document.getElementById('btn-import-plan')?.addEventListener('click', triggerFileImport);

    document.getElementById('plan-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this.handlePlanFileImport(file, profile.id);
    });

    container.querySelectorAll('.btn-activate-plan').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        await this.ctx.planRepo.activatePlan(profile.id, e.currentTarget.dataset.planId);
        this.renderWorkout(container);
      });
    });

    container.querySelectorAll('.btn-edit-plan').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.navigateTo('plan-editor', { planId: e.currentTarget.dataset.planId });
      });
    });

    container.querySelectorAll('.btn-archive-plan').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        await this.ctx.planRepo.setArchiveStatus(profile.id, e.currentTarget.dataset.planId, true);
        this.renderWorkout(container);
      });
    });

    document.getElementById('btn-toggle-archived')?.addEventListener('click', () => {
      this.showArchivedPlans = !this.showArchivedPlans;
      this.renderWorkout(container);
    });

    container.querySelectorAll('.btn-unarchive-plan').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        await this.ctx.planRepo.activatePlan(profile.id, e.currentTarget.dataset.planId);
        this.renderWorkout(container);
      });
    });
  }

  // Tela de Execução Ativa do Treino (Em Tempo Real — v0.10.0)
  async renderActiveWorkoutSession(container, session) {
    const exercises = session.exercises || [];
    const isSingleMode = this.workoutDisplayMode === 'single';
    if (this.singleExerciseIndex >= exercises.length) {
      this.singleExerciseIndex = Math.max(0, exercises.length - 1);
    }
    const displayedExercises = isSingleMode && exercises.length > 0 ? [exercises[this.singleExerciseIndex]] : exercises;

    // Carrega histórico independente por exerciseId e catálogo para orientações em tempo real
    const [sessionsHistory, prs, allCatalog, prefMap] = await Promise.all([
      this.ctx.sessionRepo.getSessionHistory(session.profileId),
      this.ctx.bodyRepo.getPersonalRecords(session.profileId),
      this.ctx.exerciseRepo.getAvailableExercises(session.profileId),
      this.ctx.preferenceRepo.getAllPreferencesMap(session.profileId)
    ]);
    const catalogMap = new Map(allCatalog.map((e) => [e.id, e]));

    container.innerHTML = `
      <div class="active-workout-wrapper flex flex-col gap-4">
        <!-- Topo da Sessão -->
        <div class="card card-secondary" style="border-left: 4px solid var(--primary);">
          <div class="flex items-center justify-between mb-1">
            <span class="badge badge-primary">Treino em Andamento</span>
            <div class="flex items-center gap-1">
              <button id="btn-session-add-temp-ex" class="btn btn-secondary btn-xs" title="Adicionar exercício somente nesta sessão">
                ${renderIcon('plus', 12)} Exercício
              </button>
              <button id="btn-toggle-display-mode" class="btn btn-secondary btn-xs">
                ${isSingleMode ? 'Modo: 1 Exercício' : 'Modo: Todos'}
              </button>
            </div>
          </div>
          <h1 class="card-title" style="font-size:1.25rem;">${esc(session.dayName)}</h1>
          <span class="text-xs text-muted">
            Ficha: ${esc(session.planName)} (v${session.planVersion || 1})
            ${(session.substitutions?.length || 0) > 0 ? ` • ${session.substitutions.length} substituição(ões)` : ''}
          </span>
        </div>

        <!-- Seletor de Exercício no Modo Single -->
        ${isSingleMode && exercises.length > 0 ? `
          <div class="flex items-center justify-between">
            <button id="btn-prev-exercise" class="btn btn-secondary btn-icon" ${this.singleExerciseIndex === 0 ? 'disabled' : ''}>
              ${renderIcon('chevronLeft', 20)}
            </button>
            <span class="text-xs text-secondary font-bold">
              Exercício ${this.singleExerciseIndex + 1} de ${exercises.length}
            </span>
            <button id="btn-next-exercise" class="btn btn-secondary btn-icon" ${this.singleExerciseIndex >= exercises.length - 1 ? 'disabled' : ''}>
              ${renderIcon('chevronRight', 20)}
            </button>
          </div>
        ` : ''}

        <!-- Lista de Exercícios e Séries -->
        <div class="flex flex-col gap-3">
          ${displayedExercises.map((ex) => {
            const globalIndex = exercises.findIndex((item) => item.id === ex.id);
            const completedSets = (ex.sets || []).filter((s) => s.completed);
            const totalSets = ex.sets?.length || 0;
            const maxWeight = Math.max(0, ...(ex.sets || []).map((s) => Number(s.weight) || 0));
            const isDuration = ex.recordType === 'duration' || ex.loadMode === 'duration';
            const isPartialSub = ex.status === 'partially_substituted';
            const isSkipped = ex.status === 'skipped';
            const isCollapsed = this.collapsedExercises.has(ex.id) || isPartialSub;

            const exMeta = catalogMap.get(ex.exerciseId) || null;
            const exPref = prefMap.get(ex.exerciseId) || null;
            const history = ExerciseHistoryService.getExerciseHistory(
              ex.exerciseId,
              sessionsHistory.filter((s) => s.id !== session.id),
              prs,
              ex.prescription,
              exMeta,
              exPref
            );

            // Avalia progressão da sessão atual (se já completou séries) ou da última execução independente
            const currentProgression = completedSets.length > 0
              ? ProgressionEngine.evaluateProgress(ex.prescription, completedSets, ex.loadMode, { expectedExerciseId: ex.exerciseId })
              : history.progression;

            if (isCollapsed) {
              return `
                <div class="card workout-exercise-card collapsed ${isPartialSub ? 'partially-substituted' : ''} ${isSkipped ? 'skipped-exercise' : ''}" data-session-exercise-id="${esc(ex.id)}" data-exercise-id="${esc(ex.exerciseId)}">
                  <div class="collapsed-exercise-body">
                    <div class="flex items-center gap-3 btn-reopen-header flex-1" data-session-exercise-id="${esc(ex.id)}" style="cursor:pointer;" title="Toque para reabrir">
                      <span class="flex items-center ${isPartialSub ? 'text-warning' : 'text-primary'}">
                        ${renderIcon(isPartialSub ? 'refreshCw' : (isSkipped ? 'skipForward' : 'checkCircle'), 22)}
                      </span>
                      <div style="min-width:0;">
                        <h3 class="font-bold text-sm text-main" style="line-height:1.2;">${esc(ex.exerciseName)}</h3>
                        <span class="text-xs text-secondary block">
                          ${isPartialSub
                            ? `Parcialmente substituído • ${completedSets.length} série(s) preservada(s) no histórico original`
                            : (isSkipped
                              ? 'Exercício pulado nesta sessão'
                              : `${completedSets.length}/${totalSets} séries concluídas ${maxWeight > 0 ? `• Carga máx: ${maxWeight} kg` : ''}`)}
                        </span>
                      </div>
                    </div>
                    <button class="btn btn-secondary btn-xs btn-reopen-exercise" data-session-exercise-id="${esc(ex.id)}">
                      ${renderIcon('edit', 13)} ${isPartialSub ? 'Ver' : 'Editar'}
                    </button>
                  </div>
                </div>
              `;
            }

            const targetMetaStr = isDuration
              ? `${ex.prescription?.sets || totalSets}x ${ex.prescription?.durationSecondsMin || 30}-${ex.prescription?.durationSecondsMax || 60}s`
              : `${ex.prescription?.sets || totalSets}x ${ex.prescription?.repsMin || 8}-${ex.prescription?.repsMax || 12} reps`;

            return `
              <div class="card workout-exercise-card ${isSkipped ? 'skipped-exercise' : ''}" data-session-exercise-id="${esc(ex.id)}" data-exercise-id="${esc(ex.exerciseId)}">
                <div class="card-header exercise-header-clickable" data-session-exercise-id="${esc(ex.id)}" title="Toque para encolher">
                  <div style="min-width:0;">
                    <div class="flex items-center gap-1 flex-wrap mb-1">
                      ${ex.substitutionInfo ? `<span class="badge badge-warning" style="font-size:9px;">Substituto de ${esc(ex.substitutionInfo.substitutedFromName)}</span>` : ''}
                      ${ex.isTemporary ? `<span class="badge badge-warning" style="font-size:9px;">Somente hoje</span>` : ''}
                      ${ex.isTemporarilyModified && !ex.isTemporary ? `<span class="badge" style="font-size:9px;">Ajustado hoje</span>` : ''}
                      ${ex.equipmentLabel ? `<span class="badge" style="font-size:9px;">${esc(ex.equipmentLabel)}</span>` : ''}
                    </div>
                    <h2 class="card-title text-main">${esc(ex.exerciseName)}</h2>
                    <span class="text-xs text-secondary">
                      Meta: ${targetMetaStr} • RIR ${ex.prescription?.targetRirMin ?? 2}-${ex.prescription?.targetRirMax ?? 3} • Descanso: ${ex.prescription?.restSeconds ?? 90}s
                    </span>
                  </div>
                  <span class="text-muted" style="display:flex;align-items:center;" title="Encolher exercício">
                    ${renderIcon('chevronUp', 20)}
                  </span>
                </div>

                <!-- Referência Histórica Independente deste exerciseId (Seção 7) -->
                <div class="info-banner-box mb-3" style="padding:8px 10px;">
                  ${history.isFirstExecution ? `
                    <span><strong>Primeira execução</strong> de <em>${esc(ex.exerciseName)}</em> — defina a carga inicial com foco técnico (não copiamos carga de outros exercícios).</span>
                  ` : `
                    <span>
                      <strong>Última vez (${esc(history.lastSessionDate)}):</strong>
                      ${history.lastWeight !== null ? `${history.lastWeight} kg` : (history.lastDurationSeconds ? `${history.lastDurationSeconds}s` : 'Peso corporal')}
                      ${history.lastAvgReps ? ` × ${history.lastAvgReps} reps` : ''}
                      ${history.lastRir !== null ? ` (RIR ${history.lastRir})` : ''}
                      ${history.personalRecord ? ` • <strong>PR:</strong> ${history.personalRecord.weightKg}kg × ${history.personalRecord.reps}` : ''}
                      ${history.lastEquipmentLabel ? ` • ${esc(history.lastEquipmentLabel)}` : ''}
                    </span>
                  `}
                </div>

                ${currentProgression && currentProgression.action !== 'maintain' ? `
                  <div class="mb-3 p-2 rounded text-xs ${currentProgression.action === 'increase' ? 'badge-primary' : (currentProgression.action === 'pain_warning' ? 'badge-danger' : 'badge-warning')}" style="display:block;">
                    <strong>Orientação Treine-me:</strong> ${esc(currentProgression.explanation)}
                  </div>
                ` : ''}

                <!-- Tabela de Séries -->
                <div class="sets-table mb-3">
                  <div class="set-row text-xs text-muted font-bold" style="border-bottom: 1px solid var(--border); padding-bottom: 4px;">
                    <span class="text-center">#</span>
                    <span class="text-center">${ex.loadMode === 'bodyweight' ? 'EXTRA' : 'KG'}</span>
                    <span class="text-center">${isDuration ? 'SEG' : 'REPS'}</span>
                    <span class="text-center">RIR</span>
                    <span class="text-center">OK</span>
                  </div>

                  ${(ex.sets || []).map((set) => `
                    <div class="set-row ${set.completed ? 'completed' : ''}" data-set-id="${esc(set.id)}">
                      <span class="text-xs font-bold text-secondary text-center">
                        ${set.setType === 'warmup' ? '<span class="set-type-pill set-type-warmup">AQ</span>' : set.setNumber}
                      </span>
                      <input type="number" step="0.5" class="input-workout input-weight" value="${set.weight !== null && set.weight !== undefined ? set.weight : ''}" placeholder="${ex.loadMode === 'bodyweight' ? '+kg' : 'kg'}" inputmode="decimal">
                      ${isDuration
                        ? `<input type="number" class="input-workout input-duration" value="${set.durationSeconds !== null && set.durationSeconds !== undefined ? set.durationSeconds : ''}" placeholder="seg" inputmode="numeric">`
                        : `<input type="number" class="input-workout input-reps" value="${set.reps !== null && set.reps !== undefined ? set.reps : ''}" placeholder="reps" inputmode="numeric">`}
                      <input type="number" step="0.5" class="input-workout input-rir" value="${set.rir !== null && set.rir !== undefined ? set.rir : ''}" placeholder="rir" title="Repetições de Reserva" inputmode="decimal">
                      <button class="set-check-btn ${set.completed ? 'checked' : ''}" title="Concluir Série">
                        ${renderIcon('check', 20)}
                      </button>
                    </div>
                  `).join('')}
                </div>

                <!-- Ações do Exercício: Substituir, Ajustar, Séries, Reordenar, Pular, Dor -->
                <div class="flex gap-1 flex-wrap mb-2">
                  <button class="btn btn-secondary btn-xs btn-substitute-ex" data-session-exercise-id="${esc(ex.id)}" style="border-color:rgba(188,243,107,0.4); color:var(--primary);">
                    ${renderIcon('refreshCw', 13)} Substituir
                  </button>
                  <button class="btn btn-secondary btn-xs btn-adjust-ex" data-session-exercise-id="${esc(ex.id)}">
                    ${renderIcon('sliders', 13)} Ajustar
                  </button>
                  <button class="btn btn-secondary btn-xs btn-add-set" data-session-exercise-id="${esc(ex.id)}">
                    ${renderIcon('plus', 13)} Série
                  </button>
                  <button class="btn btn-secondary btn-xs btn-remove-last-set" data-session-exercise-id="${esc(ex.id)}" ${totalSets <= 1 ? 'disabled' : ''}>
                    − Série
                  </button>
                  <button class="btn btn-secondary btn-xs btn-report-pain" data-session-exercise-id="${esc(ex.id)}">
                    ${renderIcon('alertTriangle', 13)} Dor
                  </button>
                  <button class="btn btn-secondary btn-xs btn-skip-ex" data-session-exercise-id="${esc(ex.id)}">
                    ${renderIcon('skipForward', 13)} ${isSkipped ? 'Retomar' : 'Pular'}
                  </button>
                  ${!isSingleMode && completedSets.length === 0 ? `
                    <button class="btn btn-secondary btn-xs btn-move-ex-up" data-session-exercise-id="${esc(ex.id)}" ${globalIndex === 0 ? 'disabled' : ''} title="Subir exercício">${renderIcon('arrowUp', 12)}</button>
                    <button class="btn btn-secondary btn-xs btn-move-ex-down" data-session-exercise-id="${esc(ex.id)}" ${globalIndex >= exercises.length - 1 ? 'disabled' : ''} title="Descer exercício">${renderIcon('arrowDown', 12)}</button>
                  ` : ''}
                </div>

                <!-- Botão: Concluir Etapa e Minimizar Automático -->
                <button class="btn btn-complete-exercise" data-session-exercise-id="${esc(ex.id)}">
                  ${renderIcon('check', 16)} Concluir Etapa
                </button>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Ações de Encerramento do Treino -->
        <div class="flex flex-col gap-2 mt-4">
          <button id="btn-finish-workout" class="btn btn-primary btn-block btn-lg">
            ${renderIcon('check', 20)} FINALIZAR TREINO
          </button>
          <div class="flex gap-2">
            <button id="btn-finish-partial" class="btn btn-secondary flex-1">
              Finalizar Parcial
            </button>
            <button id="btn-cancel-workout" class="btn btn-danger flex-1">
              Cancelar
            </button>
          </div>
        </div>
      </div>
    `;

    // Bindings de Eventos da Sessão Ativa
    document.getElementById('btn-toggle-display-mode')?.addEventListener('click', () => {
      this.workoutDisplayMode = this.workoutDisplayMode === 'all' ? 'single' : 'all';
      this.renderActiveWorkoutSession(container, session);
    });

    document.getElementById('btn-session-add-temp-ex')?.addEventListener('click', () => {
      SessionAdjustmentModal.openAddExerciseToSession(this.ctx, session, async (updated) => {
        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    document.getElementById('btn-prev-exercise')?.addEventListener('click', () => {
      if (this.singleExerciseIndex > 0) {
        this.singleExerciseIndex--;
        this.renderActiveWorkoutSession(container, session);
      }
    });

    document.getElementById('btn-next-exercise')?.addEventListener('click', () => {
      if (this.singleExerciseIndex < exercises.length - 1) {
        this.singleExerciseIndex++;
        this.renderActiveWorkoutSession(container, session);
      }
    });

    // Concluir / Desmarcar Série e Disparar Cronômetro Inteligente
    container.querySelectorAll('.set-check-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const row = e.currentTarget.closest('.set-row');
        const card = e.currentTarget.closest('.workout-exercise-card');
        const sessionExId = card.dataset.sessionExerciseId;
        const setId = row.dataset.setId;

        const rawWeight = row.querySelector('.input-weight')?.value;
        const rawReps = row.querySelector('.input-reps')?.value;
        const rawDur = row.querySelector('.input-duration')?.value;
        const rawRir = row.querySelector('.input-rir')?.value;

        const weight = rawWeight !== '' && rawWeight !== undefined ? parseFloat(rawWeight) : null;
        const reps = rawReps !== '' && rawReps !== undefined ? parseInt(rawReps, 10) : null;
        const durationSeconds = rawDur !== '' && rawDur !== undefined ? parseInt(rawDur, 10) : null;
        const rir = rawRir !== '' && rawRir !== undefined ? parseFloat(rawRir) : null;

        const isCurrentlyCompleted = btn.classList.contains('checked');
        const newCompleted = !isCurrentlyCompleted;

        const updated = await this.ctx.sessionRepo.updateSet(session.profileId, session.id, sessionExId, setId, {
          weight: isNaN(weight) ? null : weight,
          reps: isNaN(reps) ? null : reps,
          durationSeconds: isNaN(durationSeconds) ? null : durationSeconds,
          rir: isNaN(rir) ? null : rir,
          completed: newCompleted
        });

        if (newCompleted) {
          const ex = updated.exercises.find((item) => item.id === sessionExId);
          const restSeconds = ex?.prescription?.restSeconds ?? 90;
          this.ctx.restTimer.start(restSeconds);

          const allSetsCompleted = ex?.sets?.length > 0 && ex.sets.every((s) => s.completed);
          if (allSetsCompleted) {
            this.collapsedExercises.add(sessionExId);
          }
        }

        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Concluir Exercício e Encolher
    container.querySelectorAll('.btn-complete-exercise').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const card = container.querySelector(`.workout-exercise-card[data-session-exercise-id="${sessionExId}"]`);
        const ex = session.exercises.find((item) => item.id === sessionExId);

        if (card && ex) {
          const rows = card.querySelectorAll('.set-row[data-set-id]');
          for (const row of rows) {
            const setId = row.dataset.setId;
            const rawWeight = row.querySelector('.input-weight')?.value;
            const rawReps = row.querySelector('.input-reps')?.value;
            const rawDur = row.querySelector('.input-duration')?.value;
            const rawRir = row.querySelector('.input-rir')?.value;

            const weight = rawWeight !== '' && rawWeight !== undefined ? parseFloat(rawWeight) : null;
            const reps = rawReps !== '' && rawReps !== undefined ? parseInt(rawReps, 10) : null;
            const durationSeconds = rawDur !== '' && rawDur !== undefined ? parseInt(rawDur, 10) : null;
            const rir = rawRir !== '' && rawRir !== undefined ? parseFloat(rawRir) : null;
            const isCompleted = row.querySelector('.set-check-btn').classList.contains('checked');
            const finalCompleted = isCompleted || weight !== null || reps !== null || durationSeconds !== null;

            await this.ctx.sessionRepo.updateSet(session.profileId, session.id, sessionExId, setId, {
              weight: isNaN(weight) ? null : weight,
              reps: isNaN(reps) ? null : reps,
              durationSeconds: isNaN(durationSeconds) ? null : durationSeconds,
              rir: isNaN(rir) ? null : rir,
              completed: finalCompleted
            });
          }

          this.collapsedExercises.add(sessionExId);
          const updatedSession = await this.ctx.sessionRepo.getById(session.id);
          await this.renderActiveWorkoutSession(container, updatedSession);
        }
      });
    });

    // Reabrir / Encolher
    container.querySelectorAll('.btn-reopen-exercise, .btn-reopen-header').forEach((el) => {
      el.addEventListener('click', (e) => {
        this.collapsedExercises.delete(e.currentTarget.dataset.sessionExerciseId);
        this.renderActiveWorkoutSession(container, session);
      });
    });

    container.querySelectorAll('.exercise-header-clickable').forEach((el) => {
      el.addEventListener('click', (e) => {
        this.collapsedExercises.add(e.currentTarget.dataset.sessionExerciseId);
        this.renderActiveWorkoutSession(container, session);
      });
    });

    // SUBSTITUIR EXERCÍCIO (Seção 6)
    container.querySelectorAll('.btn-substitute-ex').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const ex = session.exercises.find((i) => i.id === sessionExId);
        if (!ex) return;
        SubstitutionModal.open(this.ctx, session, ex, async (updatedSession) => {
          await this.renderActiveWorkoutSession(container, updatedSession);
        });
      });
    });

    // AJUSTAR PRESCRIÇÃO TEMPORÁRIA (Seção 9)
    container.querySelectorAll('.btn-adjust-ex').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const ex = session.exercises.find((i) => i.id === sessionExId);
        if (!ex) return;
        SessionAdjustmentModal.openPrescriptionAdjust(this.ctx, session, ex, async (updatedSession) => {
          await this.renderActiveWorkoutSession(container, updatedSession);
        });
      });
    });

    // Adicionar Série Extra
    container.querySelectorAll('.btn-add-set').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const updated = await this.ctx.sessionRepo.addExtraSet(session.profileId, session.id, sessionExId);
        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Remover última série (sem excluir séries concluídas silenciosamente)
    container.querySelectorAll('.btn-remove-last-set').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const ex = session.exercises.find((i) => i.id === sessionExId);
        if (!ex || ex.sets.length <= 1) return;
        const targetSet = [...ex.sets].reverse().find((s) => !s.completed) || ex.sets[ex.sets.length - 1];
        let allowCompleted = false;
        if (targetSet.completed) {
          allowCompleted = confirm('A última série já está marcada como concluída. Deseja realmente removê-la?');
          if (!allowCompleted) return;
        }
        const updated = await this.ctx.sessionRepo.removeSet(session.profileId, session.id, sessionExId, targetSet.id, { allowCompleted });
        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Pular Exercício (com confirmação se houver séries concluídas)
    container.querySelectorAll('.btn-skip-ex').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const ex = session.exercises.find((i) => i.id === sessionExId);
        if (!ex) return;
        const hasCompleted = (ex.sets || []).some((s) => s.completed);
        let allowWithCompleted = false;
        if (hasCompleted && ex.status !== 'skipped') {
          allowWithCompleted = confirm('Você já concluiu séries neste exercício. Deseja pular o restante preservando o que já foi feito?');
          if (!allowWithCompleted) return;
        }
        const updated = await this.ctx.sessionRepo.skipExercise(session.profileId, session.id, sessionExId, { allowWithCompleted });
        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Reordenar exercícios pendentes
    container.querySelectorAll('.btn-move-ex-up').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const updated = await this.ctx.sessionRepo.reorderExercisesInSession(session.profileId, session.id, e.currentTarget.dataset.sessionExerciseId, 'up');
        await this.renderActiveWorkoutSession(container, updated);
      });
    });
    container.querySelectorAll('.btn-move-ex-down').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const updated = await this.ctx.sessionRepo.reorderExercisesInSession(session.profileId, session.id, e.currentTarget.dataset.sessionExerciseId, 'down');
        await this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Relatar Dor / Desconforto
    container.querySelectorAll('.btn-report-pain').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const sessionExId = e.currentTarget.dataset.sessionExerciseId;
        const painDesc = prompt('Descreva o desconforto sentido (ex: pontada no joelho, queimação na lombar):');
        if (painDesc) {
          const ex = session.exercises.find((i) => i.id === sessionExId);
          if (ex && ex.sets.length > 0) {
            const targetSet = [...ex.sets].reverse().find((s) => s.completed) || ex.sets[ex.sets.length - 1];
            const updated = await this.ctx.sessionRepo.updateSet(session.profileId, session.id, sessionExId, targetSet.id, {
              painReported: painDesc
            });
            alert('Desconforto registrado. Progressão suspensa para sua segurança. Em caso de dor persistente, interrompa o movimento e busque avaliação profissional.');
            await this.renderActiveWorkoutSession(container, updated);
          }
        }
      });
    });

    // Finalizar Treino Integral com Avaliação Pós-Treino
    document.getElementById('btn-finish-workout')?.addEventListener('click', async () => {
      const fresh = await this.ctx.sessionRepo.getById(session.id);
      this.showPostWorkoutModal(fresh || session, false);
    });

    document.getElementById('btn-finish-partial')?.addEventListener('click', async () => {
      const fresh = await this.ctx.sessionRepo.getById(session.id);
      this.showPostWorkoutModal(fresh || session, true);
    });

    document.getElementById('btn-cancel-workout')?.addEventListener('click', async () => {
      if (confirm('Deseja realmente cancelar este treino? Os registros não serão salvos no histórico.')) {
        await this.ctx.sessionRepo.cancelSession(session.profileId, session.id);
        this.navigateTo('dashboard');
      }
    });
  }

  // Modal de Avaliação Pós-Treino (Seção 20)
  showPostWorkoutModal(session, isPartial) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <h2 class="card-title mb-2">${isPartial ? 'Finalizar Treino Parcial' : 'Parabéns pelo Treino!'}</h2>
      <p class="text-sm text-secondary mb-4">Registre como se sentiu para calibrar suas futuras recomendações.</p>

      <form id="post-workout-form">
        <div class="form-group">
          <label class="form-label">Nível de Esforço Percebido (RPE 1 a 10)</label>
          <select id="post-rpe" class="input-field">
            <option value="6">6 - Moderado (treino tranquilo)</option>
            <option value="7">7 - Vigoroso (boa intensidade)</option>
            <option value="8" selected>8 - Intenso (desafiador)</option>
            <option value="9">9 - Muito Intenso (quase limite)</option>
            <option value="10">10 - Esforço Máximo</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Nível de Energia / Disposição</label>
          <select id="post-energy" class="input-field">
            <option value="alta" selected>Alta / Muito disposto</option>
            <option value="media">Média / Normal</option>
            <option value="baixa">Baixa / Cansaço acumulado</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Observações ou Dores</label>
          <input type="text" id="post-notes" class="input-field" placeholder="Ex: Bom pump nos ombros, sem dores.">
        </div>

        <div class="flex gap-2 mt-4">
          <button type="button" id="btn-close-post-modal" class="btn btn-secondary flex-1">Voltar</button>
          <button type="submit" class="btn btn-primary flex-1">Salvar e Concluir</button>
        </div>
      </form>
    `;

    modal.classList.add('active');

    document.getElementById('btn-close-post-modal')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('post-workout-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rpe = parseInt(document.getElementById('post-rpe').value, 10);
      const energy = document.getElementById('post-energy').value;
      const notes = document.getElementById('post-notes').value.trim();

      await this.ctx.sessionRepo.finishSession(session.profileId, session.id, {
        perceivedEffort: rpe,
        energyLevel: energy,
        notes
      }, isPartial);

      // Checa e atualiza PRs
      for (const ex of session.exercises || []) {
        for (const set of ex.sets || []) {
          if (set.completed && set.weight && set.reps) {
            await this.ctx.bodyRepo.checkAndUpdatePersonalRecord(
              session.profileId,
              ex.exerciseId,
              ex.exerciseName,
              set.weight,
              set.reps
            );
          }
        }
      }

      modal.classList.remove('active');
      this.navigateTo('history');
    });
  }

  // ==========================================
  // 4. HISTORY (Histórico & Calendário) (Seção 19 & 20)
  // ==========================================
  async renderHistory(container) {
    const profile = await this.ctx.getActiveProfile();
    const sessions = await this.ctx.sessionRepo.getSessionHistory(profile.id);

    container.innerHTML = `
      <div class="history-wrapper flex flex-col gap-4">
        <div class="card-header">
          <h1 class="card-title" style="font-size: 1.25rem;">Histórico de Treinos</h1>
          <span class="badge badge-primary">${sessions.length} Sessões</span>
        </div>

        <!-- Lista Cronológica das Sessões -->
        ${sessions.length > 0 ? `
          <div class="flex flex-col gap-3">
            ${sessions.map((s) => {
              const setsCompleted = (s.exercises || []).reduce((acc, ex) => acc + (ex.sets || []).filter((st) => st.completed).length, 0);
              const durationMin = Math.round((s.durationSeconds || 0) / 60);

              return `
                <div class="card card-secondary">
                  <div class="flex items-center justify-between mb-2">
                    <span class="text-xs text-muted font-bold">${esc(s.date)}</span>
                    <div class="flex items-center gap-1">
                      ${(s.substitutions?.length || 0) > 0 ? `<span class="badge badge-warning" style="font-size:10px;">${s.substitutions.length} subst.</span>` : ''}
                      <span class="badge ${s.status === 'completed' ? 'badge-success' : 'badge-warning'}">
                        ${s.status === 'completed' ? 'Concluído' : 'Parcial'}
                      </span>
                    </div>
                  </div>
                  <h2 class="card-title text-main mb-1">${esc(s.dayName)}</h2>
                  <p class="text-xs text-secondary mb-2">
                    ${durationMin} min • ${setsCompleted} séries realizadas em ${s.exercises?.length || 0} segmento(s) • Ficha v${s.planVersion || 1}
                  </p>
                  ${(s.substitutions?.length || 0) > 0 ? `
                    <div class="text-xs text-muted mb-2">
                      ${s.substitutions.map((sub) => `<div>↻ ${esc(sub.fromExerciseName)} → <strong>${esc(sub.toExerciseName)}</strong>${sub.reason ? ` (${esc(sub.reason)})` : ''}</div>`).join('')}
                    </div>
                  ` : ''}
                  ${s.postWorkoutEvaluation?.notes ? `
                    <p class="text-xs text-muted" style="font-style: italic;">"${esc(s.postWorkoutEvaluation.notes)}"</p>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="empty-state card">
            ${renderIcon('calendar', 40, 'empty-state-icon')}
            <div class="empty-state-title">Nenhum treino registrado</div>
            <p class="empty-state-desc">Os treinos concluídos aparecerão aqui com todos os detalhes de carga, repetições e duração.</p>
          </div>
        `}
      </div>
    `;
  }

  // ==========================================
  // 5. EVOLUTION (Evolução & Medidas) (Seção 21 & 22)
  // ==========================================
  async renderEvolution(container) {
    const profile = await this.ctx.getActiveProfile();
    const weights = await this.ctx.bodyRepo.getWeightHistory(profile.id);
    const prs = await this.ctx.bodyRepo.getPersonalRecords(profile.id);
    const photos = await this.ctx.bodyRepo.getProgressPhotos(profile.id);

    container.innerHTML = `
      <div class="evolution-wrapper flex flex-col gap-4">
        <div class="card-header">
          <h1 class="card-title" style="font-size: 1.25rem;">Evolução Corporal</h1>
          <button id="btn-add-weight" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 14)} Pesar
          </button>
        </div>

        <!-- Gráfico de Evolução de Peso -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Histórico de Peso (kg)</h2>
            <span class="badge badge-primary">${weights.length} Registros</span>
          </div>
          <div style="height: 200px; position: relative;">
            <canvas id="weight-chart"></canvas>
          </div>
        </div>

        <!-- Galeria de Fotos Comparativas -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Fotos de Evolução (Local)</h2>
            <button id="btn-add-photo" class="btn btn-secondary btn-sm">
              ${renderIcon('plus', 14)} Nova Foto
            </button>
          </div>
          <p class="text-xs text-muted mb-3">Armazenadas 100% no seu aparelho. Sem envio para nuvem.</p>
          <input type="file" id="photo-file-input" accept="image/*" style="display:none;">

          ${photos.length > 0 ? `
            <div class="grid grid-cols-2 gap-2" style="display:grid;grid-template-columns:1fr 1fr;">
              ${photos.slice(0, 4).map((p) => `
                <div class="card" style="padding:4px; text-align:center;">
                  <img src="${p.imageBase64}" style="width:100%;height:140px;object-fit:cover;border-radius:var(--radius-sm);">
                  <span class="text-xs text-muted block mt-1">${p.date} (${p.pose})</span>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="text-center py-4 text-xs text-secondary">
              Nenhuma foto registrada ainda.
            </div>
          `}
        </div>

        <!-- Recordes Pessoais (PRs) -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Recordes Pessoais (PRs)</h2>
            ${renderIcon('flame', 20, 'text-primary')}
          </div>
          ${prs.length > 0 ? `
            <div class="flex flex-col gap-2">
              ${prs.map((pr) => `
                <div class="flex items-center justify-between py-1" style="border-bottom:1px solid var(--border);">
                  <span class="text-sm font-semibold">${pr.exerciseName}</span>
                  <span class="badge badge-primary">${pr.weightKg} kg × ${pr.reps} reps</span>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="text-center py-4 text-xs text-secondary">
              Seus recordes de carga em cada exercício aparecerão aqui conforme treinar.
            </div>
          `}
        </div>
      </div>
    `;

    // Renderiza Gráfico Chart.js
    if (window.Chart && weights.length > 0) {
      const ctx = document.getElementById('weight-chart')?.getContext('2d');
      if (ctx) {
        new window.Chart(ctx, {
          type: 'line',
          data: {
            labels: weights.map((w) => w.date.slice(5)),
            datasets: [{
              label: 'Peso (kg)',
              data: weights.map((w) => w.weightKg),
              borderColor: '#BCF36B',
              backgroundColor: 'rgba(188, 243, 107, 0.15)',
              tension: 0.3,
              fill: true,
              pointBackgroundColor: '#BCF36B'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#A3AAA3' } },
              y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#A3AAA3' } }
            }
          }
        });
      }
    }

    document.getElementById('btn-add-weight')?.addEventListener('click', async () => {
      const val = prompt('Informe seu peso atual em kg:');
      if (val && !isNaN(val)) {
        await this.ctx.bodyRepo.addWeight(profile.id, parseFloat(val));
        this.renderEvolution(container);
      }
    });

    document.getElementById('btn-add-photo')?.addEventListener('click', () => {
      document.getElementById('photo-file-input').click();
    });

    document.getElementById('photo-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result;
        const pose = prompt('Posição da foto (frente, lado, costas):', 'frente') || 'frente';
        await this.ctx.bodyRepo.saveProgressPhoto(profile.id, pose, base64);
        this.renderEvolution(container);
      };
      reader.readAsDataURL(file);
    });
  }

  // ==========================================
  // 6. PROFILE & MEU PERSONAL (Seção 9, 24, 34, 35)
  // ==========================================
  async renderProfile(container) {
    const profile = await this.ctx.getActiveProfile();
    const currentAssessment = await this.ctx.assessmentRepo.getCurrentAssessment(profile.id);
    const activeStrategy = await this.ctx.strategyRepo.getActiveStrategy(profile.id);
    const activePlan = await this.ctx.planRepo.getActivePlan(profile.id);

    container.innerHTML = `
      <div class="profile-wrapper flex flex-col gap-4">
        <!-- Identificação e PIN -->
        <div class="card card-secondary">
          <div class="flex items-center justify-between mb-2">
            <div>
              <h1 class="card-title" style="font-size: 1.25rem;">${profile.displayName}</h1>
              <span class="text-xs text-muted">Perfil Ativo • ID: ${profile.id.slice(0, 8)}...</span>
            </div>
            <button id="btn-manage-pin" class="btn btn-secondary btn-sm">
              ${renderIcon(profile.hasPin ? 'lock' : 'unlock', 14)}
              ${profile.hasPin ? 'Alterar PIN' : 'Configurar PIN'}
            </button>
          </div>
          <div class="flex gap-2 mt-2">
            <button id="btn-switch-profile" class="btn btn-secondary btn-sm flex-1">
              ${renderIcon('user', 14)} Alternar Perfil
            </button>
            <button id="btn-create-new-profile" class="btn btn-secondary btn-sm flex-1">
              ${renderIcon('plus', 14)} Novo Perfil
            </button>
          </div>
        </div>

        <!-- ÁREA CENTRAL: MEU PERSONAL (Integração Opcional com IA Externa) -->
        <div class="card" style="border: 1px solid var(--primary);">
          <div class="flex items-center justify-between mb-2">
            <h2 class="card-title text-primary">Meu Personal (IA Externa — Opcional)</h2>
            ${renderIcon('bot', 20, 'text-primary')}
          </div>
          <p class="text-xs text-secondary mb-4">
            Use o Treine-me 100% offline com autonomia total ou integre manualmente com o ChatGPT para planejamento e análise semanal.
          </p>

          <div class="flex flex-col gap-2">
            <button id="btn-export-weekly-report" class="btn btn-primary btn-block">
              ${renderIcon('download', 16)} Exportar Relatório Semanal Completo
            </button>
            <button id="btn-copy-review-prompt" class="btn btn-secondary btn-block">
              ${renderIcon('copy', 16)} Copiar Prompt de Análise Semanal
            </button>
            <button id="btn-copy-onboarding-prompt-profile" class="btn btn-secondary btn-block">
              ${renderIcon('copy', 16)} Copiar Prompt de Nova Ficha (Catálogo Compacto)
            </button>
            <button id="btn-import-personal-update" class="btn btn-secondary btn-block">
              ${renderIcon('upload', 16)} Importar Atualização de Treino (JSON)
            </button>
          </div>
        </div>

        <!-- Exportação do Catálogo para IA / Referência (Seção 13) -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Exportar Catálogo & Contratos</h2>
            ${renderIcon('bookOpen', 18)}
          </div>
          <p class="text-xs text-secondary mb-3">
            Exporte versões compactas ou completas do catálogo oficial para usar com qualquer assistente externo sem copiar descrições desnecessárias.
          </p>
          <div class="grid-2">
            <button id="btn-exp-cat-compact" class="btn btn-secondary btn-sm">Catálogo Compacto IA</button>
            <button id="btn-exp-cat-equip" class="btn btn-secondary btn-sm">Por Equipamentos</button>
            <button id="btn-exp-cat-full" class="btn btn-secondary btn-sm">Catálogo Completo</button>
            <button id="btn-exp-cat-custom" class="btn btn-secondary btn-sm">Meus Personalizados</button>
          </div>
          <button id="btn-exp-contract" class="btn btn-secondary btn-sm btn-block mt-2">
            Baixar Contrato de Ficha + Músculos Válidos (.json)
          </button>
        </div>

        <!-- Modelos de Fichas (Download) -->
        <div class="card">
          <h2 class="card-title mb-2">Modelos de Arquivos</h2>
          <p class="text-xs text-secondary mb-3">Baixe modelos oficiais para preencher e importar.</p>
          <div class="flex gap-2">
            <a href="templates/modelo-treino.xlsx" download="modelo-treino.xlsx" class="btn btn-secondary btn-sm flex-1 text-center">
              Planilha Excel (.xlsx)
            </a>
            <a href="templates/modelo-treino.csv" download="modelo-treino.csv" class="btn btn-secondary btn-sm flex-1 text-center">
              Modelo CSV
            </a>
          </div>
        </div>

        <!-- BACKUP E RESTAURAÇÃO CRIPTOGRAFADA -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Backup & Segurança</h2>
            ${renderIcon('lock', 20)}
          </div>
          <p class="text-xs text-secondary mb-4">
            Gere backups criptografados com senha AES-GCM ou restaure dados entre diferentes celulares.
          </p>
          <div class="flex flex-col gap-2">
            <button id="btn-create-backup" class="btn btn-secondary btn-block">
              ${renderIcon('download', 16)} Gerar Arquivo de Backup
            </button>
            <button id="btn-restore-backup" class="btn btn-secondary btn-block">
              ${renderIcon('upload', 16)} Restaurar Backup Existente
            </button>
          </div>
        </div>

        <!-- Zona de Perigo: Excluir Perfil -->
        <div class="card card-secondary">
          <button id="btn-delete-profile" class="btn btn-danger btn-block btn-sm">
            ${renderIcon('trash', 14)} Excluir Este Perfil Local
          </button>
        </div>
      </div>
    `;

    // Eventos do Perfil
    document.getElementById('btn-manage-pin')?.addEventListener('click', () => {
      this.ctx.showPinConfigModal(profile);
    });

    document.getElementById('btn-switch-profile')?.addEventListener('click', () => {
      this.ctx.showProfileSwitchModal();
    });

    document.getElementById('btn-create-new-profile')?.addEventListener('click', () => {
      this.navigateTo('onboarding');
    });

    const buildWeeklyReport = async () => {
      const now = new Date();
      const periodEnd = now.toISOString().split('T')[0];
      const startObj = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const periodStart = startObj.toISOString().split('T')[0];

      const [sessions, weights, catalog, planVersions, substitutionHistory] = await Promise.all([
        this.ctx.sessionRepo.getSessionHistory(profile.id),
        this.ctx.bodyRepo.getWeightHistory(profile.id),
        this.ctx.exerciseRepo.getAvailableExercises(profile.id),
        activePlan ? this.ctx.planRepo.getVersionHistory(profile.id, activePlan.id) : Promise.resolve([]),
        this.ctx.preferenceRepo.getSubstitutionHistory(profile.id, { startDate: periodStart, endDate: periodEnd })
      ]);
      const recentSessions = sessions.filter((s) => s.date >= periodStart && s.date <= periodEnd);

      return {
        catalog,
        report: WeeklyReportService.generateReport({
          profile,
          currentAssessment,
          activeStrategy,
          activePlan,
          sessionsInPeriod: recentSessions,
          weightHistory: weights,
          periodStart,
          periodEnd,
          catalog,
          planVersions,
          substitutionHistory
        })
      };
    };

    const downloadJsonFile = (obj, filename) => {
      const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    };

    document.getElementById('btn-export-weekly-report')?.addEventListener('click', async () => {
      const { report } = await buildWeeklyReport();
      this.showReportModal(report);
    });

    document.getElementById('btn-copy-review-prompt')?.addEventListener('click', async () => {
      const { report, catalog } = await buildWeeklyReport();
      const fullPrompt = PromptGenerator.generateWeeklyReviewPrompt(report.markdown, catalog);
      await navigator.clipboard.writeText(fullPrompt);
      alert('Prompt e Relatório Semanal (com substituições e cargas individuais) copiados!');
    });

    document.getElementById('btn-copy-onboarding-prompt-profile')?.addEventListener('click', async () => {
      const exercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
      const promptText = PromptGenerator.generateOnboardingPrompt(profile, exercises);
      await navigator.clipboard.writeText(promptText);
      alert('Prompt Oficial com catálogo compacto copiado! Cole no ChatGPT ou outro assistente externo.');
    });

    document.getElementById('btn-import-personal-update')?.addEventListener('click', () => {
      this.showImportUpdateModal(profile, activePlan);
    });

    // Exportações do Catálogo (Seção 13)
    document.getElementById('btn-exp-cat-compact')?.addEventListener('click', async () => {
      const exercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
      const compact = CatalogService.exportCompactCatalogForAI(exercises);
      downloadJsonFile(compact, 'treine-me-catalogo-compacto-ia.json');
    });

    document.getElementById('btn-exp-cat-equip')?.addEventListener('click', async () => {
      const exercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
      const eqList = profile.availableEquipment?.length
        ? profile.availableEquipment
        : (prompt('Informe os equipamentos separados por vírgula (ex: halteres, barra, polia, maquina, peso-corporal):', 'halteres, barra, polia, maquina') || '')
          .split(',').map((s) => s.trim()).filter(Boolean);
      const filtered = CatalogService.exportCompactCatalogForAI(exercises, eqList);
      downloadJsonFile(filtered, 'treine-me-catalogo-equipamentos.json');
    });

    document.getElementById('btn-exp-cat-full')?.addEventListener('click', async () => {
      const exercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
      const full = CatalogService.exportFullCatalog(exercises);
      downloadJsonFile(full, 'treine-me-catalogo-completo.json');
    });

    document.getElementById('btn-exp-cat-custom')?.addEventListener('click', async () => {
      const customExercises = await this.ctx.exerciseRepo.getCustomExercisesByProfile(profile.id);
      const exp = CatalogService.exportFullCatalog(customExercises, { onlyCustom: true });
      downloadJsonFile(exp, 'treine-me-exercicios-personalizados.json');
    });

    document.getElementById('btn-exp-contract')?.addEventListener('click', async () => {
      const resp = await fetch('schemas/workout-plan.schema.json');
      const schema = resp.ok ? await resp.json() : {};
      downloadJsonFile({
        exportedAt: new Date().toISOString(),
        validMuscles: CatalogService.getValidMuscles(),
        validLoadModes: PromptGenerator.getValidLoadModes(),
        validEquipments: CatalogService.getValidEquipments(),
        validMovementPatterns: CatalogService.getValidMovementPatterns(),
        workoutPlanSchema: schema
      }, 'treine-me-contrato-ficha.json');
    });

    document.getElementById('btn-create-backup')?.addEventListener('click', async () => {
      const usePass = confirm('Deseja proteger este backup com uma senha criptográfica (AES-GCM)?');
      let password = null;
      if (usePass) {
        password = prompt('Digite uma senha forte para criptografar seu backup:');
        if (!password) return alert('Operação cancelada: nenhuma senha informada.');
      }

      const backupObj = await BackupService.createBackup(profile.id, true, password);
      const jsonStr = JSON.stringify(backupObj, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `treine-me-backup-${profile.displayName.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById('btn-restore-backup')?.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const text = await file.text();
        await this.processBackupRestore(text);
      };
      input.click();
    });

    document.getElementById('btn-delete-profile')?.addEventListener('click', async () => {
      if (confirm(`Tem certeza absoluta que deseja excluir o perfil "${profile.displayName}" e TODOS os seus treinos e fotos? Esta ação não pode ser desfeita.`)) {
        await this.ctx.profileRepo.deleteProfileCascade(profile.id);
        const remaining = await this.ctx.profileRepo.listActiveProfiles();
        if (remaining.length > 0) {
          await this.ctx.settingsRepo.setActiveProfileId(remaining[0].id);
          this.ctx.activeProfile = remaining[0];
          this.ctx.updateHeaderProfileName();
          this.navigateTo('dashboard');
        } else {
          await this.ctx.settingsRepo.setActiveProfileId(null);
          this.ctx.activeProfile = null;
          this.navigateTo('onboarding');
        }
      }
    });
  }

  // Modal para Importar Atualização de Treino (training-update ou workout-plan JSON)
  showImportUpdateModal(profile, activePlan) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <h2 class="card-title">Importar Atualização de Treino</h2>
        <button id="btn-upd-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>
      <p class="text-xs text-secondary mb-3">Cole um JSON do tipo <code>training-update</code> ou <code>workout-plan</code>. Uma nova versão da ficha será criada preservando as anteriores.</p>
      <textarea id="input-update-json" class="input-field mb-3" rows="8" placeholder="Cole o JSON aqui..." style="font-family:monospace; font-size:12px;"></textarea>
      <div class="flex gap-2">
        <button id="btn-upd-cancel" class="btn btn-secondary flex-1">Cancelar</button>
        <button id="btn-upd-apply" class="btn btn-primary flex-1">Validar e Aplicar</button>
      </div>
    `;

    modal.classList.add('active');
    const close = () => modal.classList.remove('active');
    document.getElementById('btn-upd-close')?.addEventListener('click', close);
    document.getElementById('btn-upd-cancel')?.addEventListener('click', close);

    document.getElementById('btn-upd-apply')?.addEventListener('click', async () => {
      const raw = document.getElementById('input-update-json').value.trim();
      if (!raw) return alert('Cole o JSON antes de aplicar.');
      const res = ImportExportService.detectAndValidateJson(raw);
      if (!res.valid) return alert(`JSON inválido:\n${res.errors.join('\n')}`);

      try {
        if (res.type === 'training-update') {
          if (!activePlan && !res.data.changes?.newWorkoutPlan) {
            return alert('Não há ficha ativa para aplicar alterações incrementais.');
          }
          const catalog = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
          const catalogMap = new Map(catalog.map((e) => [e.id, e]));
          const nextPlan = ImportExportService.applyTrainingUpdateToPlan(activePlan, res.data, catalogMap);
          await this.ctx.planRepo.savePlan(profile.id, nextPlan, {
            origin: PLAN_CHANGE_ORIGINS.IMPORTED_UPDATE,
            reason: res.data.justification || 'Atualização importada via JSON'
          });
          close();
          alert('Atualização aplicada com sucesso! Nova versão da ficha criada.');
          this.navigateTo('workout');
        } else if (res.type === 'workout-plan') {
          await this.ctx.planRepo.savePlan(profile.id, res.data, {
            origin: PLAN_CHANGE_ORIGINS.IMPORTED_UPDATE,
            reason: 'Ficha importada via Meu Personal'
          });
          close();
          alert(`Ficha "${res.data.name}" importada com sucesso!`);
          this.navigateTo('workout');
        } else {
          alert(`Tipo "${res.type}" não aplicável nesta área.`);
        }
      } catch (err) {
        alert(`Erro ao aplicar atualização: ${err.message}`);
      }
    });
  }

  // Modal para Exibir Relatório Semanal
  showReportModal(report) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <h2 class="card-title mb-2">Relatório Semanal Gerado</h2>
      <p class="text-xs text-secondary mb-3">Pronto para envio ao seu personal trainer ou assistente de IA.</p>
      <textarea class="input-field mb-3" rows="12" style="font-family:monospace; font-size:12px;" readonly>${report.markdown}</textarea>
      <div class="flex gap-2">
        <button id="btn-modal-close" class="btn btn-secondary flex-1">Fechar</button>
        <button id="btn-modal-copy-report" class="btn btn-primary flex-1">
          ${renderIcon('copy', 16)} Copiar Texto
        </button>
      </div>
    `;

    modal.classList.add('active');

    document.getElementById('btn-modal-close')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('btn-modal-copy-report')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(report.markdown);
      alert('Relatório copiado para a área de transferência!');
      modal.classList.remove('active');
    });
  }

  // Processa Importação de Pacote de Personalização
  async processPersonalizationPackageImport(jsonText) {
    const validation = ImportExportService.detectAndValidateJson(jsonText);
    if (!validation.valid) {
      return alert(`Erro de validação:\n${validation.errors.join('\n')}`);
    }

    const pkg = validation.data;
    if (pkg.type !== 'personalization-package') {
      return alert('O arquivo informado não é um Pacote de Personalização (personalization-package).');
    }

    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <h2 class="card-title mb-2">Prévia do Pacote de Personalização</h2>
      <div class="card card-secondary mb-3">
        <p class="text-sm"><strong>Nome:</strong> ${pkg.profile?.displayName || 'Novo Atleta'}</p>
        <p class="text-sm"><strong>Objetivo:</strong> ${pkg.objectives?.primary || 'Hipertrofia'}</p>
        <p class="text-sm"><strong>Ficha:</strong> ${pkg.workoutPlan?.name || 'Ficha Inclusa'}</p>
        <p class="text-sm"><strong>Dias:</strong> ${pkg.workoutPlan?.days?.length || 0} sessões programadas</p>
      </div>
      <div class="flex gap-2">
        <button id="btn-cancel-import-pkg" class="btn btn-secondary flex-1">Cancelar</button>
        <button id="btn-confirm-import-pkg" class="btn btn-primary flex-1">Confirmar e Criar</button>
      </div>
    `;

    modal.classList.add('active');

    document.getElementById('btn-cancel-import-pkg')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('btn-confirm-import-pkg')?.addEventListener('click', async () => {
      // Cria perfil a partir do pacote
      const prof = await this.ctx.profileRepo.createProfile({
        displayName: pkg.profile?.displayName || 'Atleta Treine-me',
        age: pkg.profile?.age || null,
        heightCm: pkg.profile?.heightCm || null,
        weightKg: pkg.profile?.weightKg || null,
        experienceLevel: pkg.profile?.experienceLevel || null,
        weeklyFrequency: pkg.profile?.weeklyFrequency || 4
      });

      if (pkg.profile?.weightKg) {
        await this.ctx.bodyRepo.addWeight(prof.id, pkg.profile.weightKg);
      }

      if (pkg.assessment) {
        await this.ctx.assessmentRepo.saveAssessment(prof.id, {
          ...pkg.assessment,
          primaryObjectives: [pkg.objectives?.primary || 'Hipertrofia'],
          userObjectivesDescription: pkg.objectives?.originalDescription || ''
        });
      }

      if (pkg.strategy) {
        await this.ctx.strategyRepo.saveStrategy(prof.id, pkg.strategy);
      }

      if (pkg.workoutPlan) {
        await this.ctx.planRepo.savePlan(prof.id, pkg.workoutPlan, {
          origin: PLAN_CHANGE_ORIGINS.AI_IMPORT,
          reason: `Importado via ${pkg.source?.name || 'IA Externa'}`
        });
      }

      await this.ctx.settingsRepo.setActiveProfileId(prof.id);
      this.ctx.activeProfile = prof;
      this.ctx.updateHeaderProfileName();
      modal.classList.remove('active');
      this.navigateTo('dashboard');
    });
  }

  // Processa Restauração de Backup
  async processBackupRestore(jsonText) {
    try {
      const backupObj = JSON.parse(jsonText);
      let password = null;
      if (backupObj.encrypted) {
        password = prompt('Este arquivo de backup é protegido por senha. Digite a senha:');
        if (!password) return alert('Restauração cancelada: senha não fornecida.');
      }

      const res = await BackupService.restoreBackup(backupObj, password);
      alert(`Backup restaurado com sucesso! (${res.recordsCount} registros recuperados)`);
      const profiles = await this.ctx.profileRepo.listActiveProfiles();
      if (profiles.length > 0) {
        await this.ctx.settingsRepo.setActiveProfileId(profiles[0].id);
        this.ctx.activeProfile = profiles[0];
        this.ctx.updateHeaderProfileName();
        this.navigateTo('dashboard');
      }
    } catch (err) {
      alert(`Falha na restauração do backup: ${err.message}`);
    }
  }

  // Importa arquivo de ficha (.json, .xlsx, .csv)
  async handlePlanFileImport(file, profileId) {
    const ext = file.name.split('.').pop().toLowerCase();
    try {
      let planObj = null;

      if (ext === 'json') {
        const text = await file.text();
        const res = ImportExportService.detectAndValidateJson(text);
        if (!res.valid) throw new Error(res.errors.join('; '));
        planObj = res.data;
      } else if (ext === 'csv') {
        const text = await file.text();
        const res = ImportExportService.parseWorkoutPlanCsv(text, file.name.replace('.csv', ''));
        if (res.errors.length > 0) throw new Error(res.errors.join('; '));
        planObj = res.plan;
      } else if (ext === 'xlsx' || ext === 'xls') {
        if (!window.XLSX) throw new Error('Biblioteca XLSX não carregada.');
        const buffer = await file.arrayBuffer();
        const workbook = window.XLSX.read(buffer, { type: 'array' });
        const res = ImportExportService.parseWorkoutPlanExcel(workbook);
        if (res.errors.length > 0) throw new Error(res.errors.join('; '));
        planObj = res.plan;
      }

      if (planObj) {
        await this.ctx.planRepo.savePlan(profileId, planObj, {
          origin: PLAN_CHANGE_ORIGINS.IMPORTED_UPDATE,
          reason: `Importado do arquivo ${file.name}`
        });
        alert(`Ficha "${planObj.name}" importada com sucesso!`);
        this.navigateTo('workout');
      }
    } catch (err) {
      alert(`Erro na importação da ficha: ${err.message}`);
    }
  }
}
