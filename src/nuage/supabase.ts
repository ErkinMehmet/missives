import "expo-sqlite/localStorage/install";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client Supabase (comptes + données Missives), même projet que les autres apps. Configuré par le fichier .env :
 *   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
 *   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...   (clé « publishable » : publique par conception, protégée par la RLS)
 * Sans ces variables, l'app affiche « Configuration manquante ».
 */
// Seule l'origine compte : une URL copiée avec /rest/v1/ donnerait « Invalid path specified in request URL »
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().match(/^https?:\/\/[^/]+/)?.[0];
const cle = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();

export const supabase: SupabaseClient | null =
  url && cle
    ? createClient(url, cle, {
        auth: {
          storage: globalThis.localStorage, // session conservée dans le téléphone (expo-sqlite)
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      })
    : null;

/** Messages d'erreur Supabase les plus courants, en français. */
export function messageErreur(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  const code = (e as { code?: string })?.code;
  if (code === "invalid_credentials" || /invalid login credentials/i.test(m)) return "Courriel ou mot de passe incorrect.";
  if (code === "email_not_confirmed" || /email not confirmed/i.test(m)) return "Courriel pas encore confirmé : entrez le code reçu par courriel.";
  if (code === "user_already_exists" || /already registered/i.test(m)) return "Un compte existe déjà avec ce courriel. Connectez-vous ou utilisez « Mot de passe oublié ».";
  if (code === "weak_password" || /password should be/i.test(m)) return "Mot de passe trop faible : au moins 8 caractères.";
  if (code === "same_password" || /different from the old/i.test(m)) return "Le nouveau mot de passe doit être différent de l'ancien.";
  if (code === "otp_expired" || /token has expired|token.*invalid|invalid.*(token|otp)/i.test(m)) return "Code invalide ou expiré. Demandez un nouveau code.";
  if (code === "over_email_send_rate_limit" || /rate limit/i.test(m)) return "Trop de courriels envoyés : réessayez dans quelques minutes.";
  if (code === "PGRST205" || code === "PGRST202" || /could not find the (table|function)/i.test(m)) return "Base Missives pas encore installée (supabase/missives.sql : voir docs/supabase.md).";
  if (code === "42501" || /row-level security|permission denied/i.test(m)) return "Action non permise : vous n'êtes peut-être plus amis, ou plus membre de cette conversation.";
  if (/bucket not found/i.test(m)) return "Stockage des photos pas encore installé (supabase/missives.sql).";
  if (/network request failed|fetch failed/i.test(m)) return "Pas de connexion Internet.";
  return m;
}
