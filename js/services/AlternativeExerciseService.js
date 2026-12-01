import { CatalogService } from './CatalogService.js';

/**
 * Mapa de padrões de movimento adjacentes/adaptáveis (nunca classificados como equivalência direta).
 */
const ADJACENT_MOVEMENT_PATTERNS = {
  'empurrar-horizontal': ['empurrar-inclinado', 'empurrar-declinado'],
  'empurrar-inclinado': ['empurrar-horizontal', 'empurrar-vertical'],
  'empurrar-declinado': ['empurrar-horizontal'],
  'empurrar-vertical': ['empurrar-inclinado', 'flexao-ombros'],
  'flexao-ombros': ['empurrar-vertical'],
  'puxar-horizontal': ['puxar-vertical'],
  'puxar-vertical': ['puxar-horizontal'],
  'agachamento': ['avanco-unilateral'],
  'avanco-unilateral': ['agachamento'],
  'dobradica-quadril': ['extensao-quadril', 'extensao-tronco'],
  'extensao-quadril': ['dobradica-quadril'],
  'flexao-tronco': ['estabilizacao-tronco'],
  'estabilizacao-tronco': ['flexao-tronco', 'rotacao-tronco'],
  'rotacao-tronco': ['estabilizacao-tronco'],
  'extensao-tronco': ['dobradica-quadril', 'estabilizacao-tronco']
};

export const ALTERNATIVE_TIER_LABELS = {
  'direct': 'Equivalência direta',
  'different-equipment': 'Equipamento diferente',
  'movement-adaptation': 'Adaptação de movimento',
  'same-muscle': 'Mesmo grupo muscular'
};

export const SAFETY_PAIN_NOTICE =
  'Atenção: relato de dor identificado. Substituições de exercício não configuram diagnóstico nem garantem segurança clínica. Caso sinta dor articular ou aguda, interrompa o exercício e procure avaliação profissional.';

/**
 * Serviço de Alternativas Inteligentes (Seção 5)
 * Classifica e ranqueia alternativas coerentes respeitando biomecânica, prescrição da ficha,
 * equipamentos disponíveis, favoritos, evitados, limitações e relatos de dor.
 */
