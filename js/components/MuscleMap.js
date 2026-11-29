/**
 * Componente de Mapa Muscular Anatômico SVG (Seção 22)
 * Renderiza silhuetas frontal e posterior com mapas de calor por prioridade ou volume.
 */

export class MuscleMap {
  /**
   * Renderiza HTML do mapa muscular
   * @param {Object<string, number>} muscleIntensityMap - Ex: { 'peitoral': 5, 'deltoides-laterais': 4 }
   * @param {'priority'|'volume'} mode - Modo de visualização
   * @returns {string}
   */
  static render(muscleIntensityMap = {}, mode = 'priority') {
    const getColorClass = (muscleId) => {
      const val = muscleIntensityMap[muscleId] || 0;
      if (val >= 5) return 'muscle-priority-5';
      if (val === 4) return 'muscle-priority-4';
      if (val === 3) return 'muscle-priority-3';
      if (val === 2) return 'muscle-priority-2';
      if (val === 1) return 'muscle-priority-1';
      return 'muscle-path-default';
    };

    return `
      <div class="muscle-map-wrapper">
        <div class="muscle-map-container">
          <!-- VISÃO ANTERIOR (FRENTE) -->
          <div class="muscle-view">
            <span class="text-xs text-muted block text-center mb-1">Frente</span>
            <svg viewBox="0 0 120 220" width="110" height="200" xmlns="http://www.w3.org/2000/svg">
              <!-- Cabeça -->
              <ellipse cx="60" cy="18" rx="12" ry="14" fill="#2d332d" stroke="#101210"/>
              <!-- Deltoides Anteriores / Ombros -->
              <path d="M36 40 C34 45, 32 55, 34 62 C38 60, 42 55, 44 48 Z" class="muscle-path ${getColorClass('deltoides-anteriores')}" data-muscle="deltoides-anteriores"/>
              <path d="M84 40 C86 45, 88 55, 86 62 C82 60, 78 55, 76 48 Z" class="muscle-path ${getColorClass('deltoides-anteriores')}" data-muscle="deltoides-anteriores"/>
              <!-- Deltoides Laterais -->
              <path d="M32 46 C28 52, 28 62, 33 68 C34 64, 35 55, 34 48 Z" class="muscle-path ${getColorClass('deltoides-laterais')}" data-muscle="deltoides-laterais"/>
              <path d="M88 46 C92 52, 92 62, 87 68 C86 64, 85 55, 86 48 Z" class="muscle-path ${getColorClass('deltoides-laterais')}" data-muscle="deltoides-laterais"/>
              <!-- Peitoral Superior -->
              <path d="M44 44 C52 42, 60 45, 60 50 C52 52, 45 50, 44 44 Z" class="muscle-path ${getColorClass('peitoral-superior')}" data-muscle="peitoral-superior"/>
              <path d="M76 44 C68 42, 60 45, 60 50 C68 52, 75 50, 76 44 Z" class="muscle-path ${getColorClass('peitoral-superior')}" data-muscle="peitoral-superior"/>
              <!-- Peitoral Médio/Inferior -->
              <path d="M44 50 C44 64, 58 65, 60 52 C54 51, 48 51, 44 50 Z" class="muscle-path ${getColorClass('peitoral')}" data-muscle="peitoral"/>
              <path d="M76 50 C76 64, 62 65, 60 52 C66 51, 72 51, 76 50 Z" class="muscle-path ${getColorClass('peitoral')}" data-muscle="peitoral"/>
              <!-- Bíceps -->
              <path d="M28 66 C24 74, 25 86, 30 92 C33 86, 33 76, 31 68 Z" class="muscle-path ${getColorClass('biceps')}" data-muscle="biceps"/>
              <path d="M92 66 C96 74, 95 86, 90 92 C87 86, 87 76, 89 68 Z" class="muscle-path ${getColorClass('biceps')}" data-muscle="biceps"/>
              <!-- Antebraços -->
              <path d="M26 94 C22 105, 23 118, 26 126 C29 118, 30 106, 29 95 Z" class="muscle-path ${getColorClass('antebracos')}" data-muscle="antebracos"/>
              <path d="M94 94 C98 105, 97 118, 94 126 C91 118, 90 106, 91 95 Z" class="muscle-path ${getColorClass('antebracos')}" data-muscle="antebracos"/>
              <!-- Abdômen -->
              <path d="M48 66 C48 95, 52 108, 60 108 C68 108, 72 95, 72 66 C65 67, 55 67, 48 66 Z" class="muscle-path ${getColorClass('abdomen')}" data-muscle="abdomen"/>
              <!-- Quadríceps -->
              <path d="M40 114 C36 130, 38 160, 48 166 C54 158, 54 135, 52 114 Z" class="muscle-path ${getColorClass('quadriceps')}" data-muscle="quadriceps"/>
              <path d="M80 114 C84 130, 82 160, 72 166 C66 158, 66 135, 68 114 Z" class="muscle-path ${getColorClass('quadriceps')}" data-muscle="quadriceps"/>
              <!-- Adutores -->
              <path d="M53 120 C54 135, 53 150, 50 160 C53 155, 56 140, 56 122 Z" class="muscle-path ${getColorClass('adutores')}" data-muscle="adutores"/>
              <path d="M67 120 C66 135, 67 150, 70 160 C67 155, 64 140, 64 122 Z" class="muscle-path ${getColorClass('adutores')}" data-muscle="adutores"/>
              <!-- Panturrilhas Frontais -->
              <path d="M40 174 C36 185, 37 205, 44 212 C46 205, 47 190, 47 174 Z" class="muscle-path ${getColorClass('panturrilhas')}" data-muscle="panturrilhas"/>
              <path d="M80 174 C84 185, 83 205, 76 212 C74 205, 73 190, 73 174 Z" class="muscle-path ${getColorClass('panturrilhas')}" data-muscle="panturrilhas"/>
            </svg>
          </div>

          <!-- VISÃO POSTERIOR (COSTAS) -->
          <div class="muscle-view">
            <span class="text-xs text-muted block text-center mb-1">Costas</span>
            <svg viewBox="0 0 120 220" width="110" height="200" xmlns="http://www.w3.org/2000/svg">
              <!-- Cabeça -->
              <ellipse cx="60" cy="18" rx="12" ry="14" fill="#2d332d" stroke="#101210"/>
              <!-- Trapézio -->
              <path d="M48 34 C55 38, 65 38, 72 34 L66 58 L54 58 Z" class="muscle-path ${getColorClass('trapezio')}" data-muscle="trapezio"/>
              <!-- Costas Superiores -->
              <path d="M42 45 C52 50, 68 50, 78 45 L74 62 L46 62 Z" class="muscle-path ${getColorClass('costas-superiores')}" data-muscle="costas-superiores"/>
              <!-- Deltoides Posteriores -->
              <path d="M34 42 C30 48, 30 58, 36 64 C38 58, 40 50, 40 44 Z" class="muscle-path ${getColorClass('deltoides-posteriores')}" data-muscle="deltoides-posteriores"/>
              <path d="M86 42 C90 48, 90 58, 84 64 C82 58, 80 50, 80 44 Z" class="muscle-path ${getColorClass('deltoides-posteriores')}" data-muscle="deltoides-posteriores"/>
              <!-- Dorsais (Lats) -->
              <path d="M44 62 C38 72, 38 88, 48 98 C52 90, 52 75, 52 64 Z" class="muscle-path ${getColorClass('dorsais')}" data-muscle="dorsais"/>
              <path d="M76 62 C82 72, 82 88, 72 98 C68 90, 68 75, 68 64 Z" class="muscle-path ${getColorClass('dorsais')}" data-muscle="dorsais"/>
              <!-- Tríceps -->
              <path d="M26 66 C22 74, 23 88, 28 94 C31 88, 31 76, 29 68 Z" class="muscle-path ${getColorClass('triceps')}" data-muscle="triceps"/>
              <path d="M94 66 C98 74, 97 88, 92 94 C89 88, 89 76, 91 68 Z" class="muscle-path ${getColorClass('triceps')}" data-muscle="triceps"/>
              <!-- Lombar -->
              <path d="M52 86 C52 104, 56 108, 60 108 C64 108, 68 104, 68 86 Z" class="muscle-path ${getColorClass('lombar')}" data-muscle="lombar"/>
              <!-- Glúteos -->
              <path d="M42 110 C42 128, 56 134, 60 125 C60 114, 50 110, 42 110 Z" class="muscle-path ${getColorClass('gluteos')}" data-muscle="gluteos"/>
              <path d="M78 110 C78 128, 64 134, 60 125 C60 114, 70 110, 78 110 Z" class="muscle-path ${getColorClass('gluteos')}" data-muscle="gluteos"/>
              <!-- Posteriores de Coxa (Isquiotibiais) -->
              <path d="M40 134 C38 148, 40 162, 48 166 C53 158, 54 144, 54 134 Z" class="muscle-path ${getColorClass('posteriores-coxa')}" data-muscle="posteriores-coxa"/>
              <path d="M80 134 C82 148, 80 162, 72 166 C67 158, 66 144, 66 134 Z" class="muscle-path ${getColorClass('posteriores-coxa')}" data-muscle="posteriores-coxa"/>
              <!-- Panturrilhas Posteriores (Gastrocnêmio/Sóleo) -->
              <path d="M40 174 C34 186, 36 205, 44 212 C47 205, 48 190, 47 174 Z" class="muscle-path ${getColorClass('panturrilhas')}" data-muscle="panturrilhas"/>
              <path d="M80 174 C86 186, 84 205, 76 212 C73 205, 72 190, 73 174 Z" class="muscle-path ${getColorClass('panturrilhas')}" data-muscle="panturrilhas"/>
            </svg>
          </div>
        </div>
        <div class="flex items-center justify-between mt-3 text-xs text-secondary px-1" style="width: 100%;">
          <span class="flex items-center" style="gap: 5px;"><span style="width:10px;height:10px;background:#415233;border-radius:2px;display:inline-block;"></span>Baixa</span>
          <span class="flex items-center" style="gap: 5px;"><span style="width:10px;height:10px;background:#7fa844;border-radius:2px;display:inline-block;"></span>Média</span>
          <span class="flex items-center" style="gap: 5px;"><span style="width:10px;height:10px;background:#BCF36B;border-radius:2px;display:inline-block;"></span>Prioridade Máxima</span>
        </div>
      </div>
    `;
  }
}
