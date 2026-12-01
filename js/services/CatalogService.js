/**
 * Serviço de Catálogo de Exercícios — Pesquisa tolerante a acentos/maiúsculas,
 * filtros estruturados, rótulos padronizados e exportação compacta/completa para IA.
 */

export const MUSCLE_LABELS = {
  'peitoral-superior': 'Peitoral Superior',
  'peitoral': 'Peitoral',
  'deltoides-anteriores': 'Deltoides Anteriores',
  'deltoides-laterais': 'Deltoides Laterais',
  'deltoides-posteriores': 'Deltoides Posteriores',
  'dorsais': 'Dorsais',
  'costas-superiores': 'Costas Superiores',
  'trapezio': 'Trapézio',
  'biceps': 'Bíceps',
  'triceps': 'Tríceps',
  'antebracos': 'Antebraços',
  'abdomen': 'Abdômen',
  'lombar': 'Lombar',
  'quadriceps': 'Quadríceps',
  'posteriores-coxa': 'Posteriores de Coxa',
  'gluteos': 'Glúteos',
  'panturrilhas': 'Panturrilhas',
  'adutores': 'Adutores',
  'abdutores': 'Abdutores'
};

export const EQUIPMENT_LABELS = {
  'halteres': 'Halteres',
  'barra': 'Barra',
  'barra-w': 'Barra W',
  'polia': 'Polia / Cabo',
  'cabo': 'Polia / Cabo',
  'maquina-articulada': 'Máquina Articulada',
  'maquina': 'Máquina Convencional',
  'smith': 'Smith',
  'banco': 'Banco',
  'leg-press': 'Leg Press',
  'hack-squat': 'Hack Squat',
  'peso-corporal': 'Peso Corporal',
  'elastico': 'Elástico',
  'kettlebell': 'Kettlebell',
  'outros': 'Outros'
};

export const MOVEMENT_PATTERN_LABELS = {
  'empurrar-horizontal': 'Empurrar Horizontal',
  'empurrar-inclinado': 'Empurrar Inclinado',
  'empurrar-declinado': 'Empurrar Declinado',
  'empurrar-vertical': 'Empurrar Vertical',
  'puxar-horizontal': 'Puxar Horizontal',
  'puxar-vertical': 'Puxar Vertical',
  'aducao-ombros': 'Adução de Ombros',
  'abducao-ombros': 'Abdução de Ombros',
  'abducao-horizontal-ombros': 'Abdução Horizontal de Ombros',
  'flexao-ombros': 'Flexão de Ombros',
  'elevacao-escapular': 'Elevação Escapular',
  'flexao-cotovelos': 'Flexão de Cotovelos',
  'extensao-cotovelos': 'Extensão de Cotovelos',
  'flexao-extensao-punhos': 'Punhos e Pegada',
  'agachamento': 'Agachamento',
  'avanco-unilateral': 'Avanço Unilateral',
  'extensao-joelhos': 'Extensão de Joelhos',
  'flexao-joelhos': 'Flexão de Joelhos',
  'dobradica-quadril': 'Dobradiça de Quadril',
  'extensao-quadril': 'Extensão de Quadril',
  'aducao-quadril': 'Adução de Quadril',
  'abducao-quadril': 'Abdução de Quadril',
  'flexao-plantar': 'Flexão Plantar',
  'flexao-tronco': 'Flexão de Tronco',
  'estabilizacao-tronco': 'Estabilização de Tronco',
  'rotacao-tronco': 'Rotação / Anti-Rotação',
  'extensao-tronco': 'Extensão de Tronco'
};

export const LOAD_MODE_LABELS = {
  'per-dumbbell': 'Por halter (kg cada)',
  'total-weight': 'Carga total (kg)',
  'machine': 'Máquina / Placas (kg)',
  'bodyweight': 'Peso corporal',
  'bodyweight-plus-weight': 'Peso corporal + carga',
  'assisted': 'Assistido / Elástico',
  'duration': 'Por duração (segundos)'
};

