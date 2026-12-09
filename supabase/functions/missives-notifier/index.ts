// Fonction Edge Supabase « missives-notifier » : notification push d'un nouveau message.
//
// L'app l'appelle juste après avoir envoyé un message, avec { message_id }. La fonction vérifie que l'appelant
// en est bien l'auteur, marque le message comme notifié (une seule fois, même si l'appel est répété), puis
// envoie la notification aux autres membres du chat (voir ../_shared/notifier.ts).
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournies automatiquement par Supabase ; aucun autre secret.
import { createClient } from "@supabase/supabase-js";

import { notifierMessage } from "../_shared/notifier.ts";

const RECENT_MS = 5 * 60_000; // on ne notifie pas un vieux message

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);

  const jeton = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: auth } = jeton ? await admin.auth.getUser(jeton) : { data: { user: null } };
  const moi = auth.user?.id;
  if (!moi) return json({ erreur: "Non connecté." }, 401);

  let messageId: unknown;
  try {
    messageId = (await req.json())?.message_id;
  } catch {
    /* corps invalide */
  }
  if (typeof messageId !== "number" || !Number.isInteger(messageId)) return json({ erreur: "message_id manquant." }, 400);

  // Marque atomiquement : seul le premier appel pour ce message, par son auteur, passe
  const { data: m } = await admin
    .from("missives_messages")
    .update({ notifie_le: new Date().toISOString() })
    .eq("id", messageId)
    .eq("auteur_id", moi)
    .eq("type", "texte")
    .is("notifie_le", null)
    .gte("cree_le", new Date(Date.now() - RECENT_MS).toISOString())
    .select("conversation_id, contenu")
    .maybeSingle();
  if (!m) return json({ ok: true, ignore: true });

  await notifierMessage(admin, { conversationId: m.conversation_id, auteurId: moi, type: "texte", contenu: m.contenu });
  return json({ ok: true });
});
