import { renderIcon } from '../components/icons.js';
import { CatalogService } from '../services/CatalogService.js';
import { AlternativeExerciseService } from '../services/AlternativeExerciseService.js';
import { ExerciseHistoryService } from '../services/ExerciseHistoryService.js';
import { ImportExportService } from '../services/ImportExportService.js';

const esc = (v) => ImportExportService.sanitizeHtml(String(v ?? ''));

/**
 * Modal de Substituição Inteligente durante Sessão Ativa (Seções 5, 6 e 7)
 * - Mostra exercício original, alternativas recomendadas por nível de equivalência,
 *   grupo muscular, equipamento, imagem, histórico individual da alternativa e diferenças de execução.
 * - Pesquisa no catálogo completo (nativos + personalizados).
 * - Opções A (Somente neste treino), B (Alterar também minha ficha — nova versão) e C (Manter como alternativa favorita).
 * - Preserva séries concluídas e oferece fazer apenas as séries restantes.
 * - Solicita ajuste explícito quando há incompatibilidade de modalidade (reps <-> duration).
 */
export class SubstitutionModal {
  static async open(ctx, session, sessionExercise, onComplete) {
    const profile = await ctx.getActiveProfile();
    const allExercises = await ctx.exerciseRepo.getAvailableExercises(profile.id);
    const catalogMap = new Map(allExercises.map((e) => [e.id, e]));
    const prefMap = await ctx.preferenceRepo.getAllPreferencesMap(profile.id);
    const sessionsHistory = await ctx.sessionRepo.getSessionHistory(profile.id);
    const prs = await ctx.bodyRepo.getPersonalRecords(profile.id);
    const painIds = ExerciseHistoryService.getExercisesWithRecentPain(sessionsHistory);

    const sourceMeta = catalogMap.get(sessionExercise.exerciseId) || {
      id: sessionExercise.exerciseId,
      name: sessionExercise.exerciseName,
      primaryMuscle: 'peitoral',
      equipment: 'outros',
      movementPattern: '',
      loadMode: sessionExercise.loadMode || 'per-dumbbell',
      recordType: sessionExercise.recordType || 'reps',
      alternatives: sessionExercise.alternativeExerciseIds || [],
      image: 'assets/exercises/placeholder.svg'
    };

    const hasPainInCurrent = (sessionExercise.sets || []).some((s) => Boolean(s.painReported));
    const altResult = AlternativeExerciseService.getAlternatives(sourceMeta, allExercises, {
      prescribedAlternativeIds: sessionExercise.alternativeExerciseIds || [],
      profile,
      preferencesMap: prefMap,
      painExerciseIds: painIds,
      hasPainContext: hasPainInCurrent,
      limit: 12
    });

    // Verifica se o exercício atual já foi substituído, oferecendo atalho de retorno ao exercício original
    const canReturnToOriginal = Boolean(
      sessionExercise.originalExerciseId &&
      sessionExercise.originalExerciseId !== sessionExercise.exerciseId &&
      catalogMap.has(sessionExercise.originalExerciseId)
    );
    const originalExMeta = canReturnToOriginal ? catalogMap.get(sessionExercise.originalExerciseId) : null;

    const completedCount = (sessionExercise.sets || []).filter((s) => s.completed).length;
    const remainingCount = Math.max(1, (sessionExercise.sets || []).filter((s) => !s.completed).length || 1);

    const state = {
      searchQuery: '',
      selectedExercise: null
    };

    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    const renderListStep = () => {
      const searchMode = state.searchQuery.trim().length > 0;
      const displayedList = searchMode
        ? CatalogService.filterExercises(allExercises, { query: state.searchQuery }, prefMap)
          .filter((e) => e.id !== sessionExercise.exerciseId)
          .slice(0, 25)
          .map((e) => ({
            exercise: e,
            exerciseId: e.id,
            tier: e.primaryMuscle === sourceMeta.primaryMuscle ? 'same-muscle' : 'movement-adaptation',
            tierLabel: e.primaryMuscle === sourceMeta.primaryMuscle ? 'Catálogo (mesmo grupo)' : 'Catálogo completo',
            justification: `${CatalogService.getMuscleLabel(e.primaryMuscle)} • ${CatalogService.getEquipmentLabel(e.equipment)}`,
            executionDiffNotes: AlternativeExerciseService._buildExecutionDiffNotes(sourceMeta, e)
          }))
        : altResult.alternatives;

      modalBody.innerHTML = `
        <div class="modal-header-bar">
          <div>
            <span class="badge badge-primary" style="font-size:10px;">Substituir Exercício</span>
            <h2 class="card-title mt-1">${esc(sessionExercise.exerciseName)}</h2>
            <span class="text-xs text-muted">
              ${esc(CatalogService.getMuscleLabel(sourceMeta.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(sourceMeta.equipment))}
              ${completedCount > 0 ? ` • ${completedCount} série(s) já concluída(s) preservada(s)` : ''}
            </span>
          </div>
          <button id="btn-sub-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
            ${renderIcon('x', 16)}
          </button>
        </div>

        ${altResult.safetyNotice ? `
          <div class="safety-alert-box mb-3">${esc(altResult.safetyNotice)}</div>
        ` : ''}

        ${completedCount > 0 ? `
          <div class="info-banner-box mb-3">
            <strong>Séries concluídas protegidas:</strong> Suas ${completedCount} série(s) já concluídas em <strong>${esc(sessionExercise.exerciseName)}</strong> permanecerão intactas no histórico original. O substituto receberá apenas as séries restantes (${remainingCount}).
          </div>
        ` : ''}

        ${canReturnToOriginal ? `
          <button id="btn-sub-return-original" class="btn btn-secondary btn-block mb-3" style="border-color:var(--primary); color:var(--primary);">
            ${renderIcon('refreshCw', 15)} Voltar ao exercício original: ${esc(originalExMeta.name)}
          </button>
        ` : ''}

        <div class="form-group" style="margin-bottom: 12px;">
          <input
            type="search"
            id="sub-search-input"
            class="input-field"
            value="${esc(state.searchQuery)}"
            placeholder="Pesquisar em todo o catálogo (${allExercises.length} exercícios)..."
          >
        </div>

        <div class="text-xs text-muted font-bold uppercase mb-2 tracking-wider">
          ${searchMode ? `Resultados no Catálogo (${displayedList.length})` : `Alternativas Recomendadas (${displayedList.length})`}
        </div>

        <div class="flex flex-col gap-2" style="max-height:46vh; overflow-y:auto;">
          ${displayedList.length > 0 ? displayedList.map((item) => {
            const ex = item.exercise;
            const hist = ExerciseHistoryService.getExerciseHistory(ex.id, sessionsHistory, prs, null, ex, prefMap.get(ex.id));
            const histSummary = hist.isFirstExecution
              ? 'Primeira execução (sem carga anterior)'
              : `Última: ${hist.lastSessionDate} • ${hist.lastWeight !== null ? `${hist.lastWeight} kg` : (hist.lastDurationSeconds ? `${hist.lastDurationSeconds}s` : 'Corporal')}${hist.lastAvgReps ? ` × ${hist.lastAvgReps} reps` : ''}`;

            return `
              <div class="card p-3 btn-sub-pick" data-exercise-id="${esc(ex.id)}" style="cursor:pointer;">
                <div class="flex gap-3 items-center">
                  <img src="${esc(ex.image || 'assets/exercises/placeholder.svg')}" alt="${esc(ex.name)}" class="exercise-thumb">
                  <div class="flex-1" style="min-width:0;">
                    <div class="flex items-center gap-1 flex-wrap">
                      <span class="font-bold text-sm text-main">${esc(ex.name)}</span>
                      <span class="badge tier-badge-${item.tier}" style="font-size:9px;">${esc(item.tierLabel)}</span>
                    </div>
                    <div class="text-xs text-secondary mt-1">${esc(item.justification)}</div>
                    <div class="text-xs text-primary mt-1">${esc(histSummary)}</div>
                    ${item.limitationWarning ? `<div class="text-xs text-warning mt-1">⚠ ${esc(item.limitationWarning)}</div>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('') : `
            <div class="text-center py-4 text-xs text-secondary">Nenhum exercício encontrado para sua busca.</div>
          `}
        </div>
      `;

      modal.classList.add('active');

      document.getElementById('btn-sub-close')?.addEventListener('click', () => modal.classList.remove('active'));

      document.getElementById('sub-search-input')?.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        const pos = e.target.selectionStart;
        renderListStep();
        const inp = document.getElementById('sub-search-input');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(pos, pos);
        }
      });