export class AlternativeExerciseService {
  /**
   * Retorna alternativas recomendadas para um exercício fonte
   * @param {object} sourceExercise - Exercício original (do catálogo ou customizado)
   * @param {object[]} catalog - Catálogo completo disponível ao perfil (nativos + customizados do perfil)
   * @param {object} [context] - Contexto do usuário e da ficha
   * @param {string[]} [context.prescribedAlternativeIds] - Alternativas expressamente prescritas na ficha/IA
   * @param {object|null} [context.profile] - Perfil ativo (availableEquipment, limitations, preferences)
   * @param {Map<string, object>|null} [context.preferencesMap] - Mapa de preferências por exerciseId
   * @param {Set<string>|null} [context.painExerciseIds] - Conjunto de exerciseIds com dor recente
   * @param {boolean} [context.hasPainContext] - Se a substituição atual envolve relato de dor
   * @param {number} [context.limit] - Limite máximo de sugestões retornadas (padrão 12)
   * @returns {{alternatives: object[], safetyNotice: string|null, totalFound: number}}
   */
  static getAlternatives(sourceExercise, catalog = [], context = {}) {
    if (!sourceExercise || !Array.isArray(catalog)) {
      return { alternatives: [], safetyNotice: null, totalFound: 0 };
    }

    const sourceId = sourceExercise.id || sourceExercise.exerciseId;
    const prescribedIds = new Set(context.prescribedAlternativeIds || []);
    const sourcePref = context.preferencesMap?.get(sourceId) || null;
    const userPreferredAltIds = new Set(sourcePref?.preferredAlternativeIds || []);
    const catalogCuratedIds = new Set(sourceExercise.alternatives || []);
    const painExerciseIds = context.painExerciseIds instanceof Set ? context.painExerciseIds : new Set();

    const availableEquipments = new Set(
      (context.profile?.availableEquipment || []).map((eq) => CatalogService.normalizeEquipment(eq))
    );
    const hasEquipmentFilter = availableEquipments.size > 0 && !availableEquipments.has('academia-completa');
    const limitationsNorm = (context.profile?.limitations || []).map((l) => CatalogService.normalizeText(l));

    const sourceEq = CatalogService.normalizeEquipment(sourceExercise.equipment);
    const sourcePattern = sourceExercise.movementPattern || '';
    const adjacentPatterns = new Set(ADJACENT_MOVEMENT_PATTERNS[sourcePattern] || []);

    const candidates = [];

    for (const candidate of catalog) {
      const candId = candidate.id || candidate.exerciseId;
      if (!candId || candId === sourceId) continue;

      const isPrescribed = prescribedIds.has(candId);
      const isUserPreferredAlt = userPreferredAltIds.has(candId);
      const isCatalogCurated = catalogCuratedIds.has(candId);
      const samePrimaryMuscle = candidate.primaryMuscle === sourceExercise.primaryMuscle;

      // Só avalia candidatos do mesmo grupo muscular principal OU expressamente prescritos/preferidos/curados
      if (!samePrimaryMuscle && !isPrescribed && !isUserPreferredAlt && !isCatalogCurated) {
        continue;
      }

      const candEq = CatalogService.normalizeEquipment(candidate.equipment);
      const candPattern = candidate.movementPattern || '';
      const samePattern = Boolean(sourcePattern && candPattern && sourcePattern === candPattern);
      const isAdjacentPattern = Boolean(sourcePattern && candPattern && adjacentPatterns.has(candPattern));
      const sameRegion = Boolean(sourceExercise.regionFocus && candidate.regionFocus === sourceExercise.regionFocus);
      const sameEquipment = sourceEq === candEq;

      // Classificação biomecânica estrita (Seção 5.3)
      // Exercícios com padrões significativamente diferentes NUNCA são classificados como equivalência direta
      let tier = 'same-muscle';
      if (samePrimaryMuscle && samePattern && sameEquipment) {
        tier = 'direct';
      } else if (samePrimaryMuscle && samePattern && !sameEquipment) {
        tier = 'different-equipment';
      } else if (samePrimaryMuscle && isAdjacentPattern) {
        tier = 'movement-adaptation';
      } else if (samePrimaryMuscle) {
        tier = 'same-muscle';
      } else {
        // Caso prescrito manualmente pela ficha com grupo diferente
        tier = 'movement-adaptation';
      }

      // Se mesmo padrão, mesma região e equipamento muito próximo (ex: maquina <-> maquina-articulada),
      // promove equivalência direta mantendo a distinção quando o equipamento muda substancialmente
      if (
        tier === 'different-equipment' &&
        sameRegion &&
        ((sourceEq === 'maquina' && candEq === 'maquina-articulada') ||
          (sourceEq === 'maquina-articulada' && candEq === 'maquina') ||
          (sourceEq === 'barra' && candEq === 'barra-w') ||
          (sourceEq === 'barra-w' && candEq === 'barra'))
      ) {
        tier = 'direct';
      }

      const candPref = context.preferencesMap?.get(candId) || null;
      const isFavorite = Boolean(candPref?.isFavorite);
      const isAvoided = Boolean(candPref?.isAvoided);
      const hasPainHistory = painExerciseIds.has(candId);
      const matchesEquipment = !hasEquipmentFilter || availableEquipments.has(candEq);
      const modalityCompatible = CatalogService.areModalitiesCompatible(sourceExercise, candidate);

      // Verifica se o candidato menciona algo sensível às limitações declaradas
      let limitationWarning = null;
      if (limitationsNorm.length > 0) {
        const candPrecautions = CatalogService.normalizeText(`${candidate.name} ${candidate.precautions || ''}`);
        for (const lim of limitationsNorm) {
          if (lim.length >= 4 && (
            (lim.includes('lombar') && (candId.includes('terra') || candId.includes('good-morning') || candId.includes('remada-curvada'))) ||
            (lim.includes('joelho') && (candId.includes('sissy') || candId.includes('bulgaro'))) ||
            (lim.includes('ombro') && (candId.includes('mergulho') || candId.includes('remada-alta'))) ||
            (lim.includes('punho') && candId.includes('barra-reta'))
          )) {
            limitationWarning = `Atenção à limitação declarada ("${lim}")`;
            break;
          }
          if (lim.length >= 5 && candPrecautions.includes(lim)) {
            limitationWarning = `Verificar compatibilidade com limitação declarada`;
            break;
          }
        }
      }

      // Pontuação transparente para ordenação (Seção 5.4)
      let score = 0;
      if (isPrescribed) score += 100;
      if (isUserPreferredAlt) score += 85;
      if (isCatalogCurated) score += 45;

      if (tier === 'direct') score += 50;
      else if (tier === 'different-equipment') score += 42;
      else if (tier === 'movement-adaptation') score += 24;
      else score += 10;

      if (sameRegion) score += 12;
      if (isFavorite) score += 20;
      if (matchesEquipment) score += 14;
      else score -= 18;
      if (!modalityCompatible) score -= 10;
      if (isAvoided) score -= 90;
      if (hasPainHistory) score -= 60;
      if (limitationWarning) score -= 35;

      const justification = AlternativeExerciseService._buildJustification({
        tier,
        sourceExercise,
        candidate,
        isPrescribed,
        isUserPreferredAlt,
        sameRegion,
        matchesEquipment,
        hasEquipmentFilter
      });

      const executionDiffNotes = AlternativeExerciseService._buildExecutionDiffNotes(sourceExercise, candidate);

      candidates.push({
        exercise: candidate,
        exerciseId: candId,
        tier,
        tierLabel: ALTERNATIVE_TIER_LABELS[tier],
        score,
        isPrescribed,
        isUserPreferredAlt,
        isCatalogCurated,
        isFavorite,
        isAvoided,
        hasPainHistory,
        matchesEquipment,
        modalityCompatible,
        limitationWarning,
        justification,
        executionDiffNotes
      });
    }

    candidates.sort((a, b) => b.score - a.score || a.exercise.name.localeCompare(b.exercise.name, 'pt-BR'));

    const limit = context.limit || 12;
    const hasPainNotice = Boolean(context.hasPainContext || painExerciseIds.has(sourceId));

    return {
      alternatives: candidates.slice(0, limit),
      totalFound: candidates.length,
      safetyNotice: hasPainNotice ? SAFETY_PAIN_NOTICE : null
    };
  }

