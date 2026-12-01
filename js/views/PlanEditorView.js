import { renderIcon } from '../components/icons.js';
import { CatalogService, LOAD_MODE_LABELS } from '../services/CatalogService.js';
import { AlternativeExerciseService } from '../services/AlternativeExerciseService.js';
import { PlanAnalyticsService } from '../services/PlanAnalyticsService.js';
import { ImportExportService } from '../services/ImportExportService.js';
import { PlanRepository, PLAN_CHANGE_ORIGINS, PLAN_ORIGIN_LABELS } from '../repositories/PlanRepository.js';
import { generateUUID } from '../utils/uuid.js';

const esc = (v) => ImportExportService.sanitizeHtml(String(v ?? ''));

const WEEKDAY_LABELS = [
  { val: '', label: 'Dia livre' },
  { val: '1', label: 'Segunda' },
  { val: '2', label: 'Terça' },
  { val: '3', label: 'Quarta' },
  { val: '4', label: 'Quinta' },
  { val: '5', label: 'Sexta' },
  { val: '6', label: 'Sábado' },
  { val: '0', label: 'Domingo' }
];

export class PlanEditorView {
  constructor(ctx, router) {
    this.ctx = ctx;
    this.router = router;
    this.draft = null;
    this.originalSnapshot = null;
    this.isNew = false;
    this.isDirty = false;
    this.activeDayIndex = 0;
    this.showSummaryPanel = false;
  }

  /**
   * Inicializa o editor carregando uma ficha existente ou criando um rascunho novo
   */
  async open(container, { planId = null, createNew = false } = {}) {
    const profile = await this.ctx.getActiveProfile();
    if (!profile) return;

    if (createNew || !planId) {
      this.isNew = true;
      this.originalSnapshot = null;
      this.draft = {
        id: generateUUID(),
        name: 'Minha Nova Ficha',
        description: '',
        durationWeeks: 8,
        weeklyFrequency: 3,
        isActive: true,
        phases: [],
        days: [
          {
            id: `dia-${generateUUID().slice(0, 6)}`,
            name: 'Treino A',
            sequence: 1,
            suggestedWeekday: 1,
            muscleFocus: '',
            exercises: []
          }
        ]
      };
      this.isDirty = true;
    } else {
      const existing = await this.ctx.planRepo.getById(planId);
      if (!existing || existing.profileId !== profile.id) {
        alert('Ficha não encontrada.');
        return this.router.navigateTo('workout');
      }
      this.isNew = false;
      this.originalSnapshot = JSON.parse(JSON.stringify(existing));
      this.draft = JSON.parse(JSON.stringify(existing));
      this.isDirty = false;
    }

    this.activeDayIndex = 0;
    this.showSummaryPanel = false;
    await this.render(container);
  }

  _markDirty() {
    this.isDirty = true;
  }

