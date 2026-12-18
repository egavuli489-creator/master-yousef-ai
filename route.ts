import { sbServer, sbService } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function error(message: string, status: number) {
  return new Response(message, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const supabase = sbServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return error("Unauthorized", 401);

  const required = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "AI_BASE_URL", "AI_API_KEY"];
  if (required.some((key) => !process.env[key])) return error("Server is not fully configured", 503);

  let body: unknown;
  try { body = await req.json(); } catch { return error("Invalid JSON", 400); }
  const input = body as { conversationId?: unknown; message?: unknown };
  const conversationId = typeof input?.conversationId === "string" ? input.conversationId : "";
  const message = typeof input?.message === "string" ? input.message.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !message || message.length > 8000) {
    return error("Invalid input", 400);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("status").eq("id", user.id).single();
  if (profileError || profile?.status !== "active") return error("Account unavailable", 403);

  const { data: conversation } = await supabase
    .from("conversations").select("id").eq("id", conversationId).single();
  if (!conversation) return error("Conversation not found", 404);

  const service = sbService();
  const rateLimit = Math.max(1, Math.min(60, Number(process.env.RATE_LIMIT_PER_MINUTE) || 10));
  const { data: reservation, error: reserveError } = await service.rpc("reserve_chat_request", {
    p_user_id: user.id,
    p_model: process.env.AI_MODEL || "gpt-4o-mini",
    p_rate_limit: rateLimit,
  });
  if (reserveError || !reservation) return error("Could not reserve usage. Apply the latest database migration.", 503);
  if (reservation.status === "rate_limited") return error("Rate limit exceeded. Please wait a moment.", 429);
  if (reservation.status === "quota_exhausted") return error("Monthly quota exhausted", 402);
  const logId = reservation.log_id as number;
  let finalized = false;
  const finish = async (ok: boolean, detail: string | null, refund: boolean) => {
    if (finalized) return;
    finalized = true;
    await service.rpc("finish_chat_request", {
      p_user_id: user.id, p_log_id: logId, p_ok: ok, p_error: detail, p_refund: refund,
    });
  };

  const { data: history, error: historyError } = await supabase
    .from("messages").select("role,content").eq("conversation_id", conversationId)
    .order("created_at", { ascending: false }).limit(20);
  if (historyError) {
    await finish(false, "Could not load conversation history", true);
    return error("Could not load conversation history", 500);
  }

  const baseUrl = process.env.AI_BASE_URL!.replace(/\/+$/, "");
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are MASTER AI. Reply in the user's language. Be accurate and transparent about uncertainty." },
          ...(history || []).reverse(),
          { role: "user", content: message },
        ],
        stream: true,
      }),
      signal: AbortSignal.timeout(90000),
    });
  } catch {
    await finish(false, "AI provider unavailable or timed out", true);
    return error("AI provider unavailable or timed out", 502);
  }

  if (!upstream.ok || !upstream.body) {
    const status = upstream.status;
    await finish(false, `AI provider returned HTTP ${status}`, true);
    return error("AI provider returned an error", 502);
  }

  const { error: userInsertError } = await supabase.from("messages").insert({
    conversation_id: conversationId, role: "user", content: message,
  });
  if (userInsertError) {
    await finish(false, "Could not save user message", true);
    return error("Could not save message", 500);
  }

  let full = "";
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const chunk = JSON.parse(payload).choices?.[0]?.delta?.content;
              if (typeof chunk === "string" && chunk) {
                full += chunk;
                controller.enqueue(encoder.encode(chunk));
              }
            } catch { /* Ignore malformed provider event; continue reading. */ }
          }
        }
        // Some providers omit the final newline; process the last buffered SSE event.
        if (buffer.startsWith("data:")) {
          const payload = buffer.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const chunk = JSON.parse(payload).choices?.[0]?.delta?.content;
              if (typeof chunk === "string" && chunk) {
                full += chunk;
                controller.enqueue(encoder.encode(chunk));
              }
            } catch { /* Ignore malformed final event. */ }
          }
        }
        if (full) {
          const { error: saveError } = await supabase.from("messages").insert({
            conversation_id: conversationId, role: "assistant", content: full,
          });
          await finish(!saveError, saveError ? "Could not save assistant response" : null, false);
        } else {
          await finish(false, "Provider returned an empty response", true);
        }
        controller.close();
      } catch {
        await finish(false, "Stream interrupted", !full);
        if (full) {
          await supabase.from("messages").insert({ conversation_id: conversationId, role: "assistant", content: full });
        }
        controller.error(new Error("AI stream interrupted"));
      } finally {
        reader.releaseLock();
      }
    },
    async cancel() {
      await finish(false, "Client disconnected", !full);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
