// Accès aux données Missives (Supabase). Les règles de sécurité sont dans la base (RLS + fonctions) :
// ce module ne fait qu'appeler les tables et fonctions de supabase/missives.sql.
import { decode } from "base64-arraybuffer";
import { FunctionsHttpError } from "@supabase/supabase-js";

import { supabase } from "@/nuage/supabase";
import type { Amitie, Conversation, Membre, Message, Profil, ResumeConversation, Story } from "@/types";

export const BUCKET = "missives-photos";
export const TAILLE_PAGE = 50;

function sb() {
  if (!supabase) throw new Error("Comptes non configurés (fichier .env).");
  return supabase;
}

/** Résultat Supabase → données, ou exception (message traduit plus tard par messageErreur). */
function ok<T>({ data, error }: { data: T | null; error: unknown }): T {
  if (error) throw error;
  return data as T;
}

// ---------- Profil ----------

export async function monProfil(): Promise<Profil> {
  return ok(await sb().rpc("missives_mon_profil"));
}

export async function majProfil(id: string, champs: Partial<Pick<Profil, "pseudo" | "age" | "loisirs" | "bio" | "avatar">>) {
  ok(await sb().from("missives_profils").update(champs).eq("id", id));
}

export async function profils(ids: string[]): Promise<Profil[]> {
  if (!ids.length) return [];
  return ok(await sb().from("missives_profils").select("*").in("id", ids));
}

// ---------- Amis ----------

export async function amities(): Promise<Amitie[]> {
  return ok(await sb().from("missives_amities").select("*").order("cree_le", { ascending: false }));
}

export type ResultatDemande = "envoyee" | "acceptee" | "deja_envoyee" | "deja_amis";

export async function demanderAmi(code: string): Promise<ResultatDemande> {
  return ok(await sb().rpc("missives_demander_ami", { code }));
}

export async function repondreAmi(demandeurId: string, accepter: boolean) {
  ok(await sb().rpc("missives_repondre_ami", { demandeur_id: demandeurId, accepter }));
}

export async function retirerAmi(autre: string) {
  ok(await sb().rpc("missives_retirer_ami", { autre }));
}

// ---------- Conversations ----------

export async function mesConversations(): Promise<ResumeConversation[]> {
  return ok(await sb().rpc("missives_mes_conversations"));
}

/** Conversation à deux avec un ami (créée au besoin). Sert aussi d'espace « stories ». */
export async function conversationDirecte(ami: string): Promise<string> {
  return ok(await sb().rpc("missives_conversation_directe", { ami }));
}

export async function conversation(id: string): Promise<Conversation | null> {
  return ok(await sb().from("missives_conversations").select("id, type, nom, ia_active, ia_active_depuis, cree_par").eq("id", id).maybeSingle());
}

export async function membres(conversationId: string): Promise<Membre[]> {
  return ok(await sb().from("missives_membres").select("*").eq("conversation_id", conversationId).order("ajoute_le"));
}

export async function marquerLu(conversationId: string) {
  ok(await sb().rpc("missives_marquer_lu", { conv: conversationId }));
}

// ---------- Messages ----------

/** Les messages les plus récents (ou ceux avant `avantId`), du plus ancien au plus récent. */
export async function messages(conversationId: string, avantId?: number): Promise<Message[]> {
  let q = sb().from("missives_messages").select("*").eq("conversation_id", conversationId);
  if (avantId) q = q.lt("id", avantId);
  const lignes: Message[] = ok(await q.order("id", { ascending: false }).limit(TAILLE_PAGE));
  return lignes.reverse();
}

/** Rattrapage : les messages arrivés après `apresId` (app revenue au premier plan, connexion rétablie). */
export async function messagesApres(conversationId: string, apresId: number): Promise<Message[]> {
  return ok(
    await sb().from("missives_messages").select("*").eq("conversation_id", conversationId).gt("id", apresId).order("id").limit(500),
  );
}

export async function envoyerMessage(conversationId: string, contenu: string): Promise<Message> {
  return ok(await sb().from("missives_messages").insert({ conversation_id: conversationId, contenu }).select().single());
}

