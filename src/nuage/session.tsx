import { createContext, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/nuage/supabase";

type EtatSession = {
  /** Comptes configurés (.env) ; sinon l'app reste locale, sans connexion. */
  configure: boolean;
  /** La session enregistrée a été lue (évite d'afficher la page de connexion une fraction de seconde). */
  pret: boolean;
  session: Session | null;
};

const Contexte = createContext<EtatSession>({ configure: false, pret: true, session: null });

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [etat, setEtat] = useState<EtatSession>({ configure: !!supabase, pret: !supabase, session: null });

  useEffect(() => {
    if (!supabase) return;
    let actif = true;
    supabase.auth
      .getSession()
      .then(({ data }) => actif && setEtat({ configure: true, pret: true, session: data.session }))
      .catch(() => actif && setEtat({ configure: true, pret: true, session: null }));
    const { data: abonnement } = supabase.auth.onAuthStateChange((_evenement, session) => {
      if (actif) setEtat({ configure: true, pret: true, session });
    });
    // Renouvellement du jeton seulement quand l'app est au premier plan (recommandation Supabase pour React Native)
    const sb = supabase;
    if (AppState.currentState === "active") sb.auth.startAutoRefresh();
    const ecoute = AppState.addEventListener("change", (e) => (e === "active" ? sb.auth.startAutoRefresh() : sb.auth.stopAutoRefresh()));
    return () => {
      actif = false;
      abonnement.subscription.unsubscribe();
      ecoute.remove();
    };
  }, []);

  return <Contexte.Provider value={etat}>{children}</Contexte.Provider>;
}

export const useSession = () => useContext(Contexte);
