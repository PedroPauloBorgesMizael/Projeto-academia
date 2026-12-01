import { renderIcon } from '../components/icons.js';
import {
  CatalogService,
  MUSCLE_LABELS,
  EQUIPMENT_LABELS,
  MOVEMENT_PATTERN_LABELS,
  LOAD_MODE_LABELS,
  DIFFICULTY_LABELS
} from '../services/CatalogService.js';
import { AlternativeExerciseService } from '../services/AlternativeExerciseService.js';
import { ExerciseHistoryService } from '../services/ExerciseHistoryService.js';
import { ImportExportService } from '../services/ImportExportService.js';
import { PLAN_CHANGE_ORIGINS } from '../repositories/PlanRepository.js';

const esc = (v) => ImportExportService.sanitizeHtml(String(v ?? ''));

export class LibraryView {
  constructor(ctx, router) {
    this.ctx = ctx;
    this.router = router;
    this.filters = {
      query: '',
      muscle: '',
      equipment: '',
      movementPattern: '',
      onlyFavorites: false,
      onlyCustom: false
    };
    this.visibleLimit = 40;
  }

  async render(container, params = {}) {
    const profile = await this.ctx.getActiveProfile();
    if (!profile) return;

    const allExercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
    const prefMap = await this.ctx.preferenceRepo.getAllPreferencesMap(profile.id);
    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);
    const filtered = CatalogService.filterExercises(allExercises, this.filters, prefMap);
    const shown = filtered.slice(0, this.visibleLimit);
    const customCount = allExercises.filter((e) => e.isCustom).length;
    const favCount = Array.from(prefMap.values()).filter((p) => p.isFavorite).length;

