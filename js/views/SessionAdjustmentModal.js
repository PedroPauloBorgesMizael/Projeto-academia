import { renderIcon } from '../components/icons.js';
import { CatalogService } from '../services/CatalogService.js';
import { ImportExportService } from '../services/ImportExportService.js';

const esc = (v) => ImportExportService.sanitizeHtml(String(v ?? ''));

/**
 * Modais de Edição Temporária Durante o Treino (Seção 9)
 * - Ajustar séries previstas, repetições alvo, RIR alvo, descanso e rótulo de aparelho.
 * - Adicionar exercício temporário à sessão ativa (com busca no catálogo).
 * - Diferencia explicitamente alterações temporárias da sessão vs ficha permanente.
 */
export class SessionAdjustmentModal {
  /**
   * Abre editor temporário de prescrição para um exercício na sessão ativa
   */
  static openPrescriptionAdjust(ctx, session, sessionExercise, onComplete) {
    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');

    const isDuration = sessionExercise.recordType === 'duration' || sessionExercise.loadMode === 'duration';
    const completedCount = (sessionExercise.sets || []).filter((s) => s.completed).length;
    const p = sessionExercise.prescription || {};

    modalBody.innerHTML = `
      <div class="modal-header-bar">
        <div>
          <span class="badge badge-warning" style="font-size:10px;">Ajuste Temporário (Somente Hoje)</span>
          <h2 class="card-title mt-1">${esc(sessionExercise.exerciseName)}</h2>
        </div>
        <button id="btn-adj-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
          ${renderIcon('x', 16)}
        </button>
      </div>

      <p class="text-xs text-secondary mb-3">
        Estas alterações valem apenas para a sessão atual e não modificam automaticamente sua ficha para treinos futuros.
      </p>

      <form id="session-adj-form">
        <div class="grid-3">
          <div class="form-group">
            <label class="form-label text-xs">Séries totais (mín: ${Math.max(1, completedCount)})</label>
            <input type="number" id="adj-sets" class="input-field" min="${Math.max(1, completedCount)}" max="20" value="${sessionExercise.sets?.length || p.sets || 3}">
          </div>
          ${isDuration ? `
            <div class="form-group">
              <label class="form-label text-xs">Seg. mín</label>
              <input type="number" id="adj-dur-min" class="input-field" min="5" value="${p.durationSecondsMin ?? 30}">
            </div>
            <div class="form-group">
              <label class="form-label text-xs">Seg. máx</label>
              <input type="number" id="adj-dur-max" class="input-field" min="5" value="${p.durationSecondsMax ?? 60}">
            </div>
          ` : `
            <div class="form-group">
              <label class="form-label text-xs">Reps mín</label>
              <input type="number" id="adj-reps-min" class="input-field" min="1" value="${p.repsMin ?? 8}">
            </div>
            <div class="form-group">
              <label class="form-label text-xs">Reps máx</label>
              <input type="number" id="adj-reps-max" class="input-field" min="1" value="${p.repsMax ?? 12}">
            </div>
          `}
        </div>

        <div class="grid-3">
          <div class="form-group">
            <label class="form-label text-xs">RIR mín</label>
            <input type="number" step="0.5" id="adj-rir-min" class="input-field" min="0" max="6" value="${p.targetRirMin ?? 2}">
          </div>
          <div class="form-group">
            <label class="form-label text-xs">RIR máx</label>
            <input type="number" step="0.5" id="adj-rir-max" class="input-field" min="0" max="6" value="${p.targetRirMax ?? 3}">
          </div>
          <div class="form-group">
            <label class="form-label text-xs">Descanso (s)</label>
            <input type="number" step="15" id="adj-rest" class="input-field" min="0" value="${p.restSeconds ?? 90}">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label text-xs">Identificação da máquina/aparelho usado (opcional)</label>
          <input type="text" id="adj-eq-label" class="input-field" value="${esc(sessionExercise.equipmentLabel || '')}" placeholder="Ex: Polia azul, Máquina Technogym #3">
          <span class="text-xs text-muted">Evita comparar indevidamente cargas entre máquinas de modelos diferentes.</span>
        </div>

        <div class="flex gap-2 mt-3">
          <button type="button" id="btn-adj-cancel" class="btn btn-secondary flex-1">Cancelar</button>
          <button type="submit" class="btn btn-primary flex-1">Aplicar Hoje</button>
        </div>
      </form>
    `;

    modal.classList.add('active');
    const close = () => modal.classList.remove('active');
    document.getElementById('btn-adj-close')?.addEventListener('click', close);
    document.getElementById('btn-adj-cancel')?.addEventListener('click', close);

    document.getElementById('session-adj-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const patch = {
        sets: Math.max(Math.max(1, completedCount), parseInt(document.getElementById('adj-sets').value, 10) || 3),
        targetRirMin: parseFloat(document.getElementById('adj-rir-min').value),
        targetRirMax: parseFloat(document.getElementById('adj-rir-max').value),
        restSeconds: Math.max(0, parseInt(document.getElementById('adj-rest').value, 10) || 90)
      };

      if (isDuration) {
        patch.durationSecondsMin = Math.max(5, parseInt(document.getElementById('adj-dur-min').value, 10) || 30);
        patch.durationSecondsMax = Math.max(patch.durationSecondsMin, parseInt(document.getElementById('adj-dur-max').value, 10) || 60);
      } else {
        patch.repsMin = Math.max(1, parseInt(document.getElementById('adj-reps-min').value, 10) || 8);
        patch.repsMax = Math.max(patch.repsMin, parseInt(document.getElementById('adj-reps-max').value, 10) || 12);
      }

      const eqLabel = document.getElementById('adj-eq-label').value.trim();

      try {
        let updated = await ctx.sessionRepo.updateSessionExercisePrescription(
          session.profileId,
          session.id,
          sessionExercise.id,
          patch
        );
        if (eqLabel !== (sessionExercise.equipmentLabel || '')) {
          updated = await ctx.sessionRepo.setExerciseEquipmentLabel(
            session.profileId,
            session.id,
            sessionExercise.id,
            eqLabel
          );
          if (eqLabel) {
            await ctx.preferenceRepo.setEquipmentLabel(session.profileId, sessionExercise.exerciseId, eqLabel);
          }
        }
        close();
        if (onComplete) await onComplete(updated);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  /**
   * Abre seletor rápido do catálogo para adicionar um exercício temporário à sessão ativa
   */
  static async openAddExerciseToSession(ctx, session, onComplete) {
    const profile = await ctx.getActiveProfile();
    const allExercises = await ctx.exerciseRepo.getAvailableExercises(profile.id);
    const prefMap = await ctx.preferenceRepo.getAllPreferencesMap(profile.id);

    const modal = document.getElementById('app-modal');
    const modalBody = document.getElementById('modal-body');
    let query = '';
    let muscle = '';

    const renderPicker = () => {
      const list = CatalogService.filterExercises(allExercises, { query, muscle }, prefMap).slice(0, 30);
      modalBody.innerHTML = `
        <div class="modal-header-bar">
          <div>
            <span class="badge badge-warning" style="font-size:10px;">Somente nesta sessão</span>
            <h2 class="card-title mt-1">Adicionar Exercício ao Treino</h2>
          </div>
          <button id="btn-addex-close" class="btn btn-secondary btn-icon" style="width:36px;height:36px;min-width:36px;min-height:36px;">
            ${renderIcon('x', 16)}
          </button>
        </div>

        <div class="flex gap-2 mb-3">
          <input type="search" id="addex-search" class="input-field flex-1" value="${esc(query)}" placeholder="Pesquisar exercício...">
          <select id="addex-muscle" class="input-field" style="width:130px; padding:6px;">
            <option value="">Músculo</option>
            ${CatalogService.getValidMuscles().map((m) => `
              <option value="${m}" ${muscle === m ? 'selected' : ''}>${esc(CatalogService.getMuscleLabel(m))}</option>
            `).join('')}
          </select>
        </div>

        <div class="flex flex-col gap-2" style="max-height:50vh; overflow-y:auto;">
          ${list.map((ex) => `
            <div class="exercise-list-item btn-pick-temp-ex" data-exercise-id="${esc(ex.id)}">
              <div class="flex-1">
                <div class="font-bold text-sm text-main">${esc(ex.name)}</div>
                <div class="text-xs text-secondary">${esc(CatalogService.getMuscleLabel(ex.primaryMuscle))} • ${esc(CatalogService.getEquipmentLabel(ex.equipment))}</div>
              </div>
              <span class="btn btn-primary btn-xs">+ Add</span>
            </div>
          `).join('')}
        </div>
      `;

      modal.classList.add('active');
      document.getElementById('btn-addex-close')?.addEventListener('click', () => modal.classList.remove('active'));

      document.getElementById('addex-search')?.addEventListener('input', (e) => {
        query = e.target.value;
        const pos = e.target.selectionStart;
        renderPicker();
        const inp = document.getElementById('addex-search');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(pos, pos);
        }
      });

      document.getElementById('addex-muscle')?.addEventListener('change', (e) => {
        muscle = e.target.value;
        renderPicker();
      });

      modalBody.querySelectorAll('.btn-pick-temp-ex').forEach((row) => {
        row.addEventListener('click', async (e) => {
          const exId = e.currentTarget.dataset.exerciseId;
          const target = allExercises.find((i) => i.id === exId);
          if (!target) return;
          const updated = await ctx.sessionRepo.addTemporaryExercise(profile.id, session.id, target);
          modal.classList.remove('active');
          if (onComplete) await onComplete(updated);
        });
      });
    };

    renderPicker();
  }
}
