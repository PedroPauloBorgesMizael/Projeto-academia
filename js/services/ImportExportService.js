/**
 * Serviço de Importação e Exportação Polimórfico do Treine-me (Seções 31 e 32)
 * Suporta JSON Schemas oficiais, planilhas Excel XLSX (todas as abas) e arquivos CSV.
 * Previne ataques de XSS e CSV Formula Injection.
 */

export class ImportExportService {
  /**
   * Higieniza texto contra injeção de fórmulas no Excel/CSV e XSS
   * @param {any} val
   * @returns {string}
   */
  static sanitizeValue(val) {
    if (val === null || val === undefined) return '';
    let str = String(val).trim();
    // Prevenção de Formula Injection: se começar com = + - @ \t \r, prefixa com apóstrofo
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    return str;
  }

  /**
   * Remove tags HTML e scripts maliciosos para segurança no DOM
   * @param {string} str
   * @returns {string}
   */
  static sanitizeHtml(str) {
    if (!str || typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Detecta o tipo de carga recebida (JSON string ou objeto)
   * @param {string|object} input
   * @returns {{type: string, data: object, valid: boolean, errors: string[]}}
   */
  static detectAndValidateJson(input) {
    let parsed = input;
    if (typeof input === 'string') {
      try {
        parsed = JSON.parse(input);
      } catch (err) {
        return {
          type: 'unknown',
          data: null,
          valid: false,
          errors: [`JSON inválido: ${err.message}`]
        };
      }
    }

    if (!parsed || typeof parsed !== 'object') {
      return { type: 'unknown', data: null, valid: false, errors: ['O conteúdo não é um objeto JSON válido.'] };
    }

    const type = parsed.type;
    const errors = [];

    switch (type) {
      case 'personalization-package':
        if (!parsed.packageId) errors.push('Campo obrigatório ausente: packageId');
        if (!parsed.source) errors.push('Campo obrigatório ausente: source');
        if (!parsed.target) errors.push('Campo obrigatório ausente: target');
        break;

      case 'workout-plan':
        if (!parsed.name) errors.push('Campo obrigatório ausente: name');
        if (!Array.isArray(parsed.days) || parsed.days.length === 0) {
          errors.push('A ficha de treino deve conter ao menos 1 dia programado.');
        }
        break;

      case 'physical-assessment':
        if (!parsed.assessmentDate) errors.push('Campo obrigatório ausente: assessmentDate');
        break;

      case 'training-strategy':
        if (!parsed.split) errors.push('Campo obrigatório ausente: split');
        break;

      case 'training-update':
        if (!parsed.updateId) errors.push('Campo obrigatório ausente: updateId');
        if (!parsed.changes) errors.push('Campo obrigatório ausente: changes');
        break;

      case 'treine-me-backup':
        if (!parsed.backupId) errors.push('Campo obrigatório ausente: backupId');
        if (!parsed.stores && !parsed.cryptoMetadata) errors.push('Dados de backup ausentes ou corrompidos.');
        break;

      default:
        // Caso o usuário cole uma ficha sem o campo explícito "type", mas com estrutura de plano
        if (parsed.days && Array.isArray(parsed.days) && parsed.name) {
          parsed.type = 'workout-plan';
          parsed.schemaVersion = 1;
        } else {
          errors.push(`Tipo de arquivo não reconhecido ou ausente: "${type || 'desconhecido'}"`);
        }
        break;
    }

    return {
      type: parsed.type || 'unknown',
      data: parsed,
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Converte texto CSV em objeto de WorkoutPlan
   * @param {string} csvText
   * @param {string} planName
   * @returns {{plan: object, errors: string[]}}
   */
  static parseWorkoutPlanCsv(csvText, planName = 'Treino Importado via CSV') {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (lines.length === 0) {
      return { plan: null, errors: ['Arquivo CSV vazio ou sem linhas válidas.'] };
    }

    // Identifica se a primeira linha é cabeçalho
    let startIndex = 0;
    if (lines[0].toLowerCase().includes('diaid') || lines[0].toLowerCase().includes('exercicioid')) {
      startIndex = 1;
    }

    const daysMap = new Map();

    for (let i = startIndex; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      if (parts.length < 5) continue;

      const [diaId, diaNome, sequencia, exercicioId, exercicioNome, ordem, modoCarga, series, repsMin, repsMax, descansoSegundos, rirMin, rirMax, observacoes] = parts;

      if (!daysMap.has(diaId)) {
        daysMap.set(diaId, {
          id: diaId || `dia-${daysMap.size + 1}`,
          name: diaNome || `Treino ${daysMap.size + 1}`,
          sequence: Number(sequencia) || (daysMap.size + 1),
          exercises: []
        });
      }

      const dayObj = daysMap.get(diaId);
      dayObj.exercises.push({
        exerciseId: exercicioId || `ex-${Date.now()}`,
        name: exercicioNome || 'Exercício',
        loadMode: modoCarga || 'per-dumbbell',
        order: Number(ordem) || (dayObj.exercises.length + 1),
        prescription: {
          sets: Number(series) || 3,
          repsMin: repsMin ? Number(repsMin) : 8,
          repsMax: repsMax ? Number(repsMax) : 12,
          restSeconds: descansoSegundos ? Number(descansoSegundos) : 90,
          targetRirMin: rirMin ? Number(rirMin) : 2,
          targetRirMax: rirMax ? Number(rirMax) : 3
        },
        notes: observacoes || ''
      });
    }

    const plan = {
      schemaVersion: 1,
      type: 'workout-plan',
      planId: `csv-plan-${Date.now()}`,
      name: planName,
      description: 'Importado de arquivo CSV',
      durationWeeks: 8,
      phases: [],
      days: Array.from(daysMap.values())
    };

    return {
      plan,
      errors: plan.days.length > 0 ? [] : ['Nenhum exercício válido identificado no CSV.']
    };
  }

  /**
   * Converte Workbook do SheetJS (XLSX) nas 7 abas em um objeto WorkoutPlan
   * @param {object} workbook - Objeto retornado por XLSX.read()
   * @returns {{plan: object, errors: string[]}}
   */
  static parseWorkoutPlanExcel(workbook) {
    if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
      return { plan: null, errors: ['Planilha Excel vazia ou ilegível.'] };
    }

    const sheetNames = workbook.SheetNames.map((s) => s.toUpperCase());
    const errors = [];

    // Leitura da aba CONFIG
    let config = { nome: 'Treino Excel Importado', duracaoSemanas: 8 };
    const configIndex = sheetNames.indexOf('CONFIG');
    if (configIndex !== -1) {
      const ws = workbook.Sheets[workbook.SheetNames[configIndex]];
      const rows = typeof window !== 'undefined' && window.XLSX
        ? window.XLSX.utils.sheet_to_json(ws)
        : [];
      if (rows.length > 0) {
        config.nome = rows[0].Nome || rows[0].nome || config.nome;
        config.duracaoSemanas = Number(rows[0].DuracaoSemanas || rows[0].duracaoSemanas) || 8;
        config.descricao = rows[0].Descricao || '';
      }
    }

    // Leitura da aba DIAS
    const daysMap = new Map();
    const diasIndex = sheetNames.indexOf('DIAS');
    if (diasIndex !== -1) {
      const ws = workbook.Sheets[workbook.SheetNames[diasIndex]];
      const rows = typeof window !== 'undefined' && window.XLSX
        ? window.XLSX.utils.sheet_to_json(ws)
        : [];
      rows.forEach((r) => {
        const id = r.ID || r.id || `dia-${daysMap.size + 1}`;
        daysMap.set(String(id).toLowerCase(), {
          id: String(id).toLowerCase(),
          name: r.Nome || r.nome || `Treino ${id}`,
          sequence: Number(r.Sequencia || r.sequencia) || (daysMap.size + 1),
          suggestedWeekday: r.DiaSugerido !== undefined ? Number(r.DiaSugerido) : null,
          exercises: []
        });
      });
    }

    // Leitura da aba EXERCICIOS
    const exerciciosIndex = sheetNames.indexOf('EXERCICIOS');
    if (exerciciosIndex !== -1) {
      const ws = workbook.Sheets[workbook.SheetNames[exerciciosIndex]];
      const rows = typeof window !== 'undefined' && window.XLSX
        ? window.XLSX.utils.sheet_to_json(ws)
        : [];
      rows.forEach((r) => {
        const rawDiaId = String(r.DiaID || r.diaId || 'dia-1').toLowerCase();
        if (!daysMap.has(rawDiaId)) {
          daysMap.set(rawDiaId, {
            id: rawDiaId,
            name: `Treino ${rawDiaId}`,
            sequence: daysMap.size + 1,
            exercises: []
          });
        }
        const day = daysMap.get(rawDiaId);
        day.exercises.push({
          exerciseId: String(r.ExercicioID || r.exercicioId || 'exercicio-gerico').toLowerCase(),
          name: r.Nome || r.nome || 'Exercício',
          loadMode: r.ModoCarga || r.modoCarga || 'per-dumbbell',
          order: Number(r.Ordem || r.ordem) || (day.exercises.length + 1),
          prescription: {
            sets: Number(r.Series || r.series) || 3,
            repsMin: r.RepsMin !== undefined ? Number(r.RepsMin) : 8,
            repsMax: r.RepsMax !== undefined ? Number(r.RepsMax) : 12,
            durationSecondsMin: r.DuracaoMin ? Number(r.DuracaoMin) : null,
            durationSecondsMax: r.DuracaoMax ? Number(r.DuracaoMax) : null,
            restSeconds: Number(r.DescansoSegundos || r.descansoSegundos) || 90,
            targetRirMin: r.RirMin !== undefined ? Number(r.RirMin) : 2,
            targetRirMax: r.RirMax !== undefined ? Number(r.RirMax) : 3
          },
          alternativeExerciseIds: [],
          notes: r.Observacoes || r.observacoes || ''
        });
      });
    } else {
      errors.push('Aba obrigatória "EXERCICIOS" não encontrada na planilha.');
    }

    const plan = {
      schemaVersion: 1,
      type: 'workout-plan',
      planId: `excel-plan-${Date.now()}`,
      name: config.nome,
      description: config.descricao || 'Importado de planilha Excel',
      durationWeeks: config.duracaoSemanas,
      phases: [],
      days: Array.from(daysMap.values())
    };

    return {
      plan,
      errors: plan.days.length > 0 ? errors : ['Nenhum dia ou exercício encontrado na planilha.']
    };
  }

  /**
   * Exporta ficha de treino em formato JSON compatível com workout-plan.schema.json
   * Preserva todas as edições, alternativas, séries de aquecimento e observações.
   * @param {object} plan
   * @returns {object}
   */
  static exportWorkoutPlanToJson(plan) {
    return {
      schemaVersion: 1,
      type: 'workout-plan',
      planId: plan.planId || plan.id || `plan-${Date.now()}`,
      profileId: null, // Não expõe ID interno ao exportar para compartilhamento/reimportação
      version: plan.version || 1,
      name: plan.name || 'Ficha de Treino',
      description: plan.description || '',
      durationWeeks: plan.durationWeeks || 8,
      weeklyFrequency: plan.weeklyFrequency || (plan.days?.length || 3),
      startDate: plan.startDate || null,
      endDate: plan.endDate || null,
      isActive: true,
      phases: Array.isArray(plan.phases) ? plan.phases : [],
      days: (plan.days || []).map((day, dIdx) => ({
        id: day.id || `dia-${dIdx + 1}`,
        name: day.name || `Treino ${dIdx + 1}`,
        sequence: day.sequence || (dIdx + 1),
        suggestedWeekday: day.suggestedWeekday !== undefined ? day.suggestedWeekday : null,
        muscleFocus: day.muscleFocus || '',
        exercises: (day.exercises || []).map((ex, eIdx) => ({
          exerciseId: ex.exerciseId,
          name: ex.name,
          loadMode: ex.loadMode || 'per-dumbbell',
          order: ex.order || (eIdx + 1),
          prescription: {
            warmupSets: ex.prescription?.warmupSets ?? 0,
            sets: ex.prescription?.sets ?? 3,
            repsMin: ex.prescription?.repsMin ?? null,
            repsMax: ex.prescription?.repsMax ?? null,
            durationSecondsMin: ex.prescription?.durationSecondsMin ?? null,
            durationSecondsMax: ex.prescription?.durationSecondsMax ?? null,
            targetRirMin: ex.prescription?.targetRirMin ?? null,
            targetRirMax: ex.prescription?.targetRirMax ?? null,
            restSeconds: ex.prescription?.restSeconds ?? 90
          },
          alternativeExerciseIds: Array.isArray(ex.alternativeExerciseIds) ? [...ex.alternativeExerciseIds] : [],
          notes: ex.notes || '',
          personalNotes: ex.personalNotes || ''
        }))
      }))
    };
  }

  /**
   * Aplica um objeto training-update sobre uma ficha existente (sem perder integridade)
   * @param {object} currentPlan
   * @param {object} trainingUpdate
   * @param {Map<string, object>} [catalogMap]
   * @returns {object} Nova estrutura de ficha pronta para versionamento no PlanRepository
   */
  static applyTrainingUpdateToPlan(currentPlan, trainingUpdate, catalogMap = new Map()) {
    if (trainingUpdate?.changes?.newWorkoutPlan) {
      return {
        ...trainingUpdate.changes.newWorkoutPlan,
        id: currentPlan?.id || trainingUpdate.changes.newWorkoutPlan.planId,
        planId: currentPlan?.planId || currentPlan?.id || trainingUpdate.changes.newWorkoutPlan.planId
      };
    }

    const updated = JSON.parse(JSON.stringify(currentPlan));
    const mods = trainingUpdate?.changes?.exerciseModifications || [];

    for (const mod of mods) {
      const day = (updated.days || []).find((d) => d.id === mod.dayId) || updated.days?.[0];
      if (!day) continue;

      if (mod.action === 'replace') {
        const idx = day.exercises.findIndex((e) => e.exerciseId === mod.targetExerciseId);
        if (idx !== -1 && mod.newExerciseId) {
          const meta = catalogMap.get(mod.newExerciseId);
          day.exercises[idx] = {
            ...day.exercises[idx],
            exerciseId: mod.newExerciseId,
            name: meta?.name || mod.newExerciseId,
            loadMode: meta?.loadMode || day.exercises[idx].loadMode,
            prescription: mod.newPrescription ? { ...day.exercises[idx].prescription, ...mod.newPrescription } : day.exercises[idx].prescription
          };
        }
      } else if (mod.action === 'remove') {
        day.exercises = day.exercises.filter((e) => e.exerciseId !== mod.targetExerciseId);
      } else if (mod.action === 'add' && mod.newExerciseId) {
        const meta = catalogMap.get(mod.newExerciseId);
        day.exercises.push({
          exerciseId: mod.newExerciseId,
          name: meta?.name || mod.newExerciseId,
          loadMode: meta?.loadMode || 'per-dumbbell',
          order: day.exercises.length + 1,
          prescription: mod.newPrescription || { sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
          alternativeExerciseIds: meta?.alternatives?.slice(0, 3) || [],
          notes: mod.reason || ''
        });
      } else if ((mod.action === 'adjust-volume' || mod.action === 'adjust-intensity') && mod.newPrescription) {
        const target = day.exercises.find((e) => e.exerciseId === mod.targetExerciseId);
        if (target) {
          target.prescription = { ...target.prescription, ...mod.newPrescription };
        }
      }
    }

    return updated;
  }

  /**
   * Exporta ficha de treino em formato CSV seguro
   * @param {object} plan
   * @returns {string}
   */
  static exportWorkoutPlanToCsv(plan) {
    const headers = [
      'diaId', 'diaNome', 'sequencia', 'exercicioId', 'exercicioNome',
      'ordem', 'modoCarga', 'series', 'repsMin', 'repsMax', 'descansoSegundos',
      'rirMin', 'rirMax', 'observacoes'
    ];
    const lines = [headers.join(',')];

    (plan.days || []).forEach((day) => {
      (day.exercises || []).forEach((ex) => {
        const row = [
          ImportExportService.sanitizeValue(day.id),
          ImportExportService.sanitizeValue(day.name),
          day.sequence,
          ImportExportService.sanitizeValue(ex.exerciseId),
          ImportExportService.sanitizeValue(ex.name),
          ex.order || 1,
          ImportExportService.sanitizeValue(ex.loadMode || 'per-dumbbell'),
          ex.prescription?.sets || 3,
          ex.prescription?.repsMin || 8,
          ex.prescription?.repsMax || 12,
          ex.prescription?.restSeconds || 90,
          ex.prescription?.targetRirMin || 2,
          ex.prescription?.targetRirMax || 3,
          ImportExportService.sanitizeValue(ex.notes || '')
        ];
        lines.push(row.join(','));
      });
    });

    return lines.join('\n');
  }
}
