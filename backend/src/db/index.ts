import initSqlJs, { Database } from "sql.js";
import path from "path";
import fs from "fs";

const DB_DIR = path.join(__dirname, "../../data");
const DB_PATH = path.join(DB_DIR, "chat.db");

let db: Database;

function saveDb(): void {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

export async function initDb(): Promise<void> {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender TEXT NOT NULL CHECK (sender IN ('user', 'ai')),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    )
  `);

  db.run(`
    CREATE INDEX IF NOT EXISTS idx_messages_conversation
      ON messages(conversation_id, created_at)
  `);

  saveDb();
}

export interface Conversation {
  id: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender: "user" | "ai";
  text: string;
  created_at: string;
}

function rowToMessage(columns: string[], values: unknown[]): Message {
  const row: Record<string, unknown> = {};
  columns.forEach((col, i) => {
    row[col] = values[i];
  });
  return row as unknown as Message;
}

export function createConversation(id: string): void {
  db.run("INSERT INTO conversations (id) VALUES (?)", [id]);
  saveDb();
}

export function conversationExists(id: string): boolean {
  const stmt = db.prepare("SELECT 1 FROM conversations WHERE id = ?");
  stmt.bind([id]);
  const exists = stmt.step();
  stmt.free();
  return exists;
}

export function insertMessage(
  id: string,
  conversationId: string,
  sender: "user" | "ai",
  text: string
): Message {
  db.run(
    "INSERT INTO messages (id, conversation_id, sender, text) VALUES (?, ?, ?, ?)",
    [id, conversationId, sender, text]
  );
  saveDb();

  const stmt = db.prepare("SELECT * FROM messages WHERE id = ?");
  stmt.bind([id]);
  stmt.step();
  const msg = rowToMessage(stmt.getColumnNames(), stmt.get());
  stmt.free();
  return msg;
}

export function getMessages(conversationId: string): Message[] {
  const stmt = db.prepare(
    "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC"
  );
  stmt.bind([conversationId]);

  const messages: Message[] = [];
  while (stmt.step()) {
    messages.push(rowToMessage(stmt.getColumnNames(), stmt.get()));
  }
  stmt.free();
  return messages;
}

export function getRecentMessages(
  conversationId: string,
  limit = 20
): Message[] {
  const stmt = db.prepare(
    `SELECT * FROM messages WHERE conversation_id = ?
     ORDER BY created_at DESC LIMIT ?`
  );
  stmt.bind([conversationId, limit]);

  const messages: Message[] = [];
  while (stmt.step()) {
    messages.push(rowToMessage(stmt.getColumnNames(), stmt.get()));
  }
  stmt.free();
  return messages.reverse();
}
