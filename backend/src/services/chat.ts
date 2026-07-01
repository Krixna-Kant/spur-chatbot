import { v4 as uuidv4 } from "uuid";
import {
  conversationExists,
  createConversation,
  getMessages,
  getRecentMessages,
  insertMessage,
  Message,
} from "../db";
import {
  ChatMessage,
  friendlyLlmError,
  generateReply,
  truncateMessage,
} from "./llm";

export interface SendMessageResult {
  reply: string;
  sessionId: string;
  error?: boolean;
}

export function getHistory(sessionId: string): Message[] {
  if (!conversationExists(sessionId)) {
    return [];
  }
  return getMessages(sessionId);
}

export async function sendMessage(
  message: string,
  sessionId?: string
): Promise<SendMessageResult> {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new ValidationError("Message cannot be empty");
  }

  const text = truncateMessage(trimmed);
  const convId = sessionId && conversationExists(sessionId) ? sessionId : uuidv4();

  if (!conversationExists(convId)) {
    createConversation(convId);
  }

  insertMessage(uuidv4(), convId, "user", text);

  const recent = getRecentMessages(convId);
  const history: ChatMessage[] = recent
    .filter((m) => m.sender === "user" || m.sender === "ai")
    .slice(0, -1)
    .map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.text,
    }));

  try {
    const reply = await generateReply(history, text);
    insertMessage(uuidv4(), convId, "ai", reply);
    return { reply, sessionId: convId };
  } catch (err) {
    const errorReply = friendlyLlmError(err);
    insertMessage(uuidv4(), convId, "ai", errorReply);
    return { reply: errorReply, sessionId: convId, error: true };
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}
