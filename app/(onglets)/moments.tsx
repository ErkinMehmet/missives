import { useState } from "react";
import { Alert, FlatList, Text } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, EtatVide, Ligne } from "@/composants/ui";
import { useMoi, useProfils, useRequete } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import { espace, useCouleurs } from "@/theme";

/** Un espace « moments » par ami : choisir l'ami. */
export default function Moments() {
  const c = useCouleurs();
  const router = useRouter();
  const { moi } = useMoi();
  const { donnees, chargement, recharger } = useRequete(api.amities, [moi?.id]);
  const ids = (donnees ?? []).filter((a) => a.statut === "acceptee").map((a) => (a.demandeur === moi?.id ? a.destinataire : a.demandeur));
  const profils = useProfils(ids);
  ids.sort((x, y) => (profils.get(x)?.pseudo ?? "").localeCompare(profils.get(y)?.pseudo ?? "", "fr"));
  const [ouverture, setOuverture] = useState<string | null>(null);

  async function ouvrir(ami: string) {
    setOuverture(ami);
    try {
      const id = await api.conversationDirecte(ami);
      router.push({ pathname: "/stories/[id]", params: { id } });
    } catch (e) {
      Alert.alert("Oups", messageErreur(e));
    } finally {
      setOuverture(null);
    }
  }

  return (
    <FlatList
      style={{ backgroundColor: c.fond }}
      contentContainerStyle={{ padding: espace.lg, gap: espace.sm, flexGrow: 1 }}
      data={ids}
      keyExtractor={(id) => id}
      onRefresh={recharger}
      refreshing={chargement && !!donnees}
      ListHeaderComponent={
        ids.length ? <Text style={{ color: c.texteDoux, marginBottom: espace.sm }}>Un album privé avec chaque ami : vos moments importants, avec texte, photo et date.</Text> : undefined
      }
      ListEmptyComponent={
        chargement ? undefined : (
          <EtatVide emoji="📸" titre="Aucun moment pour l'instant" message="Ajoutez un ami pour créer votre premier album de moments partagés." action={<Bouton libelle="Ajouter un ami" onPress={() => router.push("/amis")} />} />
        )
      }
      renderItem={({ item: id }) => {
        const p = profils.get(id);
        return (
          <Ligne
            onPress={() => void ouvrir(id)}
            gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
            titre={p?.pseudo ?? "…"}
            sousTitre={ouverture === id ? "Ouverture…" : "Nos moments"}
            droite={<ChevronRight size={20} color={c.texteDoux} />}
          />
        );
      }}
    />
  );
}
