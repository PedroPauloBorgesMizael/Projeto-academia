import { CatalogService } from './CatalogService.js';

/**
 * Gerador Dinâmico de Prompts Oficiais para Assistente de IA Externo (ChatGPT)
 * Atualizado para Treine-me v0.10.0 — Autonomia de Treinamento, Catálogo Compacto e Alternativas.
 */

export class PromptGenerator {
  /**
   * Identificadores musculares oficiais aceitos pelo sistema
   */
  static getValidMuscles() {
    return CatalogService.getValidMuscles();
  }

  /**
   * Modalidades de carga válidas
   */
  static getValidLoadModes() {
    return [
      'per-dumbbell', 'total-weight', 'bodyweight', 'bodyweight-plus-weight',
      'assisted', 'machine', 'duration'
    ];
  }

  /**
   * Formata o catálogo compacto em linhas curtas para evitar desperdício de tokens em prompts
   * Contém: id | nome | músculo | equipamento | padrão | modalidade
   */
  static formatCompactCatalogText(availableExercises = [], allowedEquipments = null, maxItems = 120) {
    const compact = CatalogService.exportCompactCatalogForAI(availableExercises, allowedEquipments);
    const list = compact.exercises.slice(0, maxItems);
    if (list.length === 0) {
      return 'supino-reto-barra | Supino Reto com Barra | peitoral | barra | empurrar-horizontal | total-weight';
    }
    return list
      .map((e) => `${e.id} | ${e.name} | ${e.primaryMuscle} | ${e.equipment} | ${e.movementPattern} | ${e.loadMode}`)
      .join('\n');
  }

