// Fonction Edge Supabase « missives-ia » : l'agent IA des chats à deux.
//
// Appelée par l'app juste après l'envoi d'un message contenant « @ia ». Elle :
//   1. vérifie le compte (jeton de l'utilisateur), son appartenance au chat et que l'IA y est activée par les deux amis ;
//   2. applique un quota de réponses par jour et par chat ;
//   3. lit les derniers messages écrits depuis l'activation de l'IA ;
//   4. appelle l'API Claude (Haiku 5.5) et enregistre la réponse comme message de type « ia ».
//
// La clé ANTHROPIC_API_KEY est un SECRET Supabase (jamais dans l'app) : voir docs/ia.md.
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournies automatiquement par Supabase.
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

import { CONSIGNES, construireMessages, contexteParticipants, texteReponse, type MessageChat } from "./transcription.ts";

const MODELE = "claude-haiku-5-5";
const REPONSES_MAX_PAR_JOUR = 60; // par conversation : plafond de coût (≈ 2 ¢ par jour et par chat au maximum)
const MESSAGES_DE_CONTEXTE = 40;

const anthropic = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);

  // 1. Qui appelle ?
  const jeton = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const { data: auth } = jeton ? await admin.auth.getUser(jeton) : { data: { user: null } };
  const moi = auth.user?.id;
  if (!moi) return json({ erreur: "Non connecté." }, 401);

  let conversationId: unknown;
  try {
    conversationId = (await req.json())?.conversation_id;
  } catch {
    /* corps invalide */
  }
  if (typeof conversationId !== "string") return json({ erreur: "conversation_id manquant." }, 400);

  const [{ data: conv }, { data: membres }] = await Promise.all([
    admin.from("missives_conversations").select("type, ia_active, ia_active_depuis").eq("id", conversationId).maybeSingle(),
    admin.from("missives_membres").select("user_id").eq("conversation_id", conversationId),
  ]);
  if (!conv || !membres?.some((m) => m.user_id === moi)) return json({ erreur: "Conversation introuvable." }, 404);
  if (conv.type !== "directe" || !conv.ia_active || !conv.ia_active_depuis) {
    return json({ erreur: "L'IA n'est pas activée dans ce chat (il faut l'accord des deux amis)." }, 409);
  }

  // 2. Quota
  const depuis24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("missives_messages")
    .select("id", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .eq("type", "ia")
    .gte("cree_le", depuis24h);
  if ((count ?? 0) >= REPONSES_MAX_PAR_JOUR) {
    return json({ erreur: "L'IA a atteint sa limite de réponses pour aujourd'hui dans ce chat. Réessayez demain !" }, 429);
  }

  // 3. Contexte : derniers messages depuis l'activation, et profils des deux amis
  const [{ data: lignes, error: e1 }, { data: profils, error: e2 }] = await Promise.all([
    admin
      .from("missives_messages")
      .select("auteur_id, type, contenu")
      .eq("conversation_id", conversationId)
      .gte("cree_le", conv.ia_active_depuis)
      .order("id", { ascending: false })
      .limit(MESSAGES_DE_CONTEXTE),
    admin.from("missives_profils").select("id, pseudo, loisirs").in("id", membres.map((m) => m.user_id)),
  ]);
  if (e1 || e2) return json({ erreur: "Lecture impossible." }, 500);

  const pseudos = new Map((profils ?? []).map((p) => [p.id as string, p.pseudo as string]));
  const messages = construireMessages(((lignes ?? []) as MessageChat[]).reverse(), pseudos);
  if (!messages) return json({ ok: true, ignore: true }); // rien à faire : pas de @ia en dernier, ou déjà répondu

  // 4. Appel à Claude
  let texte: string;
  try {
    const reponse = await anthropic.messages.create({
      model: MODELE,
      max_tokens: 2048, // réponses de chat courtes ; laisse aussi la place à la réflexion adaptative
      output_config: { effort: "low" }, // conversation : la réflexion approfondie n'apporte presque rien
      system: [
        { type: "text", text: CONSIGNES },
        { type: "text", text: contexteParticipants(profils ?? []) },
      ],
      messages,
    });
    texte = texteReponse(reponse);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ erreur: "L'IA est très sollicitée : réessayez dans un instant." }, 503);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      console.error("Clé ANTHROPIC_API_KEY absente ou invalide", e.status);
      return json({ erreur: "L'IA n'est pas configurée (clé API)." }, 500);
    }
    if (e instanceof Anthropic.APIError) {
      console.error("Erreur API Claude", e.status, e.message);
      return json({ erreur: "L'IA est indisponible pour le moment." }, 502);
    }
    console.error("Erreur inattendue", e);
    return json({ erreur: "L'IA est indisponible pour le moment." }, 500);
  }

  // 5. La réponse devient un message du chat (diffusé en temps réel aux deux amis)
  const { error } = await admin
    .from("missives_messages")
    .insert({ conversation_id: conversationId, auteur_id: null, type: "ia", contenu: texte });
  if (error) return json({ erreur: "Réponse non enregistrée." }, 500);
  return json({ ok: true });
});