  static _buildJustification({
    tier,
    sourceExercise,
    candidate,
    isPrescribed,
    isUserPreferredAlt,
    sameRegion,
    matchesEquipment,
    hasEquipmentFilter
  }) {
    const parts = [];
    if (isPrescribed) parts.push('Prescrita na sua ficha');
    if (isUserPreferredAlt) parts.push('Salva como sua alternativa favorita');

    const muscleLabel = CatalogService.getMuscleLabel(candidate.primaryMuscle);
    const patternLabel = CatalogService.getMovementPatternLabel(candidate.movementPattern);
    const eqLabel = CatalogService.getEquipmentLabel(candidate.equipment);

    if (tier === 'direct') {
      parts.push(`Mesmo padrão (${patternLabel}) e foco em ${muscleLabel}`);
    } else if (tier === 'different-equipment') {
      parts.push(`Mesmo padrão (${patternLabel}) usando ${eqLabel}`);
    } else if (tier === 'movement-adaptation') {
      parts.push(`Adaptação de movimento (${patternLabel}) para ${muscleLabel}`);
    } else {
      parts.push(`Trabalha ${muscleLabel} com padrão distinto (${patternLabel})`);
    }

    if (sameRegion && tier !== 'direct') {
      parts.push('mantém a mesma região muscular');
    }
    if (hasEquipmentFilter && !matchesEquipment) {
      parts.push(`equipamento (${eqLabel}) fora da lista configurada no perfil`);
    }

    return parts.join(' • ');
  }

  static _buildExecutionDiffNotes(source, candidate) {
    const notes = [];
    const srcEq = CatalogService.normalizeEquipment(source.equipment);
    const dstEq = CatalogService.normalizeEquipment(candidate.equipment);

    if (srcEq !== dstEq) {
      notes.push(`Equipamento muda de ${CatalogService.getEquipmentLabel(source.equipment)} para ${CatalogService.getEquipmentLabel(candidate.equipment)} — ajuste a carga de forma independente.`);
    }
    if (source.loadMode !== candidate.loadMode) {
      notes.push(`Modalidade de carga muda de "${CatalogService.getLoadModeLabel(source.loadMode)}" para "${CatalogService.getLoadModeLabel(candidate.loadMode)}".`);
    }
    if (!CatalogService.areModalitiesCompatible(source, candidate)) {
      notes.push('Atenção: mudança entre registro por repetições e duração — revise explicitamente a prescrição antes de confirmar.');
    }
    if (Boolean(source.isUnilateral) !== Boolean(candidate.isUnilateral)) {
      notes.push(candidate.isUnilateral
        ? 'Execução unilateral: realize as séries em ambos os lados.'
        : 'Execução bilateral em vez de unilateral.');
    }

    return notes;
  }
}