  /**
   * Gera o Prompt Oficial de Avaliação Inicial e Criação de Treino para o ChatGPT (v0.10.0)
   * @param {object|null} currentProfile - Dados pré-existentes caso o usuário já tenha preenchido algo
   * @param {object[]} availableExercises - Catálogo de exercícios disponíveis (nativos + customizados do perfil)
   * @returns {string}
   */
  static generateOnboardingPrompt(currentProfile = null, availableExercises = []) {
    const allowedEquipments = currentProfile?.availableEquipment?.length ? currentProfile.availableEquipment : null;
    const compactCatalogText = PromptGenerator.formatCompactCatalogText(availableExercises, allowedEquipments, 90);
    const totalCatalogCount = Array.isArray(availableExercises) ? availableExercises.length : 0;

    let contextSection = '';
    if (currentProfile) {
      contextSection = `
DADOS JÁ INFORMADOS PELO USUÁRIO (se confirmados na conversa):
- Nome: ${currentProfile.displayName || 'Não informado'}
- Idade: ${currentProfile.age || 'Não informada'} | Altura: ${currentProfile.heightCm ? currentProfile.heightCm + 'cm' : 'Não informada'} | Peso: ${currentProfile.weightKg ? currentProfile.weightKg + 'kg' : 'Não informado'}
- Nível de Experiência: ${currentProfile.experienceLevel || 'Não informado'}
- Frequência Semanal Pretendida: ${currentProfile.weeklyFrequency ? currentProfile.weeklyFrequency + ' dias' : 'Não informada'}
- Duração por Sessão: ${currentProfile.sessionDurationMinutes ? currentProfile.sessionDurationMinutes + ' min' : 'Não informada'}
- Equipamentos Disponíveis: ${currentProfile.availableEquipment?.join(', ') || 'Academia convencional'}
- Limitações Declaradas: ${currentProfile.limitations?.join(', ') || 'Nenhuma relatada'}
`;
    }

    return `Você é o Assistente Oficial de Treinamento e Personal Trainer da plataforma "Treine-me" (v0.10.0 — plataforma Local-First de musculação com autonomia total de edição).

Sua missão é entrevistar o usuário em linguagem acolhedora, simples e sem jargões desnecessários, entender seus objetivos reais e produzir ao final um Pacote Completo de Personalização em JSON válido compatível com o Treine-me.

${contextSection}

DIRETRIZES DA CONVERSA:
1. Converse em português de forma clara e motivadora. Explique termos como RIR (Repetições de Reserva), séries efetivas e descanso apenas quando útil.
2. Pergunte sobre:
   - Seus objetivos em palavras próprias (ex.: "quero ganhar braço e secar a barriga", "quero melhorar postura e condicionamento").
   - Experiência de treino, quantos dias na semana e quanto tempo por dia tem disponível.
   - Onde vai treinar e quais equipamentos possui disponíveis.
   - Histórico de lesões, dores articulares ou exercícios que prefere evitar.
   - Envio de fotos corporais é TOTALMENTE OPCIONAL. Nunca exija fotos.
3. Não invente informações ausentes nem presuma objetivos não declarados.
4. Ao final da conversa, apresente um resumo amigável justificando a escolha dos exercícios quando apropriado e FORNEÇA OBRIGATORIAMENTE um bloco de código JSON único do tipo "personalization-package".

REGRAS RÍGIDAS DE PRESCRIÇÃO E DO JSON (v0.10.0):
- SchemaVersion: 1 | Type: "personalization-package"
- Utilize EXCLUSIVAMENTE os exerciseIds oficiais listados no catálogo abaixo (não invente IDs inexistentes).
- Respeite rigorosamente o objetivo individual, experiência, disponibilidade e equipamentos disponíveis.
- Evite exercícios incompatíveis com limitações ou dores declaradas.
- Informe para cada exercício: séries, faixa de repetições (ou duração em segundos para isométricos), RIR alvo e tempo de descanso.
- Sempre que possível, preencha "alternativeExerciseIds" com até 3 alternativas coerentes DO CATÁLOGO OFICIAL (mesmo grupo muscular e padrão de movimento compatível).
- NUNCA transfira cargas entre exercícios diferentes (cada exerciseId mantém histórico independente de carga no Treine-me).
- Cargas por halter devem usar "loadMode": "per-dumbbell".
- Identificadores de músculos válidos: ${PromptGenerator.getValidMuscles().join(', ')}
- Modalidades de carga válidas: ${PromptGenerator.getValidLoadModes().join(', ')}
- Nunca inclua senhas, PINs ou dados confidenciais no JSON.

CATÁLOGO COMPACTO DE EXERCÍCIOS OFICIAIS (${totalCatalogCount} cadastrados no app — formato: id | nome | músculo | equipamento | padrão | modalidade):
${compactCatalogText}

ESTRUTURA ESPERADA DO JSON FINAL:
\`\`\`json
{
  "schemaVersion": 1,
  "type": "personalization-package",
  "packageId": "pkg-gerado-pelo-chatgpt",
  "createdAt": "${new Date().toISOString()}",
  "source": { "type": "external-training-assistant", "name": "ChatGPT" },
  "target": { "mode": "create-profile", "profileId": null },
  "profile": {
    "displayName": "Nome do Usuário",
    "age": 28,
    "heightCm": 175,
    "weightKg": 75.0,
    "gender": "masculino",
    "experienceLevel": "iniciante",
    "weeklyFrequency": 4,
    "sessionDurationMinutes": 60,
    "availableEquipment": ["halteres", "barra", "maquina", "polia"],
    "limitations": [],
    "preferences": []
  },
  "objectives": {
    "originalDescription": "Descrição em palavras livres do usuário",
    "primary": "Hipertrofia com foco em superiores",
    "secondary": ["Condicionamento geral", "Postura"]
  },
  "assessment": {
    "assessmentDate": "${new Date().toISOString().split('T')[0]}",
    "observations": ["Observações posturais ou de histórico"],
    "strengths": ["Pontos positivos relatados"],
    "developmentPriorities": [
      {
        "muscleId": "deltoides-laterais",
        "priority": 5,
        "justification": "Construir largura de ombros",
        "suggestedStrategy": "Frequência 2x na semana com foco em elevações controladas"
      }
    ]
  },
  "strategy": {
    "split": "upper-lower",
    "weeklyFrequency": 4,
    "phases": [
      { "id": "fase-1", "name": "Adaptação e Base", "startWeek": 1, "endWeek": 4 }
    ],
    "progressionRules": ["Progredir repetições até o topo da faixa antes de subir carga"],
    "recoveryRecommendations": ["Dormir 7 a 8 horas", "Hidratação constante"]
  },
  "workoutPlan": {
    "schemaVersion": 1,
    "type": "workout-plan",
    "planId": "plano-personalizado-v1",
    "name": "Ficha Personalizada Upper/Lower",
    "description": "Ficha montada especialmente para seu objetivo e disponibilidade",
    "durationWeeks": 8,
    "days": [
      {
        "id": "dia-a",
        "name": "Treino A - Superiores",
        "sequence": 1,
        "suggestedWeekday": 1,
        "exercises": [
          {
            "exerciseId": "supino-reto-barra",
            "name": "Supino Reto com Barra",
            "loadMode": "total-weight",
            "order": 1,
            "prescription": {
              "warmupSets": 1,
              "sets": 3,
              "repsMin": 8,
              "repsMax": 10,
              "targetRirMin": 2,
              "targetRirMax": 3,
              "restSeconds": 120
            },
            "alternativeExerciseIds": ["supino-reto-halteres", "supino-maquina", "supino-reto-articulado"],
            "notes": "Execução com escápulas retraídas e descida controlada."
          }
        ]
      }
    ]
  },
  "suggestedGoals": [
    { "type": "consistency", "description": "Completar 4 treinos semanais", "targetValue": 4, "unit": "treinos" }
  ],
  "recommendations": ["Mantenha consistência, técnica limpa e hidratação."]
}
\`\`\`

Inicie a conversa perguntando como pode ajudar o usuário hoje no Treine-me!`;
  }

