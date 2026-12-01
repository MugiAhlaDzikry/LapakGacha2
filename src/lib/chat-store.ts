import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { ChatMessage, ChatSenderRole } from "./supabase/database.types";
import { createDirectSupabaseClient } from "./supabase/client";

const CHAT_STORE_FILE = path.join(os.tmpdir(), "kronos_chat_messages.json");

const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: "55555555-5555-4555-8555-555555555001",
    session_id: "demo-session-01",
    sender_role: "user",
    sender_name: "KaelThas_ID (081234567890)",
    message:
      "Halo Admin, saya sudah transfer untuk invoice INV-20261113-KRN002. Mohon dicek ya.",
    invoice_number: "INV-20261113-KRN002",
    created_at: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
  },
  {
    id: "55555555-5555-4555-8555-555555555002",
    session_id: "demo-session-01",
    sender_role: "admin",
    sender_name: "Admin LapakGacha.id",
    message:
      "Halo kak! Pembayaran sudah kami terima dan sedang diproses ke akun tujuan. Estimasi 1-3 detik ya.",
    invoice_number: "INV-20261113-KRN002",
    created_at: new Date(Date.now() - 7 * 60 * 1000).toISOString(),
  },
];

function readLocalMessages(): ChatMessage[] {
  try {
    if (!fs.existsSync(CHAT_STORE_FILE)) {
      fs.writeFileSync(
        CHAT_STORE_FILE,
        JSON.stringify(INITIAL_CHAT_MESSAGES, null, 2),
        "utf-8"
      );
      return [...INITIAL_CHAT_MESSAGES];
    }
    const raw = fs.readFileSync(CHAT_STORE_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...INITIAL_CHAT_MESSAGES];
  } catch {
    return [...INITIAL_CHAT_MESSAGES];
  }
}

function writeLocalMessages(messages: ChatMessage[]) {
  try {
    fs.writeFileSync(CHAT_STORE_FILE, JSON.stringify(messages, null, 2), "utf-8");
  } catch {
    // Ignore filesystem errors on read-only environments
  }
}

export interface ChatSessionSummary {
  session_id: string;
  user_name: string;
  last_message: string;
  last_sender_role: ChatSenderRole;
  last_at: string;
  invoice_number: string | null;
  message_count: number;
}

export async function listChatMessages(
  sessionId?: string
): Promise<ChatMessage[]> {
  const supabase = createDirectSupabaseClient();
  if (supabase) {
    try {
      let query = supabase
        .from("chat_messages")
        .select("*")
        .order("created_at", { ascending: true });

      if (sessionId) {
        query = query.eq("session_id", sessionId);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        return data as ChatMessage[];
      }
    } catch {
      // Fallback to local store
    }
  }

  const local = readLocalMessages();
  const filtered = sessionId
    ? local.filter((m) => m.session_id === sessionId)
    : local;

  return filtered.sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

export function buildChatSessions(
  messages: ChatMessage[]
): ChatSessionSummary[] {
  const map = new Map<string, ChatMessage[]>();

  for (const msg of messages) {
    const existing = map.get(msg.session_id) || [];
    existing.push(msg);
    map.set(msg.session_id, existing);
  }

  const sessions: ChatSessionSummary[] = [];
  for (const [session_id, msgs] of map.entries()) {
    const sorted = [...msgs].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    const last = sorted[sorted.length - 1];
    const firstUser = sorted.find((m) => m.sender_role === "user");
    const invoice =
      [...sorted].reverse().find((m) => m.invoice_number)?.invoice_number ||
      null;

    sessions.push({
      session_id,
      user_name: firstUser?.sender_name || `User (${session_id.slice(0, 8)})`,
      last_message: last.message,
      last_sender_role: last.sender_role,
      last_at: last.created_at,
      invoice_number: invoice,
      message_count: sorted.length,
    });
  }

  return sessions.sort(
    (a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime()
  );
}

export async function addChatMessage(input: {
  session_id: string;
  sender_role: ChatSenderRole;
  sender_name: string;
  message: string;
  invoice_number?: string | null;
}): Promise<ChatMessage> {
  const newMsg: ChatMessage = {
    id: crypto.randomUUID(),
    session_id: input.session_id.trim(),
    sender_role: input.sender_role,
    sender_name: input.sender_name.trim(),
    message: input.message.trim(),
    invoice_number: input.invoice_number?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const supabase = createDirectSupabaseClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("chat_messages")
        .insert({
          id: newMsg.id,
          session_id: newMsg.session_id,
          sender_role: newMsg.sender_role,
          sender_name: newMsg.sender_name,
          message: newMsg.message,
          invoice_number: newMsg.invoice_number,
          created_at: newMsg.created_at,
        })
        .select("*")
        .single();

      if (!error && data) {
        return data as ChatMessage;
      }
    } catch {
      // Fallback to local store
    }
  }

  const local = readLocalMessages();
  local.push(newMsg);
  writeLocalMessages(local);
  return newMsg;
}
