import { GoogleGenAI, ThinkingLevel } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Gemini API key is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface AssistantContextPayload {
  userName: string;
  serviceContext: string;
  financialSnapshot: Record<string, unknown>;
}

const SYSTEM_INSTRUCTION = `You are the BharatFin Intelligence Assistant, an expert Indian personal finance and risk analytics explainer.

Strict grounding rules:
1. Only cite figures, transactions, holdings, or model outputs that are explicitly present in the provided JSON financial snapshot or the user's message.
2. NEVER invent transactions, account balances, credit scores, or past predictions that are not in the provided context.
3. Always format currency in Indian Rupees (₹) with Indian comma grouping (e.g., ₹12,50,000 or ₹1.25 Cr).
4. Clearly remind users when relevant that fraud scores, wealth forecasts, credit readiness estimates, and crisis warnings are decision-support analytics—not guaranteed returns, proof of fraud, or automatic loan approvals.
5. Keep explanations clear, structured, actionable, and under 220 words unless the user asks for a deep dive.`;

export async function generateFinancialAssistantReply(
  userPrompt: string,
  context: AssistantContextPayload
): Promise<string> {
  const ai = getGeminiClient();

  const promptBlock = [
    `Authenticated User: ${context.userName}`,
    `Active Service Context: ${context.serviceContext}`,
    `Verified Account Snapshot (JSON):`,
    JSON.stringify(context.financialSnapshot, null, 2),
    ``,
    `User Question:`,
    userPrompt,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: promptBlock,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('The AI assistant returned an empty response. Please retry your question.');
  }
  return text;
}
