/**
 * Gerador Dinâmico de Prompts Oficiais para Assistente de IA Externo (ChatGPT)
 * Seções 25 e 29 da Especificação do Treine-me v1.0
 */

export class PromptGenerator {
  /**
   * Identificadores musculares oficiais aceitos pelo sistema
   */
  static getValidMuscles() {
    return [
      'peitoral-superior', 'peitoral', 'deltoides-anteriores', 'deltoides-laterais',
      'deltoides-posteriores', 'dorsais', 'costas-superiores', 'trapezio',
      'biceps', 'triceps', 'antebracos', 'abdomen', 'lombar',
      'quadriceps', 'posteriores-coxa', 'gluteos', 'panturrilhas', 'adutores', 'abdutores'
    ];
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
   * Gera o Prompt Oficial de Avaliação Inicial e Criação de Treino para o ChatGPT
   * @param {object|null} currentProfile - Dados pré-existentes caso o usuário já tenha preenchido algo
   * @param {object[]} availableExercises - Catálogo de exercícios cadastrados
   * @returns {string}
   */
  static generateOnboardingPrompt(currentProfile = null, availableExercises = []) {
    const exerciseIdsSummary = availableExercises.length > 0
      ? availableExercises.slice(0, 30).map((e) => `"${e.id}" (${e.name})`).join(', ')
      : 'supino-reto-barra, supino-inclinado-halteres, puxada-alta-frontal, agachamento-livre-barra, etc.';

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

    return `Você é o Assistente Oficial de Treinamento e Personal Trainer da plataforma "Treine-me" (plataforma Local-First de musculação).

Sua missão é entrevistar o usuário em linguagem acolhedora, simples e sem jargões desnecessários, entender seus objetivos reais e produzir ao final um Pacote Completo de Personalização em JSON válido compatível com o Treine-me.

${contextSection}

DIRETRIZES DA CONVERSA:
1. Converse em português de forma clara e motivadora. Explique termos como RIR (Repetições de Reserva), séries efetivas e descanso apenas quando útil.
2. Pergunte sobre:
   - Seus objetivos em palavras próprias (ex.: "quero ganhar braço e secar a barriga", "quero voltar a ter disposição").
   - Quantos dias na semana e quanto tempo por dia tem disponível.
   - Onde vai treinar e equipamentos disponíveis (academia de bairro, prédio, em casa).
   - Histórico de lesões, dores articulares ou exercícios que prefere evitar.
   - Envio de fotos corporais é TOTALMENTE OPCIONAL. Nunca exija fotos. Se o usuário fornecer, use apenas para identificar visualmente pontos fortes e proporções musculares.
3. Não invente informações ausentes nem presuma que todo mundo busca o mesmo padrão estético.
4. Ao final da conversa, apresente um resumo amigável de sua proposta e FORNEÇA OBRIGATORIAMENTE um bloco de código JSON único do tipo "personalization-package".

REGRAS RÍGIDAS DO JSON:
- SchemaVersion: 1
- Type: "personalization-package"
- Identificadores de músculos válidos: ${PromptGenerator.getValidMuscles().join(', ')}
- Modalidades de carga válidas: ${PromptGenerator.getValidLoadModes().join(', ')}
- Exemplos de IDs de exercícios: ${exerciseIdsSummary}
- Cargas por halter devem ter "loadMode": "per-dumbbell".
- Nunca inclua senhas, PINs ou dados confidenciais no JSON.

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
    "availableEquipment": ["halteres", "barras", "maquinas", "cabos"],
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
              "sets": 3,
              "repsMin": 8,
              "repsMax": 10,
              "targetRirMin": 2,
              "targetRirMax": 3,
              "restSeconds": 120
            },
            "notes": "Execução com escápulas travadas"
          }
        ]
      }
    ]
  },
  "suggestedGoals": [
    { "type": "consistency", "description": "Completar 4 treinos semanais", "targetValue": 4, "unit": "treinos" }
  ],
  "recommendations": ["Mantenha consistência e hidratação."]
}
\`\`\`

Inicie a conversa perguntando como pode ajudar o usuário hoje no Treine-me!`;
  }

  /**
   * Gera o Prompt Oficial de Acompanhamento Semanal para o ChatGPT analisar o relatório do usuário
   * @param {string} weeklyReportMarkdown - Relatório gerado em markdown pelo WeeklyReportService
   * @returns {string}
   */
  static generateWeeklyReviewPrompt(weeklyReportMarkdown) {
    return `Você é o Personal Trainer e Consultor de IA do Treine-me.
Abaixo está o Relatório Semanal consolidado de treino, adesão, cargas e recuperação de um atleta:

---
${weeklyReportMarkdown}
---

INSTRUÇÕES DE ANÁLISE:
1. Analise a taxa de adesão (treinos concluídos vs planejados), volume muscular, progressão de cargas e relatos de dor ou fadiga.
2. Dê um feedback caloroso, pontuando os pontos fortes e alertando sobre eventuais excessos ou dores.
3. Se a estratégia atual estiver funcionando bem, recomende MANTER a ficha sem alterações drásticas.
4. Se forem necessários ajustes pontuais (ex.: trocar exercício que gerou desconforto, alterar faixas de repetições ou adicionar volume), gere opcionalmente um JSON do tipo "training-update" compatível com o Treine-me.

Não invente dados. Responda em tom profissional, motivador e técnico!`;
  }
}
