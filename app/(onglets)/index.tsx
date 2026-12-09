import { useCallback, useLayoutEffect } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { Sparkles, UsersRound } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, EtatVide, Erreur, Ligne, Pastille } from "@/composants/ui";
import { quandCourt } from "@/format";
import { useAuRetour, useMoi, useProfils, useRequete, useTempsReel } from "@/hooks";
import type { ResumeConversation } from "@/types";
import { espace, useCouleurs } from "@/theme";

/** Liste des discussions (chats à deux et groupes), mise à jour en temps réel. */
export default function Discussions() {
  const c = useCouleurs();
  const router = useRouter();
  const navigation = useNavigation();
  const { moi, erreur: erreurMoi } = useMoi();
  const { donnees, erreur, chargement, recharger } = useRequete(api.mesConversations, [moi?.id]);
  const profils = useProfils((donnees ?? []).flatMap((d) => [d.autre_id, d.dernier_auteur]));

  useFocusEffect(
    useCallback(() => {
      void recharger();
    }, [recharger]),
  );
  // Nouveau message, nouveau groupe, membre retiré… : la RLS ne transmet que ce qui me concerne
  useTempsReel("missives_messages", null, () => void recharger(), !!moi);
  useTempsReel("missives_membres", null, () => void recharger(), !!moi);
  useAuRetour(() => void recharger());

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => router.push("/groupe/nouveau")} hitSlop={10} style={{ marginRight: espace.lg }} accessibilityLabel="Nouveau groupe">
          <UsersRound size={24} color={c.accent} />
        </Pressable>
      ),
    });
  }, [navigation, router, c.accent]);

  function apercu(d: ResumeConversation): string {
    if (!d.dernier_contenu) return d.type === "groupe" ? `${d.nb_membres} membres` : "";
    if (d.dernier_type === "ia") return `✨ IA : ${d.dernier_contenu}`;
    if (d.dernier_type === "systeme") return d.dernier_contenu;
    if (d.dernier_auteur === moi?.id) return `Vous : ${d.dernier_contenu}`;
    const auteur = d.dernier_auteur ? profils.get(d.dernier_auteur)?.pseudo : null;
    return d.type === "groupe" && auteur ? `${auteur} : ${d.dernier_contenu}` : d.dernier_contenu;
  }

  return (
    <FlatList
      style={{ backgroundColor: c.fond }}
      contentContainerStyle={{ padding: espace.lg, gap: espace.sm, flexGrow: 1 }}
      data={donnees ?? []}
      keyExtractor={(d) => d.id}
      refreshControl={<RefreshControl refreshing={chargement && !!donnees} onRefresh={recharger} tintColor={c.accent} />}
      ListHeaderComponent={<Erreur texte={erreurMoi ?? erreur} />}
      ListEmptyComponent={
        chargement ? undefined : (
          <EtatVide
            emoji="💬"
            titre="Aucune discussion"
            message="Ajoutez un ami avec son code dans l'onglet Amis, puis écrivez-lui. Vous pouvez aussi créer un groupe."
            action={<Bouton libelle="Ajouter un ami" onPress={() => router.push("/amis")} />}
          />
        )
      }
      renderItem={({ item: d }) => {
        const autre = d.autre_id ? profils.get(d.autre_id) : undefined;
        const titre = d.type === "groupe" ? (d.nom ?? "Groupe") : (autre?.pseudo ?? "…");
        return (
          <Ligne
            onPress={() => router.push({ pathname: "/chat/[id]", params: { id: d.id } })}
            gauche={
              d.type === "groupe" ? (
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.carteDouce, alignItems: "center", justifyContent: "center" }}>
                  <UsersRound size={24} color={c.accent} />
                </View>
              ) : (
                <Avatar pseudo={autre?.pseudo} chemin={autre?.avatar} taille={48} />
              )
            }
            titre={titre}
            sousTitre={apercu(d)}
            droite={
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {d.ia_active && <Sparkles size={14} color={c.ia} />}
                  <Text style={{ color: d.non_lus ? c.accent : c.texteDoux, fontSize: 12 }}>{d.dernier_contenu ? quandCourt(d.dernier_message_le) : ""}</Text>
                </View>
                <Pastille nombre={d.non_lus} />
              </View>
            }
          />
        );
      }}
    />
  );
}
