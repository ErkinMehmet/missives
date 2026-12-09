// Envoi des notifications push d'un nouveau message, par le service push d'Expo (qui relaie à Apple et Google).
// Partagé par les fonctions Edge missives-notifier (messages des amis) et missives-ia (réponses de l'IA).
import type { SupabaseClient } from "@supabase/supabase-js";

const EXPO_PUSH = "https://exp.host/--/api/v2/push/send";
const LONGUEUR_MAX = 180; // aperçu du message dans la notification

export type NouveauMessage = {
  conversationId: string;
  auteurId: string | null; // null pour l'IA
  type: "texte" | "ia";
  contenu: string;
};

const apercu = (t: string) => (t.length > LONGUEUR_MAX ? t.slice(0, LONGUEUR_MAX - 1).trimEnd() + "…" : t);

/** Notifie tous les membres du chat sauf l'auteur. Ne lève jamais d'erreur : une notification ratée ne bloque rien. */
export async function notifierMessage(admin: SupabaseClient, m: NouveauMessage): Promise<void> {
  try {
    const [{ data: conv }, { data: membres }] = await Promise.all([
      admin.from("missives_conversations").select("type, nom").eq("id", m.conversationId).maybeSingle(),
      admin.from("missives_membres").select("user_id").eq("conversation_id", m.conversationId),
    ]);
    const destinataires = (membres ?? []).map((x) => x.user_id as string).filter((id) => id !== m.auteurId);
    if (!conv || !destinataires.length) return;

    const [{ data: jetons }, { data: auteur }] = await Promise.all([
      admin.from("missives_jetons_push").select("jeton").in("user_id", destinataires),
      m.auteurId
        ? admin.from("missives_profils").select("pseudo").eq("id", m.auteurId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    if (!jetons?.length) return;

    const qui = m.type === "ia" ? "✨ IA" : ((auteur?.pseudo as string | undefined) ?? "Nouveau message");
    const groupe = conv.type === "groupe";
    const titre = groupe ? ((conv.nom as string | null) ?? "Groupe") : qui;
    const corps = groupe ? `${qui} : ${apercu(m.contenu)}` : apercu(m.contenu);

    const envois = jetons.map((j) => ({
      to: j.jeton as string,
      title: titre,
      body: corps,
      sound: "default",
      channelId: "messages", // Android : canal créé par l'app
      data: { conversation_id: m.conversationId },
    }));

    // L'API d'Expo accepte 100 notifications par requête
    for (let i = 0; i < envois.length; i += 100) {
      const lot = envois.slice(i, i + 100);
      const rep = await fetch(EXPO_PUSH, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(lot),
      });
      if (!rep.ok) {
        console.error("Push Expo refusé", rep.status, await rep.text());
        continue;
      }
      // Téléphone désinstallé ou notifications révoquées : on oublie le jeton
      const { data: tickets } = (await rep.json()) as { data?: { status: string; details?: { error?: string } }[] };
      const perimes = lot.filter((_, k) => tickets?.[k]?.details?.error === "DeviceNotRegistered").map((e) => e.to);
      if (perimes.length) await admin.from("missives_jetons_push").delete().in("jeton", perimes);
    }
  } catch (e) {
    console.error("Notification non envoyée", e);
  }
}