/** Demande une réponse à l'IA (fonction Edge missives-ia). La réponse arrive ensuite en temps réel. */
export async function appelerIA(conversationId: string): Promise<void> {
  const { error } = await sb().functions.invoke("missives-ia", { body: { conversation_id: conversationId } });
  if (!error) return;
  if (error instanceof FunctionsHttpError) {
    const corps = await (error.context as Response).json().catch(() => null);
    throw new Error(corps?.erreur ?? "L'IA est indisponible pour le moment.");
  }
  throw error;
}

// Dernière réponse de la fonction à « l'IA est-elle utilisable ? » (gardée 5 minutes).
let iaStatut: { disponible: boolean; le: number } | null = null;

/**
 * L'IA est-elle utilisable ? Faux si la fonction n'est pas déployée, si la clé ANTHROPIC_API_KEY manque ou est refusée,
 * ou en cas d'erreur réseau. Dans ce cas, l'app n'offre pas d'inviter l'IA.
 */
export async function iaDisponible(): Promise<boolean> {
  if (iaStatut && Date.now() - iaStatut.le < 5 * 60_000) return iaStatut.disponible;
  let disponible = false;
  try {
    const { data, error } = await sb().functions.invoke<{ disponible?: boolean }>("missives-ia", { body: { action: "statut" } });
    disponible = !error && data?.disponible === true;
  } catch {
    /* indisponible */
  }
  iaStatut = { disponible, le: Date.now() };
  return disponible;
}

/** À appeler quand un appel à l'IA échoue : la prochaine vérification interrogera de nouveau la fonction. */
export function oublierStatutIA(): void {
  iaStatut = null;
}

/** Accord pour l'IA dans un chat à deux. Renvoie true si l'IA est maintenant active (les deux ont accepté). */
export async function consentirIA(conversationId: string, oui: boolean): Promise<boolean> {
  return ok(await sb().rpc("missives_consentir_ia", { conv: conversationId, oui }));
}

// ---------- Groupes ----------

export async function creerGroupe(nom: string, ids: string[]): Promise<string> {
  return ok(await sb().rpc("missives_creer_groupe", { nom, membres: ids }));
}

export async function ajouterMembres(conversationId: string, ids: string[]) {
  ok(await sb().rpc("missives_ajouter_membres", { conv: conversationId, membres: ids }));
}

export async function retirerMembre(conversationId: string, membre: string) {
  ok(await sb().rpc("missives_retirer_membre", { conv: conversationId, membre }));
}

export async function renommerGroupe(conversationId: string, nom: string) {
  ok(await sb().rpc("missives_renommer_groupe", { conv: conversationId, nom }));
}

export async function nommerAdmin(conversationId: string, membre: string) {
  ok(await sb().rpc("missives_nommer_admin", { conv: conversationId, membre }));
}

// ---------- Stories ----------

export async function stories(conversationId: string): Promise<Story[]> {
  return ok(await sb().from("missives_stories").select("*").eq("conversation_id", conversationId).order("moment", { ascending: false }));
}

export async function publierStory(s: { conversationId: string; texte: string | null; photo: string | null; moment: Date }) {
  ok(
    await sb()
      .from("missives_stories")
      .insert({ conversation_id: s.conversationId, texte: s.texte, photo: s.photo, moment: s.moment.toISOString() }),
  );
}

export async function supprimerStory(story: Story) {
  ok(await sb().from("missives_stories").delete().eq("id", story.id));
  if (story.photo) await sb().storage.from(BUCKET).remove([story.photo]); // la photo suit la story
}

// ---------- Photos ----------

const aleatoire = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Envoie une photo JPEG (base64) et renvoie son chemin dans le bucket. */
export async function envoyerPhoto(dossier: string, base64: string): Promise<string> {
  const chemin = `${dossier}/${aleatoire()}.jpg`;
  ok(await sb().storage.from(BUCKET).upload(chemin, decode(base64), { contentType: "image/jpeg", upsert: false }));
  return chemin;
}

export async function supprimerPhoto(chemin: string) {
  await sb().storage.from(BUCKET).remove([chemin]);
}

/** Adresse temporaire (1 h) pour afficher une photo du bucket privé. */
export async function urlSignee(chemin: string): Promise<string> {
  const { signedUrl } = ok(await sb().storage.from(BUCKET).createSignedUrl(chemin, 3600));
  return signedUrl;
}
