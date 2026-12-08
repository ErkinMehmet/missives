import { Text, View } from "react-native";
import { Check } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, EtatVide, Ligne } from "@/composants/ui";
import { useMoi, useProfils, useRequete } from "@/hooks";
import { espace, useCouleurs } from "@/theme";

/** Liste de mes amis à cocher (création de groupe, ajout de membres). `exclus` : déjà membres. */
export function ChoixAmis({ choisis, basculer, exclus = [] }: { choisis: Set<string>; basculer: (id: string) => void; exclus?: string[] }) {
  const c = useCouleurs();
  const { moi } = useMoi();
  const { donnees, chargement } = useRequete(api.amities, [moi?.id]);
  const ids = (donnees ?? [])
    .filter((a) => a.statut === "acceptee")
    .map((a) => (a.demandeur === moi?.id ? a.destinataire : a.demandeur))
    .filter((id) => !exclus.includes(id));
  const profils = useProfils(ids);
  ids.sort((x, y) => (profils.get(x)?.pseudo ?? "").localeCompare(profils.get(y)?.pseudo ?? "", "fr"));

  if (!chargement && !ids.length) {
    return <EtatVide emoji="🤝" titre="Aucun ami à ajouter" message="Ajoutez d'abord des amis avec leur code (onglet Amis)." />;
  }
  return (
    <View style={{ gap: espace.sm }}>
      {ids.map((id) => {
        const p = profils.get(id);
        const coche = choisis.has(id);
        return (
          <Ligne
            key={id}
            onPress={() => basculer(id)}
            gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
            titre={p?.pseudo ?? "…"}
            droite={
              <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: coche ? c.accent : c.bordure, backgroundColor: coche ? c.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                {coche ? <Check size={16} color="#fff" /> : <Text> </Text>}
              </View>
            }
          />
        );
      })}
    </View>
  );
}

export function useSelection() {
  return (set: React.Dispatch<React.SetStateAction<Set<string>>>) => (id: string) =>
    set((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
}