export const DIFFICULTY_LABELS = {
  'iniciante': 'Iniciante',
  'intermediario': 'Intermediário',
  'avancado': 'Avançado'
};

export class CatalogService {
  /**
   * Normaliza texto removendo acentos, espaços extras e convertendo para minúsculas
   * @param {string} text
   * @returns {string}
   */
  static normalizeText(text) {
    if (!text) return '';
    return String(text)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  /**
   * Normaliza equipamento tratando aliases legados ('cabo' -> 'polia', 'barras' -> 'barra', 'maquinas' -> 'maquina')
   */
  static normalizeEquipment(eq) {
    const norm = CatalogService.normalizeText(eq);
    if (norm === 'cabo' || norm === 'cabos' || norm === 'polias') return 'polia';
    if (norm === 'barras') return 'barra';
    if (norm === 'maquinas' || norm === 'maquina-convencional') return 'maquina';
    if (norm === 'elasticos') return 'elastico';
    if (norm === 'bancos') return 'banco';
    return norm;
  }

  static getMuscleLabel(id) {
    return MUSCLE_LABELS[id] || id || 'Geral';
  }

  static getEquipmentLabel(id) {
    return EQUIPMENT_LABELS[id] || id || 'Outros';
  }

  static getMovementPatternLabel(id) {
    return MOVEMENT_PATTERN_LABELS[id] || id || 'Geral';
  }

  static getLoadModeLabel(id) {
    return LOAD_MODE_LABELS[id] || id || 'Carga';
  }

  static getDifficultyLabel(id) {
    return DIFFICULTY_LABELS[id] || id || 'Intermediário';
  }

  static getValidMuscles() {
    return Object.keys(MUSCLE_LABELS);
  }

  static getValidEquipments() {
    return Object.keys(EQUIPMENT_LABELS).filter((k) => k !== 'cabo');
  }

  static getValidMovementPatterns() {
    return Object.keys(MOVEMENT_PATTERN_LABELS);
  }

  /**
   * Pesquisa e filtra exercícios com tolerância a acentos, caixa e sinônimos
   * @param {object[]} exercises
   * @param {object} filters
   * @param {Map<string, object>|null} preferencesMap
   * @returns {object[]}
   */
  static filterExercises(exercises, filters = {}, preferencesMap = null) {
    if (!Array.isArray(exercises)) return [];

    const query = CatalogService.normalizeText(filters.query || '');
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    const muscle = filters.muscle || '';
    const equipment = filters.equipment ? CatalogService.normalizeEquipment(filters.equipment) : '';
    const movementPattern = filters.movementPattern || '';
    const onlyFavorites = Boolean(filters.onlyFavorites);
    const onlyCustom = Boolean(filters.onlyCustom);
    const includeSecondaryMuscle = Boolean(filters.includeSecondaryMuscle);

    const results = exercises.filter((ex) => {
      if (muscle) {
        const matchPrimary = ex.primaryMuscle === muscle;
        const matchSecondary = includeSecondaryMuscle && Array.isArray(ex.secondaryMuscles) && ex.secondaryMuscles.includes(muscle);
        if (!matchPrimary && !matchSecondary) return false;
      }

      if (equipment) {
        if (CatalogService.normalizeEquipment(ex.equipment) !== equipment) return false;
      }

      if (movementPattern && ex.movementPattern !== movementPattern) {
        return false;
      }

      if (onlyCustom && !ex.isCustom) {
        return false;
      }

      if (onlyFavorites) {
        const pref = preferencesMap?.get(ex.id);
        if (!pref || !pref.isFavorite) return false;
      }

      if (tokens.length > 0) {
        const searchableParts = [
          ex.id,
          ex.name,
          ...(ex.alternativeNames || []),
          CatalogService.getMuscleLabel(ex.primaryMuscle),
          ex.primaryMuscle,
          CatalogService.getEquipmentLabel(ex.equipment),
          ex.equipment,
          CatalogService.getMovementPatternLabel(ex.movementPattern)
        ];
        const haystack = CatalogService.normalizeText(searchableParts.join(' '));
        const allMatch = tokens.every((tok) => haystack.includes(tok));
        if (!allMatch) return false;
      }

      return true;
    });

    // Ordenação: favoritos primeiro, depois correspondência exata no nome, depois alfabética
    return results.sort((a, b) => {
      const favA = preferencesMap?.get(a.id)?.isFavorite ? 1 : 0;
      const favB = preferencesMap?.get(b.id)?.isFavorite ? 1 : 0;
      if (favA !== favB) return favB - favA;

      if (query) {
        const nameA = CatalogService.normalizeText(a.name);
        const nameB = CatalogService.normalizeText(b.name);
        const startsA = nameA.startsWith(query) ? 1 : 0;
        const startsB = nameB.startsWith(query) ? 1 : 0;
        if (startsA !== startsB) return startsB - startsA;
      }

      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }

  /**
   * Verifica se duas modalidades de carga / registro são diretamente compatíveis
   */
  static areModalitiesCompatible(exA, exB) {
    const typeA = exA?.recordType || (exA?.loadMode === 'duration' ? 'duration' : 'reps');
    const typeB = exB?.recordType || (exB?.loadMode === 'duration' ? 'duration' : 'reps');
    return typeA === typeB;
  }

  /**
   * Gera exportação compacta do catálogo otimizada para prompts de IA (sem descrições longas)
   * @param {object[]} exercises
   * @param {string[]|null} allowedEquipments - Se fornecido, filtra pelos equipamentos disponíveis
   * @returns {object}
   */
  static exportCompactCatalogForAI(exercises, allowedEquipments = null) {
    let filtered = Array.isArray(exercises) ? exercises : [];
    if (Array.isArray(allowedEquipments) && allowedEquipments.length > 0) {
      const normalizedAllowed = new Set(allowedEquipments.map((e) => CatalogService.normalizeEquipment(e)));
      if (!normalizedAllowed.has('academia-completa')) {
        filtered = filtered.filter((ex) => normalizedAllowed.has(CatalogService.normalizeEquipment(ex.equipment)));
      }
    }

    return {
      schemaVersion: 1,
      type: 'exercise-catalog-compact',
      exportedAt: new Date().toISOString(),
      totalExercises: filtered.length,
      validMuscles: CatalogService.getValidMuscles(),
      exercises: filtered.map((ex) => ({
        id: ex.id,
        name: ex.name,
        primaryMuscle: ex.primaryMuscle,
        equipment: ex.equipment,
        movementPattern: ex.movementPattern,
        loadMode: ex.loadMode,
        recordType: ex.recordType || (ex.loadMode === 'duration' ? 'duration' : 'reps'),
        isUnilateral: Boolean(ex.isUnilateral),
        origin: ex.isCustom ? 'custom' : 'native'
      }))
    };
  }

  /**
   * Gera exportação completa do catálogo em JSON
   */
  static exportFullCatalog(exercises, { onlyCustom = false, allowedEquipments = null } = {}) {
    let list = Array.isArray(exercises) ? exercises : [];
    if (onlyCustom) {
      list = list.filter((ex) => ex.isCustom);
    }
    if (Array.isArray(allowedEquipments) && allowedEquipments.length > 0) {
      const allowedSet = new Set(allowedEquipments.map((e) => CatalogService.normalizeEquipment(e)));
      if (!allowedSet.has('academia-completa')) {
        list = list.filter((ex) => allowedSet.has(CatalogService.normalizeEquipment(ex.equipment)));
      }
    }

    return {
      schemaVersion: 1,
      type: onlyCustom ? 'custom-exercises-export' : 'exercise-catalog-full',
      exportedAt: new Date().toISOString(),
      totalExercises: list.length,
      validMuscles: CatalogService.getValidMuscles(),
      exercises: list
    };
  }
}