    container.innerHTML = `
      <div class="library-wrapper flex flex-col gap-3">
        <div class="card-header" style="margin-bottom: 0;">
          <div>
            <h1 class="card-title" style="font-size: 1.25rem;">Biblioteca de Exercícios</h1>
            <span class="text-xs text-secondary">${allExercises.length} exercícios disponíveis offline (${customCount} personalizados)</span>
          </div>
          <button id="btn-lib-new-custom" class="btn btn-primary btn-sm">
            ${renderIcon('plus', 15)} Personalizado
          </button>
        </div>

        <!-- Barra de Pesquisa e Filtros -->
        <div class="card flex flex-col gap-3">
          <div style="position:relative;">
            <input
              type="search"
              id="lib-search-input"
              class="input-field"
              value="${esc(this.filters.query)}"
              placeholder="Buscar por nome, sinônimo ou músculo (ex: supino, squat, halter)..."
              autocomplete="off"
            >
          </div>

          <div class="grid-3">
            <select id="lib-filter-muscle" class="input-field" style="min-height:40px; padding:6px 8px; font-size:13px;" aria-label="Filtrar por músculo">
              <option value="">Todos os músculos</option>
              ${Object.entries(MUSCLE_LABELS).map(([id, label]) => `
                <option value="${id}" ${this.filters.muscle === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>

            <select id="lib-filter-equipment" class="input-field" style="min-height:40px; padding:6px 8px; font-size:13px;" aria-label="Filtrar por equipamento">
              <option value="">Equipamentos</option>
              ${CatalogService.getValidEquipments().map((id) => `
                <option value="${id}" ${this.filters.equipment === id ? 'selected' : ''}>${esc(EQUIPMENT_LABELS[id] || id)}</option>
              `).join('')}
            </select>

            <select id="lib-filter-pattern" class="input-field" style="min-height:40px; padding:6px 8px; font-size:13px;" aria-label="Filtrar por padrão de movimento">
              <option value="">Padrões</option>
              ${Object.entries(MOVEMENT_PATTERN_LABELS).map(([id, label]) => `
                <option value="${id}" ${this.filters.movementPattern === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>
          </div>

          <div class="chip-row">
            <button type="button" id="lib-chip-favorites" class="chip ${this.filters.onlyFavorites ? 'active' : ''}">
              ${renderIcon(this.filters.onlyFavorites ? 'starFilled' : 'star', 13)} Favoritos (${favCount})
            </button>
            <button type="button" id="lib-chip-custom" class="chip ${this.filters.onlyCustom ? 'active' : ''}">
              ${renderIcon('user', 13)} Meus Personalizados (${customCount})
            </button>
            ${(this.filters.query || this.filters.muscle || this.filters.equipment || this.filters.movementPattern || this.filters.onlyFavorites || this.filters.onlyCustom) ? `
              <button type="button" id="lib-chip-clear" class="chip">
                ${renderIcon('x', 13)} Limpar Filtros
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Contagem de resultados -->
        <div class="flex items-center justify-between">
          <span class="text-xs text-muted font-bold uppercase tracking-wider">
            Mostrando ${shown.length} de ${filtered.length} resultado(s)
          </span>
          ${activeSession ? `
            <span class="badge badge-warning">Sessão ativa: ${esc(activeSession.dayName)}</span>
          ` : ''}
        </div>

        <!-- Lista de Exercícios -->
        ${shown.length > 0 ? `
          <div class="flex flex-col gap-2" id="lib-exercise-list">
            ${shown.map((ex) => {
              const pref = prefMap.get(ex.id);
              const isFav = Boolean(pref?.isFavorite);
              return `
                <div class="exercise-list-item" data-exercise-id="${esc(ex.id)}">
                  <img src="${esc(ex.image || 'assets/exercises/placeholder.svg')}" alt="${esc(ex.name)}" class="exercise-thumb" loading="lazy">
                  <div class="flex-1" style="min-width:0;">
                    <div class="flex items-center gap-1 flex-wrap">
                      <span class="font-bold text-sm text-main">${esc(ex.name)}</span>
                      ${ex.isCustom ? '<span class="badge badge-primary" style="font-size:10px;">Meu</span>' : ''}
                    </div>
                    <div class="text-xs text-secondary mt-1">
                      ${esc(CatalogService.getMuscleLabel(ex.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(ex.equipment))}
                    </div>
                    <div class="text-xs text-muted">
                      ${esc(CatalogService.getMovementPatternLabel(ex.movementPattern))}${ex.isUnilateral ? ' • Unilateral' : ''}
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-icon btn-lib-toggle-fav" data-exercise-id="${esc(ex.id)}" title="${isFav ? 'Remover dos favoritos' : 'Favoritar'}" style="width:38px;height:38px;min-width:38px;min-height:38px;">
                    ${renderIcon(isFav ? 'starFilled' : 'star', 16, isFav ? 'text-primary' : 'text-secondary')}
                  </button>
                </div>
              `;
            }).join('')}
          </div>

          ${filtered.length > shown.length ? `
            <button id="btn-lib-load-more" class="btn btn-secondary btn-block">
              Carregar mais exercícios (${filtered.length - shown.length} restantes)
            </button>
          ` : ''}
        ` : `
          <div class="empty-state card">
            ${renderIcon('search', 36, 'empty-state-icon')}
            <div class="empty-state-title">Nenhum exercício encontrado</div>
            <p class="empty-state-desc">Tente ajustar os filtros ou cadastre um exercício personalizado para o seu perfil.</p>
            <button id="btn-lib-empty-custom" class="btn btn-primary">
              ${renderIcon('plus', 16)} Cadastrar Exercício Personalizado
            </button>
          </div>
        `}
      </div>
    `;

    this._bindEvents(container, profile, allExercises, prefMap, activeSession);

    if (params.openExerciseId) {
      const target = allExercises.find((e) => e.id === params.openExerciseId);
      if (target) {
        await this.showExerciseDetailModal(target, container);
      }
    }
  }

  _bindEvents(container, profile, allExercises, prefMap, activeSession) {
    const searchInput = document.getElementById('lib-search-input');
    searchInput?.addEventListener('input', (e) => {
      this.filters.query = e.target.value;
      this.visibleLimit = 40;
      const cursorPos = e.target.selectionStart;
      this.render(container).then(() => {
        const refreshed = document.getElementById('lib-search-input');
        if (refreshed) {
          refreshed.focus();
          refreshed.setSelectionRange(cursorPos, cursorPos);
        }
      });
    });

    document.getElementById('lib-filter-muscle')?.addEventListener('change', (e) => {
      this.filters.muscle = e.target.value;
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('lib-filter-equipment')?.addEventListener('change', (e) => {
      this.filters.equipment = e.target.value;
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('lib-filter-pattern')?.addEventListener('change', (e) => {
      this.filters.movementPattern = e.target.value;
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('lib-chip-favorites')?.addEventListener('click', () => {
      this.filters.onlyFavorites = !this.filters.onlyFavorites;
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('lib-chip-custom')?.addEventListener('click', () => {
      this.filters.onlyCustom = !this.filters.onlyCustom;
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('lib-chip-clear')?.addEventListener('click', () => {
      this.filters = { query: '', muscle: '', equipment: '', movementPattern: '', onlyFavorites: false, onlyCustom: false };
      this.visibleLimit = 40;
      this.render(container);
    });

    document.getElementById('btn-lib-load-more')?.addEventListener('click', () => {
      this.visibleLimit += 50;
      this.render(container);
    });

    document.getElementById('btn-lib-new-custom')?.addEventListener('click', () => {
      this.showCustomExerciseModal(container, null);
    });
    document.getElementById('btn-lib-empty-custom')?.addEventListener('click', () => {
      this.showCustomExerciseModal(container, null);
    });

    // Toggle favorito sem abrir o modal de detalhes
    container.querySelectorAll('.btn-lib-toggle-fav').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const exId = e.currentTarget.dataset.exerciseId;
        await this.ctx.preferenceRepo.toggleFavorite(profile.id, exId);
        this.render(container);
      });
    });

    // Clique no item abre detalhes completos
    container.querySelectorAll('.exercise-list-item').forEach((row) => {
      row.addEventListener('click', async (e) => {
        const exId = e.currentTarget.dataset.exerciseId;
        const target = allExercises.find((item) => item.id === exId);
        if (target) {
          await this.showExerciseDetailModal(target, container);
        }
      });
    });
  }

  /**
   * Modal completo de detalhes, alternativas, histórico individual e ações de adição
   */
  async showExerciseDetailModal(exercise, parentContainer) {
    const profile = await this.ctx.getActiveProfile();
    const allExercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
    const prefMap = await this.ctx.preferenceRepo.getAllPreferencesMap(profile.id);
    const pref = prefMap.get(exercise.id) || {};
    const sessions = await this.ctx.sessionRepo.getSessionHistory(profile.id);
    const prs = await this.ctx.bodyRepo.getPersonalRecords(profile.id);
    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);
    const plans = (await this.ctx.planRepo.getAllByProfile(profile.id)).filter((p) => !p.isArchived);

    const painIds = ExerciseHistoryService.getExercisesWithRecentPain(sessions);
    const history = ExerciseHistoryService.getExerciseHistory(exercise.id, sessions, prs, null, exercise, pref);
    const altResult = AlternativeExerciseService.getAlternatives(exercise, allExercises, {
      profile,
      preferencesMap: prefMap,
      painExerciseIds: painIds,
      limit: 8
    });

    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <div style="min-width:0;">
          <span class="badge ${exercise.isCustom ? 'badge-primary' : ''}" style="font-size:10px;">
            ${exercise.isCustom ? 'Personalizado do Perfil' : 'Catálogo Nativo'}
          </span>
          <h2 class="card-title mt-1">${esc(exercise.name)}</h2>
          ${exercise.alternativeNames?.length ? `
            <span class="text-xs text-muted">${esc(exercise.alternativeNames.join(' • '))}</span>
          ` : ''}
        </div>
        <button id="btn-close-ex-detail" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>

      <!-- Imagem + Metadados -->
      <div class="flex gap-3 mb-3 items-center">
        <img src="${esc(exercise.image || 'assets/exercises/placeholder.svg')}" alt="${esc(exercise.name)}" style="width:84px;height:84px;border-radius:12px;border:1px solid var(--border);background:var(--surface-secondary);flex-shrink:0;">
        <div class="flex flex-col gap-1 text-xs">
          <span><strong>Grupo principal:</strong> ${esc(CatalogService.getMuscleLabel(exercise.primaryMuscle))}</span>
          ${exercise.secondaryMuscles?.length ? `<span><strong>Secundários:</strong> ${esc(exercise.secondaryMuscles.map((m) => CatalogService.getMuscleLabel(m)).join(', '))}</span>` : ''}
          <span><strong>Equipamento:</strong> ${esc(CatalogService.getEquipmentLabel(exercise.equipment))}</span>
          <span><strong>Padrão:</strong> ${esc(CatalogService.getMovementPatternLabel(exercise.movementPattern))}</span>
          <span><strong>Carga / Registro:</strong> ${esc(CatalogService.getLoadModeLabel(exercise.loadMode))}${exercise.isUnilateral ? ' • Unilateral' : ''}</span>
          <span><strong>Nível:</strong> ${esc(CatalogService.getDifficultyLabel(exercise.difficulty))}</span>
        </div>
      </div>

      <!-- Ações Rápidas: Favoritar / Evitar / Rótulo de Aparelho -->
      <div class="flex gap-2 mb-3">
        <button id="btn-detail-fav" class="btn btn-secondary btn-sm flex-1">
          ${renderIcon(pref.isFavorite ? 'starFilled' : 'star', 14, pref.isFavorite ? 'text-primary' : '')}
          ${pref.isFavorite ? 'Favoritado' : 'Favoritar'}
        </button>
        <button id="btn-detail-avoid" class="btn ${pref.isAvoided ? 'btn-danger' : 'btn-secondary'} btn-sm flex-1">
          ${renderIcon('alertTriangle', 14)}
          ${pref.isAvoided ? 'Marcado p/ Evitar' : 'Evitar Exercício'}
        </button>
      </div>

      <!-- Instruções e Cuidados -->
      <div class="card card-secondary mb-3 p-3">
        <h3 class="text-xs uppercase text-primary font-bold mb-1">Instruções de Execução</h3>
        <p class="text-xs text-main mb-2">${esc(exercise.instructions || 'Execute com controle e amplitude confortável.')}</p>
        ${exercise.precautions ? `
          <h3 class="text-xs uppercase text-warning font-bold mb-1">Cuidados Gerais</h3>
          <p class="text-xs text-secondary">${esc(exercise.precautions)}</p>
        ` : ''}
      </div>

      <!-- Histórico Individual (estrito por exerciseId) -->
      <div class="card card-secondary mb-3 p-3">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs uppercase text-primary font-bold">Seu Histórico Neste Exercício</h3>
          <span class="text-xs text-muted">${history.totalSessions} sessão(ões)</span>
        </div>
        ${history.isFirstExecution ? `
          <p class="text-xs text-secondary">Primeira execução pendente — ainda não há séries registradas para <code>${esc(exercise.id)}</code>. Nunca copiamos cargas de outros exercícios.</p>
        ` : `
          <div class="grid-2 text-xs mb-2">
            <div><span class="text-muted block">Última execução</span><strong>${esc(history.lastSessionDate)}</strong></div>
            <div><span class="text-muted block">Última carga / marca</span><strong>${history.lastWeight !== null ? `${history.lastWeight} kg` : (history.lastDurationSeconds ? `${history.lastDurationSeconds}s` : 'Peso corporal')}${history.lastAvgReps ? ` × ${history.lastAvgReps} reps` : ''}</strong></div>
            <div><span class="text-muted block">Recorde Pessoal (PR)</span><strong>${history.personalRecord ? `${history.personalRecord.weightKg} kg × ${history.personalRecord.reps}` : '--'}</strong></div>
            <div><span class="text-muted block">Último RIR médio</span><strong>${history.lastRir !== null ? history.lastRir : '--'}</strong></div>
          </div>
          ${history.lastEquipmentLabel ? `<div class="text-xs text-muted mb-1">Aparelho registrado: <strong>${esc(history.lastEquipmentLabel)}</strong></div>` : ''}
          <div class="text-xs text-secondary">${esc(history.progression?.explanation || '')}</div>
        `}
      </div>

      <!-- Alternativas Recomendadas -->
      <div class="card card-secondary mb-3 p-3">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs uppercase text-primary font-bold">Alternativas Coerentes (${altResult.alternatives.length})</h3>
        </div>
        ${altResult.safetyNotice ? `<div class="safety-alert-box mb-2">${esc(altResult.safetyNotice)}</div>` : ''}
        ${altResult.alternatives.length > 0 ? `
          <div class="flex flex-col gap-2">
            ${altResult.alternatives.slice(0, 6).map((alt) => `
              <div class="card p-2 flex items-center justify-between btn-open-alt-detail" data-exercise-id="${esc(alt.exerciseId)}" style="cursor:pointer;">
                <div style="min-width:0;">
                  <div class="flex items-center gap-1 flex-wrap">
                    <span class="text-xs font-bold text-main">${esc(alt.exercise.name)}</span>
                    <span class="badge tier-badge-${alt.tier}" style="font-size:9px;">${esc(alt.tierLabel)}</span>
                  </div>
                  <span class="text-xs text-muted block">${esc(alt.justification)}</span>
                </div>
                ${renderIcon('chevronRight', 16, 'text-muted')}
              </div>
            `).join('')}
          </div>
        ` : `<p class="text-xs text-secondary">Nenhuma alternativa cadastrada para este padrão.</p>`}
      </div>

      <!-- Adicionar a uma Ficha ou Sessão Ativa -->
      <div class="flex flex-col gap-2">
        ${activeSession ? `
          <button id="btn-detail-add-session" class="btn btn-primary btn-block">
            ${renderIcon('plus', 16)} Adicionar à Sessão Ativa (${esc(activeSession.dayName)})
          </button>
        ` : ''}

        ${plans.length > 0 ? `
          <div class="card p-3">
            <label class="form-label text-xs">Adicionar a uma Ficha de Treino:</label>
            <div class="flex gap-2">
              <select id="detail-target-plan-day" class="input-field flex-1" style="min-height:40px; padding:6px 8px; font-size:13px;">
                ${plans.flatMap((p) => (p.days || []).map((d) => `
                  <option value="${esc(p.id)}::${esc(d.id)}">${esc(p.name)} — ${esc(d.name)}</option>
                `)).join('')}
              </select>
              <button id="btn-detail-add-plan" class="btn btn-secondary btn-sm">Adicionar</button>
            </div>
          </div>
        ` : ''}

        ${exercise.isCustom ? `
          <div class="flex gap-2 mt-2">
            <button id="btn-detail-edit-custom" class="btn btn-secondary btn-sm flex-1">
              ${renderIcon('edit', 14)} Editar Personalizado
            </button>
            <button id="btn-detail-delete-custom" class="btn btn-danger btn-sm flex-1">
              ${renderIcon('trash', 14)} Excluir
            </button>
          </div>
        ` : ''}
      </div>
    `;

    modal.classList.add('active');

    document.getElementById('btn-close-ex-detail')?.addEventListener('click', () => {
      modal.classList.remove('active');
    });

    document.getElementById('btn-detail-fav')?.addEventListener('click', async () => {
      await this.ctx.preferenceRepo.toggleFavorite(profile.id, exercise.id);
      await this.showExerciseDetailModal(exercise, parentContainer);
      if (parentContainer) this.render(parentContainer);
    });

    document.getElementById('btn-detail-avoid')?.addEventListener('click', async () => {
      const nextAvoid = !pref.isAvoided;
      const reason = nextAvoid ? (prompt('Motivo opcional (ex: desconforto no ombro, equipamento indisponível):') || '') : '';
      await this.ctx.preferenceRepo.setAvoided(profile.id, exercise.id, nextAvoid, reason);
      await this.showExerciseDetailModal(exercise, parentContainer);
    });

    modalBody.querySelectorAll('.btn-open-alt-detail').forEach((el) => {
      el.addEventListener('click', async (e) => {
        const nextId = e.currentTarget.dataset.exerciseId;
        const nextEx = allExercises.find((item) => item.id === nextId);
        if (nextEx) {
          await this.showExerciseDetailModal(nextEx, parentContainer);
        }
      });
    });

    document.getElementById('btn-detail-add-session')?.addEventListener('click', async () => {
      if (!activeSession) return;
      await this.ctx.sessionRepo.addTemporaryExercise(profile.id, activeSession.id, exercise);
      modal.classList.remove('active');
      alert(`"${exercise.name}" adicionado temporariamente à sessão ativa!`);
      this.router.navigateTo('workout');
    });

    document.getElementById('btn-detail-add-plan')?.addEventListener('click', async () => {
      const val = document.getElementById('detail-target-plan-day')?.value;
      if (!val) return;
      const [planId, dayId] = val.split('::');
      const plan = await this.ctx.planRepo.getById(planId);
      if (!plan) return;

      const cloned = JSON.parse(JSON.stringify(plan));
      const day = cloned.days.find((d) => d.id === dayId);
      if (!day) return;

      const isDuration = exercise.recordType === 'duration' || exercise.loadMode === 'duration';
      day.exercises.push({
        exerciseId: exercise.id,
        name: exercise.name,
        loadMode: exercise.loadMode || 'per-dumbbell',
        order: day.exercises.length + 1,
        prescription: isDuration
          ? { warmupSets: 0, sets: 3, durationSecondsMin: 30, durationSecondsMax: 60, targetRirMin: 2, targetRirMax: 3, restSeconds: 60 }
          : { warmupSets: 0, sets: 3, repsMin: 8, repsMax: 12, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 },
        alternativeExerciseIds: (exercise.alternatives || []).slice(0, 3),
        notes: ''
      });

      await this.ctx.planRepo.savePlan(profile.id, cloned, {
        origin: PLAN_CHANGE_ORIGINS.MANUAL_EDIT,
        reason: `Adicionado "${exercise.name}" ao dia "${day.name}" pela Biblioteca`
      });
      modal.classList.remove('active');
      alert(`"${exercise.name}" adicionado à ficha "${plan.name}" (${day.name}) — nova versão salva!`);
    });

    document.getElementById('btn-detail-edit-custom')?.addEventListener('click', () => {
      this.showCustomExerciseModal(parentContainer, exercise);
    });

    document.getElementById('btn-detail-delete-custom')?.addEventListener('click', async () => {
      if (confirm(`Excluir o exercício personalizado "${exercise.name}"?`)) {
        await this.ctx.exerciseRepo.deleteCustomExercise(profile.id, exercise.id);
        modal.classList.remove('active');
        if (parentContainer) this.render(parentContainer);
      }
    });
  }

  /**
   * Modal para criar ou editar exercício personalizado exclusivo do perfil ativo
   */
  showCustomExerciseModal(parentContainer, existing = null) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <h2 class="card-title">${existing ? 'Editar Exercício Personalizado' : 'Novo Exercício Personalizado'}</h2>
        <button id="btn-close-custom-modal" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>
      <p class="text-xs text-secondary mb-3">Exercícios personalizados pertencem exclusivamente ao seu perfil e ficam disponíveis offline.</p>

      <form id="custom-exercise-form">
        <div class="form-group">
          <label class="form-label">Nome do Exercício *</label>
          <input type="text" id="cust-name" class="input-field" required value="${esc(existing?.name || '')}" placeholder="Ex: Remada Baixa Pegada Supinada Máquina X">
        </div>

        <div class="form-group">
          <label class="form-label">Nomes Alternativos / Sinônimos (separados por vírgula)</label>
          <input type="text" id="cust-aliases" class="input-field" value="${esc((existing?.alternativeNames || []).join(', '))}" placeholder="Ex: Remada Supinada, Underhand Row">
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Grupo Muscular Principal *</label>
            <select id="cust-muscle" class="input-field" required>
              ${Object.entries(MUSCLE_LABELS).map(([id, label]) => `
                <option value="${id}" ${existing?.primaryMuscle === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Equipamento *</label>
            <select id="cust-equipment" class="input-field">
              ${CatalogService.getValidEquipments().map((id) => `
                <option value="${id}" ${(existing?.equipment || 'maquina') === id ? 'selected' : ''}>${esc(EQUIPMENT_LABELS[id])}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Padrão de Movimento</label>
            <select id="cust-pattern" class="input-field">
              ${Object.entries(MOVEMENT_PATTERN_LABELS).map(([id, label]) => `
                <option value="${id}" ${(existing?.movementPattern || 'empurrar-horizontal') === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Modalidade de Carga</label>
            <select id="cust-loadmode" class="input-field">
              ${Object.entries(LOAD_MODE_LABELS).map(([id, label]) => `
                <option value="${id}" ${(existing?.loadMode || 'machine') === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Dificuldade</label>
            <select id="cust-difficulty" class="input-field">
              ${Object.entries(DIFFICULTY_LABELS).map(([id, label]) => `
                <option value="${id}" ${(existing?.difficulty || 'intermediario') === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
            </select>
          </div>
          <div class="form-group flex items-center" style="padding-top:26px;">
            <label class="flex items-center gap-2 text-sm" style="cursor:pointer;">
              <input type="checkbox" id="cust-unilateral" ${existing?.isUnilateral ? 'checked' : ''} style="width:18px;height:18px;">
              Exercício Unilateral
            </label>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Instruções de Execução</label>
          <textarea id="cust-instructions" class="input-field" rows="2" placeholder="Descreva brevemente como executar...">${esc(existing?.instructions || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">Cuidados Gerais</label>
          <input type="text" id="cust-precautions" class="input-field" value="${esc(existing?.precautions || '')}" placeholder="Ex: Evitar hiperextensão lombar">
        </div>

        <div class="flex gap-2 mt-4">
          <button type="button" id="btn-cancel-custom-ex" class="btn btn-secondary flex-1">Cancelar</button>
          <button type="submit" class="btn btn-primary flex-1">${existing ? 'Salvar Alterações' : 'Cadastrar Exercício'}</button>
        </div>
      </form>
    `;

    modal.classList.add('active');

    const close = () => modal.classList.remove('active');
    document.getElementById('btn-close-custom-modal')?.addEventListener('click', close);
    document.getElementById('btn-cancel-custom-ex')?.addEventListener('click', close);

    document.getElementById('custom-exercise-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const profile = await this.ctx.getActiveProfile();
      const loadMode = document.getElementById('cust-loadmode').value;
      const payload = {
        name: document.getElementById('cust-name').value.trim(),
        alternativeNames: document.getElementById('cust-aliases').value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        primaryMuscle: document.getElementById('cust-muscle').value,
        equipment: document.getElementById('cust-equipment').value,
        movementPattern: document.getElementById('cust-pattern').value,
        loadMode,
        recordType: loadMode === 'duration' ? 'duration' : 'reps',
        difficulty: document.getElementById('cust-difficulty').value,
        isUnilateral: document.getElementById('cust-unilateral').checked,
        instructions: document.getElementById('cust-instructions').value.trim(),
        precautions: document.getElementById('cust-precautions').value.trim()
      };

      try {
        if (existing) {
          await this.ctx.exerciseRepo.updateCustomExercise(profile.id, existing.id, payload);
        } else {
          await this.ctx.exerciseRepo.createCustomExercise(profile.id, payload);
        }
        close();
        if (parentContainer) await this.render(parentContainer);
      } catch (err) {
        alert(err.message);
      }
    });
  }
}