      document.getElementById('btn-sub-return-original')?.addEventListener('click', () => {
        state.selectedExercise = originalExMeta;
        renderConfirmStep();
      });

      modalBody.querySelectorAll('.btn-sub-pick').forEach((card) => {
        card.addEventListener('click', (e) => {
          const pickedId = e.currentTarget.dataset.exerciseId;
          const picked = catalogMap.get(pickedId);
          if (picked) {
            state.selectedExercise = picked;
            renderConfirmStep();
          }
        });
      });
    };

    const renderConfirmStep = () => {
      const target = state.selectedExercise;
      const isDuration = target.recordType === 'duration' || target.loadMode === 'duration';
      const modalityIncompatible = !CatalogService.areModalitiesCompatible(sourceMeta, target);
      const diffNotes = AlternativeExerciseService._buildExecutionDiffNotes(sourceMeta, target);
      const targetPref = prefMap.get(target.id) || {};
      const targetHist = ExerciseHistoryService.getExerciseHistory(target.id, sessionsHistory, prs, null, target, targetPref);

      const defaultSets = completedCount > 0 ? remainingCount : (sessionExercise.prescription?.sets || 3);
      const defaultRepsMin = isDuration ? '' : (sessionExercise.prescription?.repsMin || 8);
      const defaultRepsMax = isDuration ? '' : (sessionExercise.prescription?.repsMax || 12);
      const defaultDurMin = isDuration ? (sessionExercise.prescription?.durationSecondsMin || 30) : '';
      const defaultDurMax = isDuration ? (sessionExercise.prescription?.durationSecondsMax || 60) : '';
      const defaultRirMin = sessionExercise.prescription?.targetRirMin ?? 2;
      const defaultRirMax = sessionExercise.prescription?.targetRirMax ?? 3;
      const defaultRest = sessionExercise.prescription?.restSeconds ?? 90;

      modalBody.innerHTML = `
        <div class="modal-header-bar">
          <div>
            <span class="badge badge-primary" style="font-size:10px;">Confirmar Substituição</span>
            <h2 class="card-title mt-1">${esc(target.name)}</h2>
            <span class="text-xs text-muted">${esc(CatalogService.getMuscleLabel(target.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(target.equipment))} • ${esc(CatalogService.getLoadModeLabel(target.loadMode))}</span>
          </div>
          <button id="btn-sub-back" class="btn btn-secondary btn-sm">
            ${renderIcon('chevronLeft', 14)} Voltar
          </button>
        </div>

        <!-- Histórico independente do substituto -->
        <div class="card card-secondary p-3 mb-3">
          <div class="text-xs uppercase font-bold text-primary mb-1">Histórico Independente de ${esc(target.name)}</div>
          ${targetHist.isFirstExecution ? `
            <p class="text-xs text-secondary">Primeira execução registrada para este exercício. As cargas serão iniciadas em branco (não copiamos carga do exercício anterior).</p>
          ` : `
            <p class="text-xs text-main">
              Última execução em <strong>${esc(targetHist.lastSessionDate)}</strong>:
              <strong>${targetHist.lastWeight !== null ? `${targetHist.lastWeight} kg` : (targetHist.lastDurationSeconds ? `${targetHist.lastDurationSeconds}s` : 'Peso corporal')}</strong>
              ${targetHist.lastAvgReps ? ` × ${targetHist.lastAvgReps} reps` : ''}
              ${targetHist.personalRecord ? ` • PR: ${targetHist.personalRecord.weightKg} kg × ${targetHist.personalRecord.reps}` : ''}
            </p>
          `}
        </div>

        ${modalityIncompatible ? `
          <div class="safety-alert-box mb-3">
            <strong>Atenção — Mudança de modalidade (${isDuration ? 'Repetições → Duração' : 'Duração → Repetições'}):</strong>
            Ajuste explicitamente os parâmetros abaixo antes de confirmar. Não copiamos repetições para tempo automaticamente.
          </div>
        ` : ''}

        ${diffNotes.length > 0 ? `
          <div class="info-banner-box mb-3">
            <strong>Diferenças de execução:</strong>
            <ul style="padding-left:16px; margin-top:4px;">
              ${diffNotes.map((n) => `<li>${esc(n)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        <form id="sub-confirm-form">
          <!-- Opções A, B e C -->
          <div class="form-group">
            <label class="form-label">Como deseja aplicar esta substituição?</label>
            <div class="flex flex-col gap-2">
              <label class="card p-3 flex items-center gap-2" style="cursor:pointer;">
                <input type="radio" name="sub-scope" value="session" checked style="width:18px;height:18px;">
                <div>
                  <div class="text-sm font-bold text-main">Opção A — Somente neste treino</div>
                  <div class="text-xs text-secondary">Aplica apenas à sessão atual; sua ficha original permanece inalterada.</div>
                </div>
              </label>

              ${session.planId ? `
                <label class="card p-3 flex items-center gap-2" style="cursor:pointer;">
                  <input type="radio" name="sub-scope" value="permanent" style="width:18px;height:18px;">
                  <div>
                    <div class="text-sm font-bold text-main">Opção B — Alterar também minha ficha</div>
                    <div class="text-xs text-secondary">Aplica agora e cria nova versão da ficha preservando a versão anterior.</div>
                  </div>
                </label>
              ` : ''}

              <label class="card p-3 flex items-center gap-2" style="cursor:pointer;">
                <input type="radio" name="sub-scope" value="favorite" style="width:18px;height:18px;">
                <div>
                  <div class="text-sm font-bold text-main">Opção C — Manter como alternativa favorita</div>
                  <div class="text-xs text-secondary">Usa nesta sessão e salva como sua alternativa preferida sem alterar a ficha.</div>
                </div>
              </label>
            </div>
          </div>

          <!-- Prescrição editável antes de confirmar -->
          <div class="card card-secondary p-3 mb-3">
            <div class="text-xs uppercase font-bold text-secondary mb-2">
              Prescrição para ${esc(target.name)} ${completedCount > 0 ? `(restam ${remainingCount} séries)` : ''}
            </div>
            <div class="grid-3">
              <div class="form-group" style="margin-bottom:8px;">
                <label class="form-label text-xs">Séries</label>
                <input type="number" id="sub-sets" class="input-field" min="1" max="15" value="${defaultSets}" style="min-height:40px; padding:6px 8px;">
              </div>
              ${isDuration ? `
                <div class="form-group" style="margin-bottom:8px;">
                  <label class="form-label text-xs">Seg. mín</label>
                  <input type="number" id="sub-dur-min" class="input-field" min="5" value="${defaultDurMin}" style="min-height:40px; padding:6px 8px;">
                </div>
                <div class="form-group" style="margin-bottom:8px;">
                  <label class="form-label text-xs">Seg. máx</label>
                  <input type="number" id="sub-dur-max" class="input-field" min="5" value="${defaultDurMax}" style="min-height:40px; padding:6px 8px;">
                </div>
              ` : `
                <div class="form-group" style="margin-bottom:8px;">
                  <label class="form-label text-xs">Reps mín</label>
                  <input type="number" id="sub-reps-min" class="input-field" min="1" value="${defaultRepsMin}" style="min-height:40px; padding:6px 8px;">
                </div>
                <div class="form-group" style="margin-bottom:8px;">
                  <label class="form-label text-xs">Reps máx</label>
                  <input type="number" id="sub-reps-max" class="input-field" min="1" value="${defaultRepsMax}" style="min-height:40px; padding:6px 8px;">
                </div>
              `}
            </div>
            <div class="grid-3">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label text-xs">RIR mín</label>
                <input type="number" step="0.5" id="sub-rir-min" class="input-field" min="0" max="6" value="${defaultRirMin}" style="min-height:40px; padding:6px 8px;">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label text-xs">RIR máx</label>
                <input type="number" step="0.5" id="sub-rir-max" class="input-field" min="0" max="6" value="${defaultRirMax}" style="min-height:40px; padding:6px 8px;">
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label text-xs">Descanso (s)</label>
                <input type="number" id="sub-rest" class="input-field" min="0" step="15" value="${defaultRest}" style="min-height:40px; padding:6px 8px;">
              </div>
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label class="form-label text-xs">Motivo da substituição (opcional)</label>
              <input type="text" id="sub-reason" class="input-field" placeholder="Ex: Máquina ocupada, preferência">
            </div>
            <div class="form-group">
              <label class="form-label text-xs">Aparelho / Máquina (opcional)</label>
              <input type="text" id="sub-equipment-label" class="input-field" value="${esc(targetPref.equipmentLabel || '')}" placeholder="Ex: Matrix #2, Hammer">
            </div>
          </div>

          <div class="flex gap-2 mt-3">
            <button type="button" id="btn-sub-cancel" class="btn btn-secondary flex-1">Cancelar</button>
            <button type="submit" class="btn btn-primary flex-1">Confirmar Substituição</button>
          </div>
        </form>
      `;

      document.getElementById('btn-sub-back')?.addEventListener('click', () => renderListStep());
      document.getElementById('btn-sub-cancel')?.addEventListener('click', () => modal.classList.remove('active'));

      document.getElementById('sub-confirm-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const scope = modalBody.querySelector('input[name="sub-scope"]:checked')?.value || 'session';
        const reason = document.getElementById('sub-reason').value.trim();
        const equipmentLabel = document.getElementById('sub-equipment-label').value.trim();

        const adjustedPrescription = {
          sets: Math.max(1, parseInt(document.getElementById('sub-sets').value, 10) || defaultSets),
          targetRirMin: parseFloat(document.getElementById('sub-rir-min').value),
          targetRirMax: parseFloat(document.getElementById('sub-rir-max').value),
          restSeconds: Math.max(0, parseInt(document.getElementById('sub-rest').value, 10) || 90)
        };

        if (isDuration) {
          adjustedPrescription.durationSecondsMin = Math.max(5, parseInt(document.getElementById('sub-dur-min').value, 10) || 30);
          adjustedPrescription.durationSecondsMax = Math.max(adjustedPrescription.durationSecondsMin, parseInt(document.getElementById('sub-dur-max').value, 10) || 60);
          adjustedPrescription.repsMin = null;
          adjustedPrescription.repsMax = null;
        } else {
          adjustedPrescription.repsMin = Math.max(1, parseInt(document.getElementById('sub-reps-min').value, 10) || 8);
          adjustedPrescription.repsMax = Math.max(adjustedPrescription.repsMin, parseInt(document.getElementById('sub-reps-max').value, 10) || 12);
          adjustedPrescription.durationSecondsMin = null;
          adjustedPrescription.durationSecondsMax = null;
        }

        try {
          const { session: updatedSession, substitutionEvent } = await ctx.sessionRepo.substituteExercise(
            profile.id,
            session.id,
            sessionExercise.id,
            target,
            {
              scope,
              reason,
              adjustedPrescription,
              keepOnlyRemainingSets: completedCount > 0,
              equipmentLabel
            }
          );

          // Registra no histórico de substituições do perfil
          await ctx.preferenceRepo.logSubstitution(profile.id, substitutionEvent);

          if (equipmentLabel) {
            await ctx.preferenceRepo.setEquipmentLabel(profile.id, target.id, equipmentLabel);
          }

          // Opção B: altera também a ficha criando nova versão
          if (scope === 'permanent' && session.planId) {
            const fullPlanPrescription = {
              ...adjustedPrescription,
              sets: completedCount > 0 ? (sessionExercise.originalPrescription?.sets || adjustedPrescription.sets + completedCount) : adjustedPrescription.sets
            };
            await ctx.planRepo.applyPermanentSubstitution(
              profile.id,
              session.planId,
              session.dayId,
              sessionExercise.originalExerciseId || sessionExercise.exerciseId,
              target,
              fullPlanPrescription,
              reason
            );
          }

          // Opção C: salva como alternativa favorita para futuras sessões sem alterar a ficha
          if (scope === 'favorite') {
            await ctx.preferenceRepo.addPreferredAlternative(
              profile.id,
              sessionExercise.originalExerciseId || sessionExercise.exerciseId,
              target.id
            );
          }

          modal.classList.remove('active');
          if (onComplete) await onComplete(updatedSession);
        } catch (err) {
          alert(`Não foi possível substituir: ${err.message}`);
        }
      });
    };

    renderListStep();
  }
}
