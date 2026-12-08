import { useLayoutEffect, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Heart, MessageCircle, UserMinus } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, Carte } from "@/composants/ui";
import { useProfils } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import { espace, useCouleurs } from "@/theme";

/** Profil d'un ami : âge, loisirs, bio ; écrire, voir nos moments, retirer des amis. */
export default function ProfilAmi() {
  const c = useCouleurs();
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = useProfils([id]).get(id);
  const [occupe, setOccupe] = useState(false);

  useLayoutEffect(() => navigation.setOptions({ title: p?.pseudo ?? "" }), [navigation, p?.pseudo]);

  async function ouvrir(ecran: "/chat/[id]" | "/stories/[id]") {
    setOccupe(true);
    try {
      const conv = await api.conversationDirecte(id);
      router.push({ pathname: ecran, params: { id: conv } });
    } catch (e) {
      Alert.alert("Oups", messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  function retirer() {
    Alert.alert(`Retirer ${p?.pseudo ?? "cet ami"} ?`, "Vous ne pourrez plus vous écrire, et l'IA sera retirée de votre chat. L'historique et vos moments restent visibles. Vous pourrez redevenir amis avec son code.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Retirer",
        style: "destructive",
        onPress: async () => {
          try {
            await api.retirerAmi(id);
            router.back();
          } catch (e) {
            Alert.alert("Oups", messageErreur(e));
          }
        },
      },
    ]);
  }

  const info = (libelle: string, valeur: string | number | null | undefined) =>
    valeur ? (
      <View style={{ gap: 2 }}>
        <Text style={{ color: c.texteDoux, fontSize: 13, fontWeight: "700" }}>{libelle}</Text>
        <Text style={{ color: c.texte, fontSize: 16 }}>{valeur}</Text>
      </View>
    ) : null;

  return (
    <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, gap: espace.lg, paddingBottom: 48 }}>
      <View style={{ alignItems: "center", gap: espace.sm }}>
        <Avatar pseudo={p?.pseudo} chemin={p?.avatar} taille={110} />
        <Text style={{ color: c.texte, fontSize: 26, fontWeight: "800" }}>{p?.pseudo ?? "…"}</Text>
      </View>
      {(p?.age || p?.loisirs || p?.bio) && (
        <Carte style={{ gap: espace.md }}>
          {info("Âge", p?.age ? `${p.age} ans` : null)}
          {info("Loisirs", p?.loisirs)}
          {info("À propos", p?.bio)}
        </Carte>
      )}
      <Bouton libelle="Écrire" icone={<MessageCircle size={18} color="#fff" />} onPress={() => void ouvrir("/chat/[id]")} occupe={occupe} />
      <Bouton variante="doux" libelle="Nos moments" icone={<Heart size={18} color={c.accentFonce} />} onPress={() => void ouvrir("/stories/[id]")} desactive={occupe} />
      <Bouton variante="danger" libelle="Retirer des amis" icone={<UserMinus size={18} color={c.danger} />} onPress={retirer} />
    </ScrollView>
  );
}
