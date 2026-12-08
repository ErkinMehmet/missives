import { useState } from "react";
import { ScrollView } from "react-native";
import { useRouter } from "expo-router";

import * as api from "@/api";
import { ChoixAmis, useSelection } from "@/composants/choix-amis";
import { Bouton, Champ, Erreur, TitreSection } from "@/composants/ui";
import { messageErreur } from "@/nuage/supabase";
import { espace, useCouleurs } from "@/theme";

export default function NouveauGroupe() {
  const c = useCouleurs();
  const router = useRouter();
  const [nom, setNom] = useState("");
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const basculer = useSelection()(setChoisis);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function creer() {
    setErreur(null);
    setOccupe(true);
    try {
      const id = await api.creerGroupe(nom.trim(), [...choisis]);
      router.dismiss();
      router.push({ pathname: "/chat/[id]", params: { id } });
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, paddingBottom: 48, gap: espace.md }} keyboardShouldPersistTaps="handled">
      <Champ libelle="Nom du groupe" value={nom} onChangeText={setNom} maxLength={60} placeholder="Voyage au Japon, Famille…" autoFocus />
      <TitreSection titre={`Membres${choisis.size ? ` (${choisis.size})` : ""}`} />
      <ChoixAmis choisis={choisis} basculer={basculer} />
      <Erreur texte={erreur} />
      <Bouton libelle="Créer le groupe" onPress={creer} desactive={!nom.trim() || !choisis.size} occupe={occupe} />
    </ScrollView>
  );
}
