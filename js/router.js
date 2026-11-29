import { renderIcon } from './components/icons.js';
import { MuscleMap } from './components/MuscleMap.js';
import { ProgressionEngine } from './services/ProgressionEngine.js';
import { PromptGenerator } from './services/PromptGenerator.js';
import { WeeklyReportService } from './services/WeeklyReportService.js';
import { ImportExportService } from './services/ImportExportService.js';
import { BackupService } from './services/BackupService.js';

export class AppRouter {
  constructor(appContext) {
    this.ctx = appContext;
    this.currentView = 'dashboard';
    this.workoutDisplayMode = 'all'; // 'all' | 'single'
    this.singleExerciseIndex = 0;
    this.lastIndicatorLeft = null;
    this.bounceTimer = null;
    this.collapsedExercises = new Set(); // IDs dos exercícios encolhidos na sessão de treino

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

    // Atualiza botões da navegação inferior
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.nav === viewName);
    });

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
      this.updateLiquidIndicator(viewName);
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
          <!-- OPÇÃO 1: CONFIGURAR COM IA EXTERNA (RECOMENDADA) -->
          <div class="card card-secondary" style="border: 1px solid var(--primary);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-primary">Recomendado</span>
              ${renderIcon('bot', 20, 'text-primary')}
            </div>
            <h2 class="card-title mb-1">Configurar com Inteligência Artificial</h2>
            <p class="text-secondary text-sm mb-4">
              Converse com o ChatGPT em linguagem livre. Ele entenderá suas metas e gerará um pacote completo com perfil, estratégia e ficha.
            </p>
            <div class="flex flex-col gap-2">
              <button id="btn-copy-ai-prompt" class="btn btn-primary btn-block">
                ${renderIcon('copy', 16)} Copiar Prompt para ChatGPT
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

          <!-- OPÇÃO 2: CONFIGURAÇÃO MANUAL -->
          <div class="card">
            <div class="flex items-center justify-between mb-2">
              <span class="badge">Autonomia Total</span>
              ${renderIcon('user', 20)}
            </div>
            <h2 class="card-title mb-1">Configurar Manualmente</h2>
            <p class="text-secondary text-sm mb-4">
              Preencha um questionário guiado com seu nome, metas, disponibilidade e crie ou escolha uma ficha.
            </p>
            <button id="btn-start-manual-onboarding" class="btn btn-secondary btn-block">
              Iniciar Questionário Manual
            </button>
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
      this.navigateTo('workout');
    });
  }

  // ==========================================
  // 3. WORKOUT (Treinar & Execução) (Seção 14 & 16)
  // ==========================================
  async renderWorkout(container, params = {}) {
    const profile = await this.ctx.getActiveProfile();
    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);

    // Se houver treino ativo, renderiza a tela de execução em tempo real!
    if (activeSession) {
      return this.renderActiveWorkoutSession(container, activeSession);
    }

    // Caso contrário, renderiza a lista de fichas e opções de treinar
    const plans = await this.ctx.planRepo.getAllByProfile(profile.id);
    const activePlan = plans.find((p) => p.isActive) || plans[0];

    container.innerHTML = `
      <div class="workout-plans-wrapper flex flex-col gap-4">
        <div class="card-header">
          <h1 class="card-title" style="font-size: 1.25rem;">Minhas Fichas de Treino</h1>
          <button id="btn-import-plan" class="btn btn-secondary btn-icon" title="Importar Ficha (JSON/Excel/CSV)">
            ${renderIcon('upload', 18)}
          </button>
        </div>

        ${activePlan ? `
          <div class="card card-secondary" style="border: 1px solid var(--primary);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-primary">Ficha Ativa</span>
              <span class="text-xs text-muted">Versão ${activePlan.version || 1}</span>
            </div>
            <h2 class="card-title mb-1">${activePlan.name}</h2>
            <p class="text-sm text-secondary mb-4">${activePlan.description || 'Ficha de treinamento vigente.'}</p>

            <h3 class="text-xs uppercase text-muted font-bold mb-2 tracking-wider">Dias da Ficha</h3>
            <div class="flex flex-col gap-2">
              ${(activePlan.days || []).map((day) => `
                <div class="card" style="padding: var(--spacing-3); display: flex; align-items: center; justify-content: space-between;">
                  <div>
                    <h4 class="font-bold text-sm text-main">${day.name}</h4>
                    <span class="text-xs text-secondary">${day.exercises?.length || 0} exercícios</span>
                  </div>
                  <button class="btn btn-primary btn-sm btn-start-day" data-day-id="${day.id}">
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
            <p class="empty-state-desc">Crie sua primeira ficha de treino ou importe modelos pré-configurados.</p>
            <button id="btn-load-generic-plan" class="btn btn-primary">
              Carregar Modelo Upper/Lower
            </button>
          </div>
        `}

        <div class="flex gap-2">
          <button id="btn-create-custom-plan" class="btn btn-secondary flex-1">
            ${renderIcon('plus', 16)} Nova Ficha
          </button>
          <input type="file" id="plan-file-input" accept=".json,.xlsx,.csv" style="display:none;">
          <button id="btn-file-import-plan" class="btn btn-secondary flex-1">
            ${renderIcon('upload', 16)} Importar Arquivo
          </button>
        </div>
      </div>
    `;

    // Eventos de Início de Treino por Dia
    document.querySelectorAll('.btn-start-day').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const dayId = e.currentTarget.dataset.dayId;
        const targetDay = activePlan.days.find((d) => d.id === dayId);
        if (targetDay) {
          await this.ctx.sessionRepo.startSession(profile.id, activePlan, targetDay);
          this.navigateTo('workout');
        }
      });
    });

    document.getElementById('btn-load-generic-plan')?.addEventListener('click', async () => {
      const genericPlan = await (await fetch('data/generic-plans/upper-lower-4x.json')).json();
      await this.ctx.planRepo.savePlan(profile.id, genericPlan);
      this.navigateTo('workout');
    });

    document.getElementById('btn-file-import-plan')?.addEventListener('click', () => {
      document.getElementById('plan-file-input').click();
    });

    document.getElementById('plan-file-input')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      await this.handlePlanFileImport(file, profile.id);
    });
  }

  // Tela de Execução Ativa do Treino (Em Tempo Real)
  renderActiveWorkoutSession(container, session) {
    const exercises = session.exercises || [];
    const isSingleMode = this.workoutDisplayMode === 'single';
    const displayedExercises = isSingleMode ? [exercises[this.singleExerciseIndex] || exercises[0]] : exercises;

    container.innerHTML = `
      <div class="active-workout-wrapper flex flex-col gap-4">
        <!-- Topo da Sessão -->
        <div class="card card-secondary" style="border-left: 4px solid var(--primary);">
          <div class="flex items-center justify-between mb-1">
            <span class="badge badge-primary">Treino em Andamento</span>
            <div class="flex items-center gap-1">
              <button id="btn-toggle-display-mode" class="btn btn-secondary" style="min-height:32px; font-size:12px; padding:0 8px;">
                ${isSingleMode ? 'Modo: 1 Exercício' : 'Modo: Todos'}
              </button>
            </div>
          </div>
          <h1 class="card-title" style="font-size:1.25rem;">${session.dayName}</h1>
          <span class="text-xs text-muted">Ficha: ${session.planName}</span>
        </div>

        <!-- Seletor de Exercício no Modo Single -->
        ${isSingleMode ? `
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
            const completedSets = (ex.sets || []).filter((s) => s.completed);
            const totalSets = ex.sets?.length || 0;
            const maxWeight = Math.max(0, ...(ex.sets || []).map((s) => Number(s.weight) || 0));
            const isCollapsed = this.collapsedExercises.has(ex.exerciseId);
            const progression = ProgressionEngine.evaluateProgress(ex.prescription, completedSets, ex.loadMode);

            if (isCollapsed) {
              return `
                <div class="card workout-exercise-card collapsed" data-exercise-id="${ex.exerciseId}">
                  <div class="collapsed-exercise-body">
                    <div class="flex items-center gap-3 btn-reopen-header flex-1" data-exercise-id="${ex.exerciseId}" style="cursor:pointer;" title="Toque para reabrir e editar">
                      <span class="text-primary flex items-center">
                        ${renderIcon('checkCircle', 24, 'text-primary')}
                      </span>
                      <div>
                        <h3 class="font-bold text-sm text-main" style="line-height:1.2;">${ex.exerciseName}</h3>
                        <span class="text-xs text-secondary">
                          ${completedSets.length}/${totalSets} séries concluídas ${maxWeight > 0 ? `• Carga máx: ${maxWeight} kg` : ''}
                        </span>
                      </div>
                    </div>
                    <button class="btn btn-secondary btn-sm btn-reopen-exercise" data-exercise-id="${ex.exerciseId}" style="min-height:36px; padding:0 12px; font-size:12px;">
                      ${renderIcon('edit', 14)} Editar
                    </button>
                  </div>
                </div>
              `;
            }

            return `
              <div class="card workout-exercise-card" data-exercise-id="${ex.exerciseId}">
                <div class="card-header exercise-header-clickable" data-exercise-id="${ex.exerciseId}" title="Toque para encolher">
                  <div>
                    <h2 class="card-title text-main">${ex.exerciseName}</h2>
                    <span class="text-xs text-secondary">
                      Meta: ${ex.prescription?.sets || 3}x ${ex.prescription?.repsMin || 8}-${ex.prescription?.repsMax || 12} reps • Descanso: ${ex.prescription?.restSeconds || 90}s
                    </span>
                  </div>
                  <span class="text-muted" style="display:flex;align-items:center;" title="Encolher exercício">
                    ${renderIcon('chevronUp', 20)}
                  </span>
                </div>

                ${progression.action !== 'maintain' ? `
                  <div class="mb-3 p-2 rounded text-xs ${progression.action === 'increase' ? 'badge-primary' : (progression.action === 'pain_warning' ? 'badge-danger' : 'badge-warning')}" style="display:block;">
                    <strong>Sugestão Treine-me:</strong> ${progression.explanation}
                  </div>
                ` : ''}

                <!-- Tabela de Séries (Otimizada sem overflow) -->
                <div class="sets-table mb-3">
                  <div class="set-row text-xs text-muted font-bold" style="border-bottom: 1px solid var(--border); padding-bottom: 4px;">
                    <span class="text-center">#</span>
                    <span class="text-center">KG</span>
                    <span class="text-center">REPS</span>
                    <span class="text-center">RIR</span>
                    <span class="text-center">OK</span>
                  </div>

                  ${(ex.sets || []).map((set) => `
                    <div class="set-row ${set.completed ? 'completed' : ''}" data-set-id="${set.id}">
                      <span class="text-sm font-bold text-secondary text-center">${set.setNumber}</span>
                      <input type="number" step="0.5" class="input-workout input-weight" value="${set.weight !== null ? set.weight : ''}" placeholder="kg" inputmode="decimal">
                      <input type="number" class="input-workout input-reps" value="${set.reps !== null ? set.reps : ''}" placeholder="reps" inputmode="numeric">
                      <input type="number" step="0.5" class="input-workout input-rir" value="${set.rir !== null ? set.rir : ''}" placeholder="rir" title="Repetições de Reserva" inputmode="decimal">
                      <button class="set-check-btn ${set.completed ? 'checked' : ''}" title="Concluir Série">
                        ${renderIcon('check', 20)}
                      </button>
                    </div>
                  `).join('')}
                </div>

                <div class="flex gap-2 mb-2">
                  <button class="btn btn-secondary btn-sm btn-add-set flex-1" data-exercise-id="${ex.exerciseId}">
                    ${renderIcon('plus', 14)} Série
                  </button>
                  <button class="btn btn-secondary btn-sm btn-report-pain flex-1" data-exercise-id="${ex.exerciseId}">
                    ${renderIcon('alertTriangle', 14)} Relatar Dor
                  </button>
                </div>

                <!-- Botão: Concluir Etapa e Minimizar Automático -->
                <button class="btn btn-complete-exercise" data-exercise-id="${ex.exerciseId}">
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
        const exerciseId = card.dataset.exerciseId;
        const setId = row.dataset.setId;

        const weight = parseFloat(row.querySelector('.input-weight').value) || null;
        const reps = parseInt(row.querySelector('.input-reps').value, 10) || null;
        const rir = parseFloat(row.querySelector('.input-rir').value) || null;

        const isCurrentlyCompleted = btn.classList.contains('checked');
        const newCompleted = !isCurrentlyCompleted;

        const updated = await this.ctx.sessionRepo.updateSet(session.profileId, session.id, exerciseId, setId, {
          weight,
          reps,
          rir,
          completed: newCompleted
        });

        // Se marcou como concluído, aciona o cronômetro inteligente com o descanso recomendado!
        if (newCompleted) {
          const ex = session.exercises.find((item) => item.exerciseId === exerciseId);
          const restSeconds = ex?.prescription?.restSeconds || 90;
          this.ctx.restTimer.start(restSeconds);

          // Se todas as séries da etapa forem concluídas, minimiza o exercício automaticamente!
          const exUpdated = updated.exercises.find((item) => item.exerciseId === exerciseId);
          const allSetsCompleted = exUpdated?.sets?.length > 0 && exUpdated.sets.every((s) => s.completed);
          if (allSetsCompleted) {
            this.collapsedExercises.add(exerciseId);
          }
        }

        this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Concluir Exercício e Encolher (Accordion Inteligente)
    container.querySelectorAll('.btn-complete-exercise').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const exerciseId = e.currentTarget.dataset.exerciseId;
        const card = container.querySelector(`.workout-exercise-card[data-exercise-id="${exerciseId}"]`);
        const ex = session.exercises.find((item) => item.exerciseId === exerciseId);

        if (card && ex) {
          // Salva os valores de cada linha de série aberta antes de encolher
          const rows = card.querySelectorAll('.set-row');
          for (const row of rows) {
            const setId = row.dataset.setId;
            const weight = parseFloat(row.querySelector('.input-weight').value) || null;
            const reps = parseInt(row.querySelector('.input-reps').value, 10) || null;
            const rir = parseFloat(row.querySelector('.input-rir').value) || null;
            const isCompleted = row.querySelector('.set-check-btn').classList.contains('checked');

            // Se digitou carga ou reps mas não tinha clicado no check individual, marca como concluído
            const finalCompleted = isCompleted || (weight !== null || reps !== null);

            await this.ctx.sessionRepo.updateSet(session.profileId, session.id, exerciseId, setId, {
              weight,
              reps,
              rir,
              completed: finalCompleted
            });
          }

          // Encolhe o exercício
          this.collapsedExercises.add(exerciseId);

          const updatedSession = await this.ctx.sessionRepo.getById(session.id);
          this.renderActiveWorkoutSession(container, updatedSession);
        }
      });
    });

    // Reabrir Exercício Encolhido para Editar
    container.querySelectorAll('.btn-reopen-exercise, .btn-reopen-header').forEach((el) => {
      el.addEventListener('click', (e) => {
        const exerciseId = e.currentTarget.dataset.exerciseId;
        this.collapsedExercises.delete(exerciseId);
        this.renderActiveWorkoutSession(container, session);
      });
    });

    // Toque no Cabeçalho do Exercício Aberto para Encolher
    container.querySelectorAll('.exercise-header-clickable').forEach((el) => {
      el.addEventListener('click', (e) => {
        const exerciseId = e.currentTarget.dataset.exerciseId;
        this.collapsedExercises.add(exerciseId);
        this.renderActiveWorkoutSession(container, session);
      });
    });

    // Adicionar Série Extra
    container.querySelectorAll('.btn-add-set').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const exerciseId = e.currentTarget.dataset.exerciseId;
        const updated = await this.ctx.sessionRepo.addExtraSet(session.profileId, session.id, exerciseId);
        this.renderActiveWorkoutSession(container, updated);
      });
    });

    // Relatar Dor / Desconforto
    container.querySelectorAll('.btn-report-pain').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const exerciseId = e.currentTarget.dataset.exerciseId;
        const painDesc = prompt('Descreva o desconforto sentido (ex: pontada no joelho, queimação na lombar):');
        if (painDesc) {
          const ex = session.exercises.find((i) => i.exerciseId === exerciseId);
          if (ex && ex.sets.length > 0) {
            const lastSet = ex.sets[ex.sets.length - 1];
            await this.ctx.sessionRepo.updateSet(session.profileId, session.id, exerciseId, lastSet.id, {
              painReported: painDesc
            });
            alert('Desconforto registrado. O motor de progressão ajustará as recomendações para sua segurança.');
            this.renderActiveWorkoutSession(container, session);
          }
        }
      });
    });

    // Finalizar Treino Integral com Avaliação Pós-Treino
    document.getElementById('btn-finish-workout')?.addEventListener('click', () => {
      this.showPostWorkoutModal(session, false);
    });

    document.getElementById('btn-finish-partial')?.addEventListener('click', () => {
      this.showPostWorkoutModal(session, true);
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
                    <span class="text-xs text-muted font-bold">${s.date}</span>
                    <span class="badge ${s.status === 'completed' ? 'badge-success' : 'badge-warning'}">
                      ${s.status === 'completed' ? 'Concluído' : 'Parcial'}
                    </span>
                  </div>
                  <h2 class="card-title text-main mb-1">${s.dayName}</h2>
                  <p class="text-xs text-secondary mb-2">
                    ${durationMin} min • ${setsCompleted} séries realizadas em ${s.exercises?.length || 0} exercícios
                  </p>
                  ${s.postWorkoutEvaluation?.notes ? `
                    <p class="text-xs text-muted" style="font-style: italic;">"${s.postWorkoutEvaluation.notes}"</p>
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

        <!-- ÁREA CENTRAL: MEU PERSONAL (Integração com ChatGPT) -->
        <div class="card" style="border: 1px solid var(--primary);">
          <div class="flex items-center justify-between mb-2">
            <h2 class="card-title text-primary">Meu Personal (IA Externa)</h2>
            ${renderIcon('bot', 20, 'text-primary')}
          </div>
          <p class="text-xs text-secondary mb-4">
            Integre suas informações diretamente com o ChatGPT sem APIs pagas e sem envio automático de dados.
          </p>

          <div class="flex flex-col gap-2">
            <button id="btn-export-weekly-report" class="btn btn-primary btn-block">
              ${renderIcon('download', 16)} Exportar Relatório Semanal
            </button>
            <button id="btn-copy-review-prompt" class="btn btn-secondary btn-block">
              ${renderIcon('copy', 16)} Copiar Prompt de Análise Semanal
            </button>
            <button id="btn-import-personal-update" class="btn btn-secondary btn-block">
              ${renderIcon('upload', 16)} Importar Atualização de Treino (JSON)
            </button>
          </div>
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

    document.getElementById('btn-export-weekly-report')?.addEventListener('click', async () => {
      const now = new Date();
      const periodEnd = now.toISOString().split('T')[0];
      const startObj = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const periodStart = startObj.toISOString().split('T')[0];

      const sessions = await this.ctx.sessionRepo.getSessionHistory(profile.id);
      const recentSessions = sessions.filter((s) => s.date >= periodStart && s.date <= periodEnd);
      const weights = await this.ctx.bodyRepo.getWeightHistory(profile.id);

      const report = WeeklyReportService.generateReport({
        profile,
        currentAssessment,
        activeStrategy,
        activePlan,
        sessionsInPeriod: recentSessions,
        weightHistory: weights,
        periodStart,
        periodEnd
      });

      // Abre modal com o relatório em Markdown e opção de cópia imediata
      this.showReportModal(report);
    });

    document.getElementById('btn-copy-review-prompt')?.addEventListener('click', async () => {
      const now = new Date();
      const periodEnd = now.toISOString().split('T')[0];
      const startObj = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const periodStart = startObj.toISOString().split('T')[0];

      const sessions = await this.ctx.sessionRepo.getSessionHistory(profile.id);
      const recentSessions = sessions.filter((s) => s.date >= periodStart && s.date <= periodEnd);
      const weights = await this.ctx.bodyRepo.getWeightHistory(profile.id);

      const report = WeeklyReportService.generateReport({
        profile,
        currentAssessment,
        activeStrategy,
        activePlan,
        sessionsInPeriod: recentSessions,
        weightHistory: weights,
        periodStart,
        periodEnd
      });

      const fullPrompt = PromptGenerator.generateWeeklyReviewPrompt(report.markdown);
      await navigator.clipboard.writeText(fullPrompt);
      alert('Prompt e Relatório Semanal copiados! Abra o ChatGPT e cole para receber sua análise.');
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
        await this.ctx.planRepo.savePlan(prof.id, pkg.workoutPlan);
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
        await this.ctx.planRepo.savePlan(profileId, planObj);
        alert(`Ficha "${planObj.name}" importada com sucesso!`);
        this.navigateTo('workout');
      }
    } catch (err) {
      alert(`Erro na importação da ficha: ${err.message}`);
    }
  }
}
