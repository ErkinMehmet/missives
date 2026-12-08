// Fonctions pures d'affichage (testées par tests/format.test.mts).

/** Même règle que la fonction IA : « @ia » comme mot entier. */
export { mentionneIA } from "../supabase/functions/missives-ia/transcription.ts";

const memeJour = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Heure courte pour une bulle : « 14:05 ». */
export function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
}

/** Pour la liste des discussions : « 14:05 », « hier », « lun. » ou « 3 déc. ». */
export function quandCourt(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  if (memeJour(d, maintenant)) return heure(iso);
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  if (memeJour(d, hier)) return "hier";
  const ecart = (maintenant.getTime() - d.getTime()) / 86_400_000;
  if (ecart < 7) return d.toLocaleDateString("fr-CA", { weekday: "short" });
  return d.toLocaleDateString("fr-CA", { day: "numeric", month: "short", ...(d.getFullYear() !== maintenant.getFullYear() && { year: "numeric" }) });
}

/** Séparateur de jour dans un chat : « Aujourd'hui », « Hier », « mardi 3 décembre 2026 ». */
export function libelleJour(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  if (memeJour(d, maintenant)) return "Aujourd'hui";
  const hier = new Date(maintenant);
  hier.setDate(hier.getDate() - 1);
  if (memeJour(d, hier)) return "Hier";
  return d.toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Date d'un moment (story) : « 7 décembre 2026 à 14:05 ». */
export function dateMoment(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })} à ${heure(iso)}`;
}

/** Faut-il un séparateur de jour entre deux messages consécutifs ? */
export function nouveauJour(precedent: string | undefined, courant: string): boolean {
  return !precedent || !memeJour(new Date(precedent), new Date(courant));
}

/** Initiales pour un avatar sans photo : « Marie-Ève » → « MÈ », « bob » → « B ». */
export function initiales(pseudo: string): string {
  const mots = pseudo.trim().split(/[\s\-_.]+/).filter(Boolean);
  return mots.slice(0, 2).map((m) => m[0]!.toUpperCase()).join("") || "?";
}

/** Code ami saisi : majuscules, sans espaces ni tirets. « k7q-2m9 » → « K7Q2M9 ». */
export function normaliserCode(saisie: string): string {
  return saisie.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Âge saisi → nombre valide (13 à 120) ou null si vide ; undefined si invalide. */
export function lireAge(saisie: string): number | null | undefined {
  const t = saisie.trim();
  if (!t) return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 13 && n <= 120 ? n : undefined;
}

/** « 2026-12-07 » → Date à midi local (ou maintenant si c'est aujourd'hui) ; null si invalide ou dans le futur. */
export function lireDate(saisie: string, maintenant = new Date()): Date | null {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(saisie.trim());
  if (!m) return null;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(a, mo - 1, j, 12, 0, 0);
  if (d.getFullYear() !== a || d.getMonth() !== mo - 1 || d.getDate() !== j) return null; // 31 février, etc.
  if (d.toDateString() === maintenant.toDateString()) return maintenant;
  return d > maintenant || a < 1900 ? null : d;
}

/** Date du jour au format AAAA-MM-JJ (heure locale). */
export function aujourdhui(maintenant = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}
