import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import * as ImagePicker from "expo-image-picker";

import * as api from "@/api";
import { useSession } from "@/nuage/session";
import { messageErreur, supabase } from "@/nuage/supabase";
import type { Profil } from "@/types";

// ---------- Requête simple avec rechargement ----------

export function useRequete<T>(charger: () => Promise<T>, deps: unknown[]) {
  const [donnees, setDonnees] = useState<T | undefined>(undefined);
  const [erreur, setErreur] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const appel = useRef(0);

  const recharger = useCallback(async () => {
    const n = ++appel.current;
    setChargement(true);
    try {
      const d = await charger();
      if (n === appel.current) {
        setDonnees(d);
        setErreur(null);
      }
    } catch (e) {
      if (n === appel.current) setErreur(messageErreur(e));
    } finally {
      if (n === appel.current) setChargement(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    void recharger();
  }, [recharger]);

  return { donnees, erreur, chargement, recharger, setDonnees };
}

// ---------- Retour au premier plan ----------

/**
 * Appelle `rappel` quand l'app revient au premier plan. En arrière-plan, le système coupe le WebSocket du temps réel,
 * et Realtime ne renvoie pas les changements manqués : les écrans rechargent donc ce qui a pu changer entretemps.
 */
export function useAuRetour(rappel: () => void) {
  const r = useRef(rappel);
  r.current = rappel;
  useEffect(() => {
    let etat: string = AppState.currentState ?? "active";
    const abo = AppState.addEventListener("change", (suivant) => {
      if (etat.match(/inactive|background/) && suivant === "active") r.current();
      etat = suivant;
    });
    return () => abo.remove();
  }, []);
}

// ---------- Temps réel (Supabase Realtime, filtré par la RLS) ----------

type Changement = { eventType: "INSERT" | "UPDATE" | "DELETE"; new: Record<string, unknown>; old: Record<string, unknown> };

/** Appelle `surChangement` à chaque insertion / modification / suppression dans une table Missives. */
export function useTempsReel(table: string, filtre: string | null, surChangement: (c: Changement) => void, actif = true) {
  const rappel = useRef(surChangement);
  rappel.current = surChangement;
  useEffect(() => {
    if (!supabase || !actif) return;
    const sb = supabase;
    const canal = sb
      .channel(`${table}:${filtre ?? "tout"}:${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table, ...(filtre ? { filter: filtre } : {}) },
        (c: Changement) => rappel.current(c),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(canal);
    };
  }, [table, filtre, actif]);
}

// ---------- Mon profil (chargé à la connexion) ----------

type EtatMoi = { moi: Profil | null; erreur: string | null; recharger: () => Promise<void> };
const ContexteMoi = createContext<EtatMoi>({ moi: null, erreur: null, recharger: async () => {} });

export function MoiProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const [moi, setMoi] = useState<Profil | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const uid = session?.user.id;

  const recharger = useCallback(async () => {
    if (!uid) {
      setMoi(null);
      return;
    }
    try {
      const p = await api.monProfil();
      setMoi(p);
      setErreur(null);
      memoriserProfils([p]);
    } catch (e) {
      setErreur(messageErreur(e));
    }
  }, [uid]);

  useEffect(() => {
    void recharger();
  }, [recharger]);

  return <ContexteMoi.Provider value={{ moi, erreur, recharger }}>{children}</ContexteMoi.Provider>;
}

export const useMoi = () => useContext(ContexteMoi);

// ---------- Cache des profils des autres (pseudo, avatar) ----------

const cacheProfils = new Map<string, Profil>();
const enCours = new Set<string>();
const abonnes = new Set<() => void>();
let versionCache = 0;
const prevenir = () => {
  versionCache++;
  abonnes.forEach((f) => f());
};

export function memoriserProfils(liste: Profil[]) {
  liste.forEach((p) => cacheProfils.set(p.id, p));
  if (liste.length) prevenir();
}

export function oublierProfils() {
  cacheProfils.clear();
  prevenir();
}

/** Profils des ids demandés (chargés au besoin). Les ids invisibles (RLS) restent absents. */
export function useProfils(ids: (string | null | undefined)[]): Map<string, Profil> {
  useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => versionCache,
  );
  const cle = [...new Set(ids.filter((x): x is string => !!x))].sort().join(",");
  useEffect(() => {
    const manquants = cle ? cle.split(",").filter((id) => !cacheProfils.has(id) && !enCours.has(id)) : [];
    if (!manquants.length) return;
    manquants.forEach((id) => enCours.add(id));
    api
      .profils(manquants)
      .then(memoriserProfils)
      .catch(() => {})
      .finally(() => manquants.forEach((id) => enCours.delete(id)));
  }, [cle]);
  return cacheProfils;
}

// ---------- Photos ----------

const cacheUrls = new Map<string, { url: string; expire: number }>();

/** URL signée d'une photo du bucket (mise en cache ~50 min). */
export function usePhoto(chemin: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() => (chemin ? (cacheUrls.get(chemin)?.url ?? null) : null));
  useEffect(() => {
    if (!chemin) return setUrl(null);
    const c = cacheUrls.get(chemin);
    if (c && c.expire > Date.now()) return setUrl(c.url);
    let actif = true;
    api
      .urlSignee(chemin)
      .then((u) => {
        cacheUrls.set(chemin, { url: u, expire: Date.now() + 50 * 60_000 });
        if (actif) setUrl(u);
      })
      .catch(() => actif && setUrl(null));
    return () => {
      actif = false;
    };
  }, [chemin]);
  return url;
}

/** Ouvre la photothèque ; renvoie l'image en JPEG base64 (compressée), ou null si annulé. */
export async function choisirPhoto(carre = false): Promise<{ uri: string; base64: string } | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Autorisez l'accès aux photos dans les réglages du téléphone.");
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: carre,
    aspect: carre ? [1, 1] : undefined,
    quality: 0.6,
    base64: true,
  });
  const a = r.canceled ? null : r.assets[0];
  if (!a?.base64) return null;
  if (a.base64.length > 6_500_000) throw new Error("Photo trop lourde (5 Mo max).");
  return { uri: a.uri, base64: a.base64 };
}
