import OpenAI from "openai";
import { STORE_KNOWLEDGE } from "../db/schema";

const MAX_HISTORY_MESSAGES = 20;
const MAX_TOKENS = 512;
const MAX_MESSAGE_LENGTH = 4000;
const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not configured");
    }
    client = new OpenAI({
      apiKey,
      baseURL: GROQ_BASE_URL,
    });
  }
  return client;
}

const SYSTEM_PROMPT = `You are a helpful customer support agent for Bloom & Co., a small e-commerce store.
Answer clearly and concisely in a friendly, professional tone.
Use only the store knowledge below. If you don't know something, say so and suggest contacting support@bloomandco.example during support hours.
Never make up policies, prices, or shipping destinations not listed below.

--- STORE KNOWLEDGE ---
${STORE_KNOWLEDGE}
--- END STORE KNOWLEDGE ---`;

export function truncateMessage(text: string): string {
  if (text.length <= MAX_MESSAGE_LENGTH) return text;
  return text.slice(0, MAX_MESSAGE_LENGTH) + "…";
}

export async function generateReply(
  history: ChatMessage[],
  userMessage: string
): Promise<string> {
  const groq = getClient();
  const trimmedHistory = history.slice(-MAX_HISTORY_MESSAGES);

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...trimmedHistory.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: userMessage },
  ];

  const response = await groq.chat.completions.create({
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    messages,
    max_tokens: MAX_TOKENS,
    temperature: 0.4,
  });

  const reply = response.choices[0]?.message?.content?.trim();
  if (!reply) {
    throw new Error("Empty response from LLM");
  }
  return reply;
}

export function friendlyLlmError(err: unknown): string {
  if (err instanceof OpenAI.APIError) {
    if (err.status === 401) {
      return "Our support agent is temporarily unavailable (configuration issue). Please try again later.";
    }
    if (err.status === 429) {
      return "We're getting a lot of messages right now. Please wait a moment and try again.";
    }
    if (err.status === 503 || err.status === 500) {
      return "Our support agent is temporarily unavailable. Please try again in a few minutes.";
    }
  }

  if (err instanceof Error) {
    if (err.message.includes("GROQ_API_KEY")) {
      return "Our support agent is not configured yet. Please contact the store administrator.";
    }
    if (err.message.includes("timeout") || err.message.includes("ETIMEDOUT")) {
      return "The request took too long. Please try again.";
    }
  }

  return "Something went wrong. Please try again in a moment.";
}