  /**
   * Gera o Prompt Oficial de Acompanhamento Semanal para o ChatGPT analisar o relatório do usuário
   * @param {string} weeklyReportMarkdown - Relatório gerado em markdown pelo WeeklyReportService
   * @param {object[]} [availableExercises] - Catálogo opcional para sugerir trocas com IDs oficiais
   * @returns {string}
   */
  static generateWeeklyReviewPrompt(weeklyReportMarkdown, availableExercises = []) {
    const extraHint = availableExercises.length > 0
      ? `\nCaso proponha substituições de exercícios em "training-update", utilize exclusivamente exerciseIds oficiais do catálogo do Treine-me (com até 3 alternativeExerciseIds compatíveis) e NUNCA transfira cargas do exercício antigo para o novo.\n`
      : '';

    return `Você é o Personal Trainer e Consultor de IA do Treine-me (v0.10.0).
Abaixo está o Relatório Semanal consolidado de treino, adesão, alterações manuais, substituições de exercícios, cargas independentes por exercício, volume muscular e recuperação do atleta:

---
${weeklyReportMarkdown}
---

INSTRUÇÕES DE ANÁLISE:
1. Analise a taxa de adesão (treinos concluídos vs planejados), volume muscular direto e secundário, comparação com as prioridades vigentes e relatos de dor ou fadiga.
2. Observe atentamente se o usuário realizou substituições de exercícios ou alterações manuais na ficha, diferenciando o que foi originalmente prescrito do que foi efetivamente executado.
3. Avalie o histórico de carga de cada exerciseId de forma estritamente independente (nunca compare cargas de aparelhos ou variações diferentes como se fossem o mesmo exercício).
4. Dê um feedback claro, acolhedor e técnico. Em caso de dor relatada, priorize prudência e avaliação profissional — não trate substituição de exercício como diagnóstico clínico.
5. Se a estratégia atual estiver funcionando bem, recomende MANTER a ficha sem alterações desnecessárias.
6. Se forem necessários ajustes pontuais, gere opcionalmente um JSON do tipo "training-update" compatível com o Treine-me.${extraHint}
Não invente dados ausentes.`;
  }
}
