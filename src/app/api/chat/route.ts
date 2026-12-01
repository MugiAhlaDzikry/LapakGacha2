import { NextRequest, NextResponse } from "next/server";
import {
  addChatMessage,
  buildChatSessions,
  listChatMessages,
} from "@/lib/chat-store";
import {
  sendDirectTelegramNotification,
  sendDirectWhatsAppNotification,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sessionId = request.nextUrl.searchParams.get("session_id")?.trim();
    const includeAll = request.nextUrl.searchParams.get("all") === "true";

    if (includeAll) {
      const messages = await listChatMessages();
      const sessions = buildChatSessions(messages);
      return NextResponse.json({ sessions, messages });
    }

    if (!sessionId) {
      return NextResponse.json(
        { error: "Parameter session_id atau all=true diperlukan." },
        { status: 400 }
      );
    }

    const messages = await listChatMessages(sessionId);
    return NextResponse.json({ session_id: sessionId, messages });
  } catch (error) {
    console.error("Failed to fetch chat messages:", error);
    return NextResponse.json(
      { error: "Gagal memuat riwayat percakapan." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const sessionId =
      typeof body?.session_id === "string" ? body.session_id.trim() : "";
    const senderRole = body?.sender_role === "admin" ? "admin" : "user";
    const senderName =
      typeof body?.sender_name === "string" && body.sender_name.trim()
        ? body.sender_name.trim()
        : senderRole === "admin"
        ? "Admin LapakGacha.id"
        : "Pembeli";
    const message =
      typeof body?.message === "string" ? body.message.trim() : "";
    const invoiceNumber =
      typeof body?.invoice_number === "string"
        ? body.invoice_number.trim()
        : null;

    if (!sessionId || !message) {
      return NextResponse.json(
        { error: "session_id dan isi pesan wajib diisi." },
        { status: 400 }
      );
    }

    const saved = await addChatMessage({
      session_id: sessionId,
      sender_role: senderRole,
      sender_name: senderName,
      message,
      invoice_number: invoiceNumber,
    });

    // Jika pesan berasal dari user, teruskan notifikasi ke WA Admin & Telegram Admin dengan tag [SID:...]
    if (senderRole === "user") {
      const notifBody = `${message}\n\n[SID:${sessionId}]`;
      await Promise.allSettled([
        sendDirectWhatsAppNotification({
          formattedMessage: notifBody,
          topicLabel: `Live Chat (${senderName})`,
          invoiceNumber: invoiceNumber || undefined,
        }),
        sendDirectTelegramNotification({
          formattedMessage: notifBody,
          topicLabel: `Live Chat (${senderName})`,
          invoiceNumber: invoiceNumber || undefined,
        }),
      ]);
    }

    return NextResponse.json({ success: true, message: saved });
  } catch (error) {
    console.error("Failed to send chat message:", error);
    return NextResponse.json(
      { error: "Gagal mengirim pesan chat." },
      { status: 500 }
    );
  }
}