  async render(container) {
    const profile = await this.ctx.getActiveProfile();
    const allExercises = await this.ctx.exerciseRepo.getAvailableExercises(profile.id);
    const catalogMap = new Map(allExercises.map((e) => [e.id, e]));
    const currentAssessment = await this.ctx.assessmentRepo.getCurrentAssessment(profile.id);

    const days = this.draft.days || [];
    if (this.activeDayIndex >= days.length) {
      this.activeDayIndex = Math.max(0, days.length - 1);
    }
    const activeDay = days[this.activeDayIndex] || null;
    const analytics = PlanAnalyticsService.analyzePlan(this.draft, catalogMap, currentAssessment);
    const pendingDiffs = this.isDirty ? PlanAnalyticsService.computePlanDiff(this.originalSnapshot, this.draft) : [];

    container.innerHTML = `
      <div class="plan-editor-wrapper flex flex-col gap-3">
        <!-- Barra Superior do Editor -->
        <div class="flex items-center justify-between gap-2">
          <button id="btn-editor-back" class="btn btn-secondary btn-sm">
            ${renderIcon('chevronLeft', 15)} Voltar
          </button>
          <div class="flex items-center gap-1">
            ${!this.isNew ? `
              <button id="btn-editor-versions" class="btn btn-secondary btn-sm" title="Histórico de Versões">
                ${renderIcon('history', 14)} v${this.draft.version || 1}
              </button>
              <button id="btn-editor-export" class="btn btn-secondary btn-sm" title="Exportar Ficha">
                ${renderIcon('download', 14)}
              </button>
            ` : ''}
            <button id="btn-editor-toggle-summary" class="btn ${this.showSummaryPanel ? 'btn-primary' : 'btn-secondary'} btn-sm">
              ${renderIcon('layers', 14)} Resumo
            </button>
          </div>
        </div>

        <!-- Metadados da Ficha -->
        <div class="card card-secondary flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="badge badge-primary">${this.isNew ? 'Nova Ficha' : `Editando v${this.draft.version || 1}`}</span>
            ${this.isDirty ? '<span class="badge badge-warning">Alterações não salvas</span>' : '<span class="text-xs text-muted">Salva</span>'}
          </div>

          <div class="form-group" style="margin-bottom:6px;">
            <label class="form-label text-xs">Nome da Ficha *</label>
            <input type="text" id="ed-plan-name" class="input-field" value="${esc(this.draft.name)}" placeholder="Ex: Upper/Lower Hipertrofia">
          </div>

          <div class="form-group" style="margin-bottom:6px;">
            <label class="form-label text-xs">Descrição / Objetivo da Ficha</label>
            <input type="text" id="ed-plan-desc" class="input-field" value="${esc(this.draft.description || '')}" placeholder="Ex: Foco em costas e deltoides laterais">
          </div>

          <div class="grid-2">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label text-xs">Duração (semanas)</label>
              <input type="number" id="ed-plan-weeks" class="input-field" min="1" max="52" value="${this.draft.durationWeeks || 8}">
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label text-xs">Frequência semanal</label>
              <input type="number" id="ed-plan-freq" class="input-field" min="1" max="7" value="${this.draft.weeklyFrequency || days.length || 3}">
            </div>
          </div>
        </div>

        <!-- Painel de Resumo, Indicadores Musculares e Diff (Seções 8.6 e 12) -->
        ${this.showSummaryPanel ? this._renderSummaryPanel(analytics, pendingDiffs) : `
          <div class="card p-3 flex items-center justify-between text-xs">
            <span><strong>${analytics.daysCount}</strong> dia(s) • <strong>${analytics.exercisesCount}</strong> exerc. • <strong>${analytics.totalWorkSets}</strong> séries/sem</span>
            <span class="text-primary font-semibold">~${analytics.avgSessionDurationMinutes} min/treino (est.)</span>
          </div>
        `}

        <!-- Gerenciador de Dias (Seção 8.2) -->
        <div class="card">
          <div class="card-header" style="margin-bottom: 10px;">
            <h2 class="card-title text-sm">Dias da Ficha (${days.length})</h2>
            <button id="btn-ed-add-day" class="btn btn-primary btn-xs">
              ${renderIcon('plus', 13)} Novo Dia
            </button>
          </div>

          <div class="chip-row mb-3">
            ${days.map((d, idx) => `
              <button type="button" class="chip btn-ed-select-day ${idx === this.activeDayIndex ? 'active' : ''}" data-day-index="${idx}">
                ${esc(d.name)} (${d.exercises?.length || 0})
              </button>
            `).join('')}
          </div>

          ${activeDay ? `
            <div class="card card-secondary p-3 flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold uppercase text-primary">Dia ${this.activeDayIndex + 1} de ${days.length}</span>
                <div class="flex gap-1">
                  <button type="button" id="btn-day-move-up" class="btn btn-secondary btn-xs" ${this.activeDayIndex === 0 ? 'disabled' : ''} title="Mover dia para antes">
                    ${renderIcon('arrowUp', 13)}
                  </button>
                  <button type="button" id="btn-day-move-down" class="btn btn-secondary btn-xs" ${this.activeDayIndex >= days.length - 1 ? 'disabled' : ''} title="Mover dia para depois">
                    ${renderIcon('arrowDown', 13)}
                  </button>
                  <button type="button" id="btn-day-remove" class="btn btn-danger btn-xs" ${days.length <= 1 ? 'disabled' : ''} title="Remover dia">
                    ${renderIcon('trash', 13)}
                  </button>
                </div>
              </div>

              <div class="form-group" style="margin-bottom:4px;">
                <label class="form-label text-xs">Nome do Dia *</label>
                <input type="text" id="ed-day-name" class="input-field" value="${esc(activeDay.name)}">
              </div>

              <div class="grid-2">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label text-xs">Dia Sugerido</label>
                  <select id="ed-day-weekday" class="input-field" style="min-height:40px; padding:6px 8px;">
                    ${WEEKDAY_LABELS.map((w) => `
                      <option value="${w.val}" ${String(activeDay.suggestedWeekday ?? '') === w.val ? 'selected' : ''}>${w.label}</option>
                    `).join('')}
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label text-xs">Foco Muscular</label>
                  <input type="text" id="ed-day-focus" class="input-field" value="${esc(activeDay.muscleFocus || '')}" placeholder="Ex: Peito e Tríceps">
                </div>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Lista de Exercícios do Dia Selecionado (Seções 8.3 e 8.4) -->
        ${activeDay ? `
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title text-sm">Exercícios — ${esc(activeDay.name)}</h2>
                <span class="text-xs text-muted">
                  ${activeDay.exercises?.length || 0} exercício(s) • ~${analytics.dayBreakdown[this.activeDayIndex]?.estimatedDurationMinutes || 0} min estimados
                </span>
              </div>
              <button id="btn-ed-add-exercise" class="btn btn-primary btn-sm">
                ${renderIcon('plus', 14)} Exercício
              </button>
            </div>

            ${(activeDay.exercises || []).length > 0 ? `
              <div class="flex flex-col gap-2">
                ${activeDay.exercises.map((ex, eIdx) => {
                  const meta = catalogMap.get(ex.exerciseId);
                  const isDuration = ex.loadMode === 'duration' || meta?.recordType === 'duration';
                  const p = ex.prescription || {};
                  const rxLabel = isDuration
                    ? `${p.sets || 3}x ${p.durationSecondsMin || 30}-${p.durationSecondsMax || 60}s`
                    : `${p.sets || 3}x ${p.repsMin || 8}-${p.repsMax || 12} reps`;
                  const warmupLabel = p.warmupSets > 0 ? `${p.warmupSets} aq + ` : '';
                  const altsCount = (ex.alternativeExerciseIds || []).length;

                  return `
                    <div class="card card-secondary p-3">
                      <div class="flex items-center justify-between gap-2 mb-2">
                        <div style="min-width:0;">
                          <div class="font-bold text-sm text-main">${eIdx + 1}. ${esc(ex.name)}</div>
                          <div class="text-xs text-secondary">
                            ${meta ? `${esc(CatalogService.getMuscleLabel(meta.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(meta.equipment))}` : esc(ex.exerciseId)}
                          </div>
                        </div>
                        <div class="flex gap-1">
                          <button type="button" class="btn btn-secondary btn-xs btn-ex-up" data-ex-index="${eIdx}" ${eIdx === 0 ? 'disabled' : ''} title="Mover para cima">${renderIcon('arrowUp', 12)}</button>
                          <button type="button" class="btn btn-secondary btn-xs btn-ex-down" data-ex-index="${eIdx}" ${eIdx >= activeDay.exercises.length - 1 ? 'disabled' : ''} title="Mover para baixo">${renderIcon('arrowDown', 12)}</button>
                        </div>
                      </div>

                      <div class="text-xs text-primary font-semibold mb-2">
                        ${warmupLabel}${rxLabel} • RIR ${p.targetRirMin ?? 2}-${p.targetRirMax ?? 3} • Descanso ${p.restSeconds ?? 90}s
                      </div>
                      ${altsCount > 0 ? `<div class="text-xs text-muted mb-2">${altsCount} alternativa(s) configurada(s) na ficha</div>` : ''}
                      ${ex.notes ? `<div class="text-xs text-secondary mb-2" style="font-style:italic;">"${esc(ex.notes)}"</div>` : ''}

                      <div class="flex gap-1 flex-wrap">
                        <button type="button" class="btn btn-secondary btn-xs btn-ex-edit-rx" data-ex-index="${eIdx}">
                          ${renderIcon('sliders', 12)} Prescrição
                        </button>
                        <button type="button" class="btn btn-secondary btn-xs btn-ex-replace" data-ex-index="${eIdx}">
                          ${renderIcon('refreshCw', 12)} Substituir
                        </button>
                        <button type="button" class="btn btn-secondary btn-xs btn-ex-alts" data-ex-index="${eIdx}">
                          Alternativas (${altsCount})
                        </button>
                        <button type="button" class="btn btn-secondary btn-xs btn-ex-duplicate" data-ex-index="${eIdx}">
                          Duplicar
                        </button>
                        <button type="button" class="btn btn-danger btn-xs btn-ex-remove" data-ex-index="${eIdx}" title="Remover exercício">
                          ${renderIcon('trash', 12)}
                        </button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `
              <div class="empty-state" style="padding: 20px 12px;">
                <p class="text-xs text-secondary mb-3">Nenhum exercício neste dia ainda.</p>
                <button id="btn-ed-add-exercise-empty" class="btn btn-primary btn-sm">
                  ${renderIcon('plus', 14)} Adicionar Primeiro Exercício
                </button>
              </div>
            `}
          </div>
        ` : ''}

        <!-- Barra Fixa de Salvar (Seção 8.5) -->
        <div class="sticky-save-bar">
          <div style="min-width:0;">
            <div class="text-xs font-bold ${this.isDirty ? 'text-primary' : 'text-secondary'}">
              ${this.isDirty ? 'Alterações pendentes' : 'Tudo salvo'}
            </div>
            <div class="text-xs text-muted">
              ${this.isNew ? 'Criará v1 da ficha' : `Criará versão v${(this.draft.version || 1) + 1}`}
            </div>
          </div>
          <button id="btn-editor-save" class="btn btn-primary">
            ${renderIcon('check', 16)} Salvar Ficha
          </button>
        </div>
      </div>
    `;

    this._bindEvents(container, profile, allExercises, catalogMap, activeDay);
  }

  _renderSummaryPanel(analytics, pendingDiffs) {
    const maxDirect = Math.max(1, ...analytics.muscleDistribution.map((m) => m.directSets));
    return `
      <div class="card flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <h2 class="card-title text-sm text-primary">Resumo e Planejamento Muscular</h2>
          <span class="text-xs text-muted">${analytics.daysCount} dias • ${analytics.totalWorkSets} séries diretas</span>
        </div>

        <div class="grid-3 text-center">
          <div class="card card-secondary p-2">
            <span class="text-xs text-muted block">Exercícios</span>
            <strong class="text-lg">${analytics.exercisesCount}</strong>
          </div>
          <div class="card card-secondary p-2">
            <span class="text-xs text-muted block">Séries/sessão</span>
            <strong class="text-lg">${analytics.avgWorkSetsPerSession}</strong>
          </div>
          <div class="card card-secondary p-2">
            <span class="text-xs text-muted block">Duração (est.)</span>
            <strong class="text-lg text-primary">~${analytics.avgSessionDurationMinutes}m</strong>
          </div>
        </div>
        <p class="text-xs text-muted">${esc(analytics.durationDisclaimer)}</p>

        <!-- Distribuição Muscular Direta vs Secundária -->
        <div>
          <h3 class="text-xs uppercase font-bold text-secondary mb-2">Séries Semanais por Grupo Muscular</h3>
          ${analytics.muscleDistribution.length > 0 ? `
            <div class="flex flex-col gap-2">
              ${analytics.muscleDistribution.map((m) => `
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="font-semibold text-main">${esc(m.muscleLabel)}</span>
                    <span class="text-secondary">
                      <strong>${m.directSets}</strong> diretas${m.secondarySets > 0 ? ` + ${m.secondarySets} sec.` : ''} • ${m.weeklyFrequency}x/sem
                    </span>
                  </div>
                  <div class="muscle-bar-track">
                    <div class="muscle-bar-fill" style="width:${Math.round((m.directSets / maxDirect) * 100)}%;"></div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<p class="text-xs text-muted">Adicione exercícios para visualizar a distribuição muscular.</p>'}
        </div>

        <!-- Comparação Informativa com Prioridades da Avaliação Vigente (Seção 12) -->
        ${analytics.priorityComparison.length > 0 ? `
          <div class="card card-secondary p-3">
            <h3 class="text-xs uppercase font-bold text-primary mb-1">Referência — Prioridades da Avaliação Vigente</h3>
            <p class="text-xs text-muted mb-2">Indicador meramente informativo para apoiar suas decisões (você tem liberdade total para ajustar sua ficha).</p>
            <div class="flex flex-col gap-1">
              ${analytics.priorityComparison.map((p) => `
                <div class="flex items-center justify-between text-xs py-1" style="border-bottom:1px solid var(--border);">
                  <span><strong>${esc(p.muscleLabel)}</strong> (Prioridade ${p.priority}/5)</span>
                  <span>${p.directSetsPlanned} dir.${p.secondarySetsPlanned > 0 ? ` + ${p.secondarySetsPlanned} sec.` : ''} (${p.weeklyFrequencyPlanned}x/sem)</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Alterações em relação à versão anterior -->
        ${pendingDiffs.length > 0 ? `
          <div class="info-banner-box">
            <strong>Alterações em relação à versão anterior:</strong>
            <ul style="padding-left:16px; margin-top:4px;">
              ${pendingDiffs.map((d) => `<li>${esc(d)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `;
  }

  _bindEvents(container, profile, allExercises, catalogMap, activeDay) {
    document.getElementById('btn-editor-back')?.addEventListener('click', () => {
      if (this.isDirty && !confirm('Você possui alterações não salvas. Deseja sair sem salvar?')) {
        return;
      }
      this.router.navigateTo('workout');
    });

    document.getElementById('btn-editor-toggle-summary')?.addEventListener('click', () => {
      this.showSummaryPanel = !this.showSummaryPanel;
      this.render(container);
    });

    document.getElementById('btn-editor-versions')?.addEventListener('click', () => {
      this.showVersionHistoryModal(container, profile);
    });

    document.getElementById('btn-editor-export')?.addEventListener('click', () => {
      this.showExportPlanModal();
    });

    // Inputs de metadados
    document.getElementById('ed-plan-name')?.addEventListener('input', (e) => {
      this.draft.name = e.target.value;
      this._markDirty();
    });
    document.getElementById('ed-plan-desc')?.addEventListener('input', (e) => {
      this.draft.description = e.target.value;
      this._markDirty();
    });
    document.getElementById('ed-plan-weeks')?.addEventListener('change', (e) => {
      this.draft.durationWeeks = Math.max(1, parseInt(e.target.value, 10) || 8);
      this._markDirty();
    });
    document.getElementById('ed-plan-freq')?.addEventListener('change', (e) => {
      this.draft.weeklyFrequency = Math.max(1, Math.min(7, parseInt(e.target.value, 10) || 3));
      this._markDirty();
    });

    // Seleção e gerenciamento de dias
    container.querySelectorAll('.btn-ed-select-day').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.activeDayIndex = parseInt(e.currentTarget.dataset.dayIndex, 10) || 0;
        this.render(container);
      });
    });

    document.getElementById('btn-ed-add-day')?.addEventListener('click', () => {
      const letters = 'ABCDEFGHIJ';
      const nextLetter = letters[this.draft.days.length] || String(this.draft.days.length + 1);
      this.draft.days.push({
        id: `dia-${generateUUID().slice(0, 6)}`,
        name: `Treino ${nextLetter}`,
        sequence: this.draft.days.length + 1,
        suggestedWeekday: null,
        muscleFocus: '',
        exercises: []
      });
      this.draft.weeklyFrequency = this.draft.days.length;
      this.activeDayIndex = this.draft.days.length - 1;
      this._markDirty();
      this.render(container);
    });

    document.getElementById('btn-day-move-up')?.addEventListener('click', () => {
      if (this.activeDayIndex <= 0) return;
      const [moved] = this.draft.days.splice(this.activeDayIndex, 1);
      this.draft.days.splice(this.activeDayIndex - 1, 0, moved);
      this.draft.days.forEach((d, idx) => { d.sequence = idx + 1; });
      this.activeDayIndex--;
      this._markDirty();
      this.render(container);
    });

    document.getElementById('btn-day-move-down')?.addEventListener('click', () => {
      if (this.activeDayIndex >= this.draft.days.length - 1) return;
      const [moved] = this.draft.days.splice(this.activeDayIndex, 1);
      this.draft.days.splice(this.activeDayIndex + 1, 0, moved);
      this.draft.days.forEach((d, idx) => { d.sequence = idx + 1; });
      this.activeDayIndex++;
      this._markDirty();
      this.render(container);
    });

    document.getElementById('btn-day-remove')?.addEventListener('click', () => {
      if (this.draft.days.length <= 1) return;
      if (!confirm(`Remover o dia "${activeDay.name}" e seus exercícios?`)) return;
      this.draft.days.splice(this.activeDayIndex, 1);
      this.draft.days.forEach((d, idx) => { d.sequence = idx + 1; });
      this.activeDayIndex = Math.max(0, this.activeDayIndex - 1);
      this._markDirty();
      this.render(container);
    });

    document.getElementById('ed-day-name')?.addEventListener('input', (e) => {
      if (activeDay) {
        activeDay.name = e.target.value;
        this._markDirty();
      }
    });
    document.getElementById('ed-day-weekday')?.addEventListener('change', (e) => {
      if (activeDay) {
        activeDay.suggestedWeekday = e.target.value === '' ? null : parseInt(e.target.value, 10);
        this._markDirty();
      }
    });
    document.getElementById('ed-day-focus')?.addEventListener('input', (e) => {
      if (activeDay) {
        activeDay.muscleFocus = e.target.value;
        this._markDirty();
      }
    });

    // Gerenciamento de exercícios do dia
    const openAddExercise = () => this.showExercisePickerModal(container, allExercises, (picked) => {
      const isDuration = picked.recordType === 'duration' || picked.loadMode === 'duration';
      activeDay.exercises.push({
        exerciseId: picked.id,
        name: picked.name,
        loadMode: picked.loadMode || 'per-dumbbell',
        order: activeDay.exercises.length + 1,
        prescription: isDuration
          ? { warmupSets: 0, sets: 3, durationSecondsMin: 30, durationSecondsMax: 60, targetRirMin: 2, targetRirMax: 3, restSeconds: 60 }
          : { warmupSets: 0, sets: 3, repsMin: 8, repsMax: 12, targetRirMin: 2, targetRirMax: 3, restSeconds: 90 },
        alternativeExerciseIds: (picked.alternatives || []).slice(0, 3),
        notes: '',
        personalNotes: ''
      });
      this._markDirty();
      this.render(container);
    });

    document.getElementById('btn-ed-add-exercise')?.addEventListener('click', openAddExercise);
    document.getElementById('btn-ed-add-exercise-empty')?.addEventListener('click', openAddExercise);

    container.querySelectorAll('.btn-ex-up').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        if (idx <= 0) return;
        const [moved] = activeDay.exercises.splice(idx, 1);
        activeDay.exercises.splice(idx - 1, 0, moved);
        activeDay.exercises.forEach((ex, i) => { ex.order = i + 1; });
        this._markDirty();
        this.render(container);
      });
    });

    container.querySelectorAll('.btn-ex-down').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        if (idx >= activeDay.exercises.length - 1) return;
        const [moved] = activeDay.exercises.splice(idx, 1);
        activeDay.exercises.splice(idx + 1, 0, moved);
        activeDay.exercises.forEach((ex, i) => { ex.order = i + 1; });
        this._markDirty();
        this.render(container);
      });
    });

    container.querySelectorAll('.btn-ex-duplicate').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        const clone = JSON.parse(JSON.stringify(activeDay.exercises[idx]));
        activeDay.exercises.splice(idx + 1, 0, clone);
        activeDay.exercises.forEach((ex, i) => { ex.order = i + 1; });
        this._markDirty();
        this.render(container);
      });
    });

    container.querySelectorAll('.btn-ex-remove').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        const target = activeDay.exercises[idx];
        if (!confirm(`Remover "${target.name}" deste dia?`)) return;
        activeDay.exercises.splice(idx, 1);
        activeDay.exercises.forEach((ex, i) => { ex.order = i + 1; });
        this._markDirty();
        this.render(container);
      });
    });

    container.querySelectorAll('.btn-ex-edit-rx').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        this.showPrescriptionModal(container, activeDay.exercises[idx], catalogMap.get(activeDay.exercises[idx].exerciseId));
      });
    });

    container.querySelectorAll('.btn-ex-replace').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        const currentEx = activeDay.exercises[idx];
        const sourceMeta = catalogMap.get(currentEx.exerciseId);
        this.showExercisePickerModal(container, allExercises, (picked) => {
          const isDuration = picked.recordType === 'duration' || picked.loadMode === 'duration';
          const wasDuration = currentEx.loadMode === 'duration';
          const nextPrescription = { ...currentEx.prescription };
          if (isDuration !== wasDuration) {
            if (isDuration) {
              nextPrescription.repsMin = null;
              nextPrescription.repsMax = null;
              nextPrescription.durationSecondsMin = 30;
              nextPrescription.durationSecondsMax = 60;
            } else {
              nextPrescription.durationSecondsMin = null;
              nextPrescription.durationSecondsMax = null;
              nextPrescription.repsMin = 8;
              nextPrescription.repsMax = 12;
            }
          }
          activeDay.exercises[idx] = {
            ...currentEx,
            exerciseId: picked.id,
            name: picked.name,
            loadMode: picked.loadMode || currentEx.loadMode,
            prescription: nextPrescription,
            alternativeExerciseIds: (picked.alternatives || []).slice(0, 3)
          };
          this._markDirty();
          this.render(container);
        }, sourceMeta);
      });
    });

    container.querySelectorAll('.btn-ex-alts').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.dataset.exIndex, 10);
        this.showConfigureAlternativesModal(container, activeDay.exercises[idx], allExercises, catalogMap);
      });
    });

    // Salvar Ficha com confirmação de origem/motivo e preservação de sessão ativa
    document.getElementById('btn-editor-save')?.addEventListener('click', () => {
      this.showSaveConfirmationModal(container, profile);
    });
  }

  /**
   * Modal de edição detalhada da prescrição de um exercício (Seção 8.4)
   */
  showPrescriptionModal(container, planExercise, exerciseMeta) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');
    const p = planExercise.prescription || {};
    const isDuration = planExercise.loadMode === 'duration' || exerciseMeta?.recordType === 'duration';

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <div>
          <span class="badge badge-primary" style="font-size:10px;">Editar Prescrição</span>
          <h2 class="card-title mt-1">${esc(planExercise.name)}</h2>
        </div>
        <button id="btn-rx-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>

      <form id="rx-editor-form">
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label text-xs">Séries de Aquecimento</label>
            <input type="number" id="rx-warmup" class="input-field" min="0" max="10" value="${p.warmupSets ?? 0}">
          </div>
          <div class="form-group">
            <label class="form-label text-xs">Séries de Trabalho *</label>
            <input type="number" id="rx-sets" class="input-field" min="1" max="20" required value="${p.sets ?? 3}">
          </div>
        </div>

        ${isDuration ? `
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label text-xs">Duração Mín (s)</label>
              <input type="number" id="rx-dur-min" class="input-field" min="5" value="${p.durationSecondsMin ?? 30}">
            </div>
            <div class="form-group">
              <label class="form-label text-xs">Duração Máx (s)</label>
              <input type="number" id="rx-dur-max" class="input-field" min="5" value="${p.durationSecondsMax ?? 60}">
            </div>
          </div>
        ` : `
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label text-xs">Repetições Mín</label>
              <input type="number" id="rx-reps-min" class="input-field" min="1" max="100" value="${p.repsMin ?? 8}">
            </div>
            <div class="form-group">
              <label class="form-label text-xs">Repetições Máx</label>
              <input type="number" id="rx-reps-max" class="input-field" min="1" max="100" value="${p.repsMax ?? 12}">
            </div>
          </div>
        `}

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label text-xs">RIR Mín</label>
            <input type="number" step="0.5" id="rx-rir-min" class="input-field" min="0" max="6" value="${p.targetRirMin ?? 2}">
          </div>
          <div class="form-group">
            <label class="form-label text-xs">RIR Máx</label>
            <input type="number" step="0.5" id="rx-rir-max" class="input-field" min="0" max="6" value="${p.targetRirMax ?? 3}">
          </div>
          <div class="form-group">
            <label class="form-label text-xs">Descanso (s)</label>
            <input type="number" step="15" id="rx-rest" class="input-field" min="0" value="${p.restSeconds ?? 90}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label text-xs">Modalidade de Carga</label>
          <select id="rx-loadmode" class="input-field">
            ${Object.entries(LOAD_MODE_LABELS)
              .filter(([id]) => isDuration ? id === 'duration' : id !== 'duration')
              .map(([id, label]) => `
                <option value="${id}" ${planExercise.loadMode === id ? 'selected' : ''}>${esc(label)}</option>
              `).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label text-xs">Instruções Específicas</label>
          <textarea id="rx-notes" class="input-field" rows="2" placeholder="Ex: Cadência controlada 3-1-1, pausar no pico...">${esc(planExercise.notes || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label text-xs">Observações do Personal / IA</label>
          <input type="text" id="rx-personal-notes" class="input-field" value="${esc(planExercise.personalNotes || '')}" placeholder="Anotação de acompanhamento">
        </div>

        <div class="flex gap-2 mt-3">
          <button type="button" id="btn-rx-cancel" class="btn btn-secondary flex-1">Cancelar</button>
          <button type="submit" class="btn btn-primary flex-1">Aplicar</button>
        </div>
      </form>
    `;

    modal.classList.add('active');
    const close = () => modal.classList.remove('active');
    document.getElementById('btn-rx-close')?.addEventListener('click', close);
    document.getElementById('btn-rx-cancel')?.addEventListener('click', close);

    document.getElementById('rx-editor-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const warmupSets = Math.max(0, parseInt(document.getElementById('rx-warmup').value, 10) || 0);
      const sets = Math.max(1, parseInt(document.getElementById('rx-sets').value, 10) || 3);
      const rirMin = parseFloat(document.getElementById('rx-rir-min').value);
      const rirMax = parseFloat(document.getElementById('rx-rir-max').value);
      const restSeconds = Math.max(0, parseInt(document.getElementById('rx-rest').value, 10) || 0);

      if (!isNaN(rirMin) && !isNaN(rirMax) && rirMax < rirMin) {
        return alert('RIR máximo não pode ser menor que o RIR mínimo.');
      }

      if (isDuration) {
        const dMin = Math.max(5, parseInt(document.getElementById('rx-dur-min').value, 10) || 30);
        const dMax = Math.max(5, parseInt(document.getElementById('rx-dur-max').value, 10) || 60);
        if (dMax < dMin) return alert('Duração máxima não pode ser menor que a mínima.');
        planExercise.prescription = {
          warmupSets,
          sets,
          repsMin: null,
          repsMax: null,
          durationSecondsMin: dMin,
          durationSecondsMax: dMax,
          targetRirMin: isNaN(rirMin) ? null : rirMin,
          targetRirMax: isNaN(rirMax) ? null : rirMax,
          restSeconds
        };
      } else {
        const rMin = Math.max(1, parseInt(document.getElementById('rx-reps-min').value, 10) || 8);
        const rMax = Math.max(1, parseInt(document.getElementById('rx-reps-max').value, 10) || 12);
        if (rMax < rMin) return alert('Repetições máximas não podem ser menores que as mínimas.');
        planExercise.prescription = {
          warmupSets,
          sets,
          repsMin: rMin,
          repsMax: rMax,
          durationSecondsMin: null,
          durationSecondsMax: null,
          targetRirMin: isNaN(rirMin) ? null : rirMin,
          targetRirMax: isNaN(rirMax) ? null : rirMax,
          restSeconds
        };
      }

      planExercise.loadMode = document.getElementById('rx-loadmode').value;
      planExercise.notes = document.getElementById('rx-notes').value.trim();
      planExercise.personalNotes = document.getElementById('rx-personal-notes').value.trim();

      this._markDirty();
      close();
      this.render(container);
    });
  }

  /**
   * Seletor rápido de exercícios do catálogo (para adicionar ou substituir na ficha)
   */
  showExercisePickerModal(container, allExercises, onPick, sourceMetaForReplace = null) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');
    let query = '';
    let muscle = sourceMetaForReplace?.primaryMuscle || '';
    let equipment = '';

    const recommended = sourceMetaForReplace
      ? AlternativeExerciseService.getAlternatives(sourceMetaForReplace, allExercises, { limit: 6 }).alternatives
      : [];

    const renderList = () => {
      const list = CatalogService.filterExercises(allExercises, { query, muscle, equipment })
        .filter((e) => !sourceMetaForReplace || e.id !== sourceMetaForReplace.id)
        .slice(0, 35);

      modalBody.innerHTML = `
        <div class="modal-header-bar">
          <h2 class="card-title">${sourceMetaForReplace ? `Substituir ${esc(sourceMetaForReplace.name)}` : 'Adicionar Exercício à Ficha'}</h2>
          <button id="btn-pick-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
            ${renderIcon('x', 16)}
          </button>
        </div>

        <div class="flex flex-col gap-2 mb-3">
          <input type="search" id="pick-search" class="input-field" value="${esc(query)}" placeholder="Pesquisar por nome ou sinônimo...">
          <div class="grid-2">
            <select id="pick-muscle" class="input-field" style="min-height:38px; padding:6px;">
              <option value="">Todos os músculos</option>
              ${CatalogService.getValidMuscles().map((m) => `
                <option value="${m}" ${muscle === m ? 'selected' : ''}>${esc(CatalogService.getMuscleLabel(m))}</option>
              `).join('')}
            </select>
            <select id="pick-equipment" class="input-field" style="min-height:38px; padding:6px;">
              <option value="">Todos equipamentos</option>
              ${CatalogService.getValidEquipments().map((eq) => `
                <option value="${eq}" ${equipment === eq ? 'selected' : ''}>${esc(CatalogService.getEquipmentLabel(eq))}</option>
              `).join('')}
            </select>
          </div>
        </div>

        <div class="flex flex-col gap-2" style="max-height:50vh; overflow-y:auto;">
          ${recommended.length > 0 && !query ? `
            <div class="text-xs font-bold uppercase text-primary">Alternativas Recomendadas</div>
            ${recommended.map((alt) => `
              <div class="exercise-list-item btn-pick-confirm" data-ex-id="${esc(alt.exerciseId)}" style="border-color:rgba(188,243,107,0.35);">
                <div class="flex-1">
                  <div class="font-bold text-sm text-main">${esc(alt.exercise.name)}</div>
                  <div class="text-xs text-secondary">${esc(alt.tierLabel)} • ${esc(CatalogService.getEquipmentLabel(alt.exercise.equipment))}</div>
                </div>
                <span class="btn btn-primary btn-xs">Escolher</span>
              </div>
            `).join('')}
            <div class="text-xs font-bold uppercase text-muted mt-2">Catálogo (${list.length})</div>
          ` : ''}

          ${list.map((ex) => `
            <div class="exercise-list-item btn-pick-confirm" data-ex-id="${esc(ex.id)}">
              <div class="flex-1">
                <div class="font-bold text-sm text-main">${esc(ex.name)} ${ex.isCustom ? '<span class="badge badge-primary" style="font-size:9px;">Meu</span>' : ''}</div>
                <div class="text-xs text-secondary">${esc(CatalogService.getMuscleLabel(ex.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(ex.equipment))}</div>
              </div>
              <span class="btn btn-secondary btn-xs">+ Selecionar</span>
            </div>
          `).join('')}
        </div>
      `;

      modal.classList.add('active');
      document.getElementById('btn-pick-close')?.addEventListener('click', () => modal.classList.remove('active'));
      document.getElementById('pick-search')?.addEventListener('input', (e) => {
        query = e.target.value;
        const pos = e.target.selectionStart;
        renderList();
        const inp = document.getElementById('pick-search');
        if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
      });
      document.getElementById('pick-muscle')?.addEventListener('change', (e) => { muscle = e.target.value; renderList(); });
      document.getElementById('pick-equipment')?.addEventListener('change', (e) => { equipment = e.target.value; renderList(); });

      modalBody.querySelectorAll('.btn-pick-confirm').forEach((row) => {
        row.addEventListener('click', (e) => {
          const picked = allExercises.find((i) => i.id === e.currentTarget.dataset.exId);
          if (picked) {
            modal.classList.remove('active');
            onPick(picked);
          }
        });
      });
    };

    renderList();
  }

  /**
   * Modal para configurar alternativeExerciseIds de um exercício da ficha
   */
  showConfigureAlternativesModal(container, planExercise, allExercises, catalogMap) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');
    const sourceMeta = catalogMap.get(planExercise.exerciseId);
    const suggestions = sourceMeta
      ? AlternativeExerciseService.getAlternatives(sourceMeta, allExercises, { limit: 12 }).alternatives
      : [];

    const selectedSet = new Set(planExercise.alternativeExerciseIds || []);

    const renderAlts = () => {
      modalBody.innerHTML = `
        <div class="modal-header-bar">
          <div>
            <span class="badge badge-primary" style="font-size:10px;">Configurar Alternativas</span>
            <h2 class="card-title mt-1">${esc(planExercise.name)}</h2>
          </div>
          <button id="btn-alts-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
            ${renderIcon('x', 16)}
          </button>
        </div>

        <p class="text-xs text-secondary mb-3">Marque as alternativas prioritárias que aparecerão primeiro ao substituir este exercício durante o treino:</p>

        <div class="flex flex-col gap-2 mb-4" style="max-height:48vh; overflow-y:auto;">
          ${suggestions.map((alt) => {
            const checked = selectedSet.has(alt.exerciseId);
            return `
              <label class="card card-secondary p-2 flex items-center gap-2" style="cursor:pointer;">
                <input type="checkbox" class="chk-alt-pick" value="${esc(alt.exerciseId)}" ${checked ? 'checked' : ''} style="width:18px;height:18px;">
                <div class="flex-1">
                  <div class="text-xs font-bold text-main">${esc(alt.exercise.name)}</div>
                  <div class="text-xs text-muted">${esc(alt.tierLabel)} • ${esc(CatalogService.getEquipmentLabel(alt.exercise.equipment))}</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>

        <div class="flex gap-2">
          <button type="button" id="btn-alts-cancel" class="btn btn-secondary flex-1">Cancelar</button>
          <button type="button" id="btn-alts-save" class="btn btn-primary flex-1">Salvar Alternativas (${selectedSet.size})</button>
        </div>
      `;

      modal.classList.add('active');
      const close = () => modal.classList.remove('active');
      document.getElementById('btn-alts-close')?.addEventListener('click', close);
      document.getElementById('btn-alts-cancel')?.addEventListener('click', close);

      modalBody.querySelectorAll('.chk-alt-pick').forEach((chk) => {
        chk.addEventListener('change', (e) => {
          if (e.target.checked) selectedSet.add(e.target.value);
          else selectedSet.delete(e.target.value);
          const saveBtn = document.getElementById('btn-alts-save');
          if (saveBtn) saveBtn.textContent = `Salvar Alternativas (${selectedSet.size})`;
        });
      });

      document.getElementById('btn-alts-save')?.addEventListener('click', () => {
        planExercise.alternativeExerciseIds = Array.from(selectedSet);
        this._markDirty();
        close();
        this.render(container);
      });
    };

    renderAlts();
  }

  /**
   * Modal de confirmação ao salvar nova versão da ficha (Seção 10)
   */
  async showSaveConfirmationModal(container, profile) {
    const validation = PlanRepository.validatePlanData(this.draft);
    if (!validation.valid) {
      return alert(`Corrija antes de salvar:\n• ${validation.errors.join('\n• ')}`);
    }

    const activeSession = await this.ctx.sessionRepo.getActiveSession(profile.id);
    const diffs = PlanAnalyticsService.computePlanDiff(this.originalSnapshot, this.draft);
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <h2 class="card-title">${this.isNew ? 'Confirmar Criação da Ficha' : `Salvar Nova Versão (v${(this.draft.version || 1) + 1})`}</h2>
        <button id="btn-saveconf-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>

      ${activeSession && activeSession.planId === this.draft.id ? `
        <div class="info-banner-box mb-3">
          <strong>Sessão em andamento preservada:</strong> Você possui um treino ativo desta ficha. Salvar a nova versão não alterará automaticamente sua sessão atual nem suas séries já registradas.
        </div>
      ` : ''}

      <div class="card card-secondary p-3 mb-3 text-xs">
        <strong class="block mb-1 text-primary">Resumo das alterações:</strong>
        <ul style="padding-left:16px;">
          ${diffs.map((d) => `<li>${esc(d)}</li>`).join('')}
        </ul>
      </div>

      <form id="save-version-form">
        <div class="form-group">
          <label class="form-label text-xs">Origem da Alteração</label>
          <select id="save-origin" class="input-field">
            <option value="${this.isNew ? PLAN_CHANGE_ORIGINS.MANUAL_CREATION : PLAN_CHANGE_ORIGINS.MANUAL_EDIT}">
              ${this.isNew ? 'Criação manual' : 'Edição manual'}
            </option>
            <option value="${PLAN_CHANGE_ORIGINS.PERSONAL_TRAINER}">Orientação de personal presencial</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label text-xs">Motivo da alteração (opcional)</label>
          <input type="text" id="save-reason" class="input-field" placeholder="Ex: Transformei ABC em ABCD, adicionei foco em ombros">
        </div>

        <div class="flex gap-2 mt-3">
          <button type="button" id="btn-saveconf-cancel" class="btn btn-secondary flex-1">Voltar</button>
          <button type="submit" class="btn btn-primary flex-1">Confirmar e Salvar</button>
        </div>
      </form>
    `;

    modal.classList.add('active');
    const close = () => modal.classList.remove('active');
    document.getElementById('btn-saveconf-close')?.addEventListener('click', close);
    document.getElementById('btn-saveconf-cancel')?.addEventListener('click', close);

    document.getElementById('save-version-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const origin = document.getElementById('save-origin').value;
      const reason = document.getElementById('save-reason').value.trim();

      try {
        const saved = await this.ctx.planRepo.savePlan(profile.id, this.draft, { origin, reason });
        this.draft = JSON.parse(JSON.stringify(saved));
        this.originalSnapshot = JSON.parse(JSON.stringify(saved));
        this.isNew = false;
        this.isDirty = false;
        close();
        alert(`Ficha "${saved.name}" salva com sucesso (Versão v${saved.version})!`);
        await this.render(container);
      } catch (err) {
        alert(`Erro ao salvar ficha: ${err.message}`);
      }
    });
  }

  /**
   * Modal de Histórico de Versões e Restauração (Seções 8.1 e 10)
   */
  async showVersionHistoryModal(container, profile) {
    const versions = await this.ctx.planRepo.getVersionHistory(profile.id, this.draft.id);
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <div>
          <h2 class="card-title">Histórico de Versões</h2>
          <span class="text-xs text-muted">${esc(this.draft.name)} • ${versions.length} versão(ões) salva(s)</span>
        </div>
        <button id="btn-ver-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>

      ${versions.length > 0 ? `
        <div class="flex flex-col gap-2" style="max-height:55vh; overflow-y:auto;">
          ${versions.map((v) => `
            <div class="card card-secondary p-3">
              <div class="flex items-center justify-between mb-1">
                <span class="badge ${v.version === this.draft.version ? 'badge-primary' : ''}">v${v.version}</span>
                <span class="text-xs text-muted">${new Date(v.changedAt).toLocaleString('pt-BR')}</span>
              </div>
              <div class="text-xs font-semibold text-main mb-1">
                Origem: ${esc(PLAN_ORIGIN_LABELS[v.origin] || v.origin)}
              </div>
              ${v.reason ? `<div class="text-xs text-secondary mb-1">Motivo: "${esc(v.reason)}"</div>` : ''}
              ${v.diffSummary?.length ? `
                <ul class="text-xs text-muted mb-2" style="padding-left:16px;">
                  ${v.diffSummary.map((line) => `<li>${esc(line)}</li>`).join('')}
                </ul>
              ` : ''}
              ${v.version !== this.draft.version ? `
                <button type="button" class="btn btn-secondary btn-xs btn-restore-ver" data-ver-id="${esc(v.id)}">
                  ${renderIcon('refreshCw', 12)} Restaurar v${v.version} (como nova versão)
                </button>
              ` : '<span class="text-xs text-primary font-bold">Versão atual</span>'}
            </div>
          `).join('')}
        </div>
      ` : '<p class="text-xs text-secondary">Nenhuma versão anterior registrada ainda.</p>'}
    `;

    modal.classList.add('active');
    document.getElementById('btn-ver-close')?.addEventListener('click', () => modal.classList.remove('active'));

    modalBody.querySelectorAll('.btn-restore-ver').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const verId = e.currentTarget.dataset.verId;
        if (!confirm('Restaurar esta versão? Uma nova versão será criada preservando todo o histórico.')) return;
        const restored = await this.ctx.planRepo.restoreVersion(profile.id, this.draft.id, verId);
        this.draft = JSON.parse(JSON.stringify(restored));
        this.originalSnapshot = JSON.parse(JSON.stringify(restored));
        this.isDirty = false;
        modal.classList.remove('active');
        alert(`Versão restaurada! Nova versão vigente: v${restored.version}.`);
        await this.render(container);
      });
    });
  }

  /**
   * Modal para exportar ficha modificada (JSON ou CSV)
   */
  showExportPlanModal() {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <h2 class="card-title">Exportar Ficha</h2>
        <button id="btn-exp-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>
      <p class="text-xs text-secondary mb-3">Exporte sua ficha modificada para backup, compartilhamento ou reimportação futura.</p>
      <div class="flex flex-col gap-2">
        <button id="btn-exp-plan-json" class="btn btn-primary btn-block">
          ${renderIcon('download', 16)} Baixar JSON Oficial (.json)
        </button>
        <button id="btn-exp-plan-csv" class="btn btn-secondary btn-block">
          ${renderIcon('download', 16)} Baixar Planilha CSV (.csv)
        </button>
      </div>
    `;

    modal.classList.add('active');
    document.getElementById('btn-exp-close')?.addEventListener('click', () => modal.classList.remove('active'));

    const slug = (this.draft.name || 'ficha').toLowerCase().replace(/[^a-z0-9]+/g, '-');

    document.getElementById('btn-exp-plan-json')?.addEventListener('click', () => {
      const jsonObj = ImportExportService.exportWorkoutPlanToJson(this.draft);
      const blob = new Blob([JSON.stringify(jsonObj, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `treine-me-${slug}-v${this.draft.version || 1}.json`;
      a.click();
      URL.revokeObjectURL(url);
      modal.classList.remove('active');
    });

    document.getElementById('btn-exp-plan-csv')?.addEventListener('click', () => {
      const csv = ImportExportService.exportWorkoutPlanToCsv(this.draft);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `treine-me-${slug}-v${this.draft.version || 1}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      modal.classList.remove('active');
    });
  }
}
