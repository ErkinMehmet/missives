import { useLayoutEffect } from "react";
import { Alert, FlatList, Image, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Plus } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, Carte, EtatVide, Erreur } from "@/composants/ui";
import { dateMoment } from "@/format";
import { useAuRetour, useMoi, usePhoto, useProfils, useRequete, useTempsReel } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import type { Story } from "@/types";
import { espace, rayon, useCouleurs } from "@/theme";

/** Album de moments partagé entre deux amis (rattaché à leur conversation directe). */
export default function Stories() {
  const c = useCouleurs();
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { moi } = useMoi();
  const { donnees, erreur, chargement, recharger } = useRequete(async () => {
    const [liste, membres] = await Promise.all([api.stories(id), api.membres(id)]);
    return { liste, autre: membres.find((m) => m.user_id !== moi?.id)?.user_id };
  }, [id, moi?.id]);
  useTempsReel("missives_stories", `conversation_id=eq.${id}`, () => void recharger());
  useAuRetour(() => void recharger());
  const profils = useProfils([moi?.id, donnees?.autre, ...(donnees?.liste ?? []).map((s) => s.auteur_id)]);
  const autre = donnees?.autre ? profils.get(donnees.autre) : undefined;

  const nouveau = () => router.push({ pathname: "/stories/nouvelle", params: { conv: id } });

  useLayoutEffect(() => {
    navigation.setOptions({
      title: autre ? `Nos moments · ${autre.pseudo}` : "Nos moments",
      headerRight: () => (
        <Pressable onPress={nouveau} hitSlop={10} accessibilityLabel="Nouveau moment">
          <Plus size={26} color={c.accent} />
        </Pressable>
      ),
    });
  });

  function supprimer(s: Story) {
    Alert.alert("Supprimer ce moment ?", "Il disparaîtra pour vous deux.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await api.supprimerStory(s);
            await recharger();
          } catch (e) {
            Alert.alert("Oups", messageErreur(e));
          }
        },
      },
    ]);
  }

  return (
    <FlatList
      style={{ backgroundColor: c.fond }}
      contentContainerStyle={{ padding: espace.lg, gap: espace.lg, flexGrow: 1, paddingBottom: 48 }}
      data={donnees?.liste ?? []}
      keyExtractor={(s) => s.id}
      onRefresh={recharger}
      refreshing={chargement && !!donnees}
      ListHeaderComponent={<Erreur texte={erreur} />}
      ListEmptyComponent={
        chargement ? undefined : (
          <EtatVide
            emoji="💞"
            titre="Votre album est vide"
            message={`Publiez un premier moment avec ${autre?.pseudo ?? "votre ami"} : une photo, quelques mots, une date à retenir.`}
            action={<Bouton libelle="Nouveau moment" onPress={nouveau} />}
          />
        )
      }
      renderItem={({ item: s }) => {
        const auteur = profils.get(s.auteur_id);
        return <CarteMoment story={s} auteur={auteur?.pseudo} avatar={auteur?.avatar} deMoi={s.auteur_id === moi?.id} supprimer={() => supprimer(s)} />;
      }}
    />
  );
}

function CarteMoment({ story: s, auteur, avatar, deMoi, supprimer }: { story: Story; auteur?: string; avatar?: string | null; deMoi: boolean; supprimer: () => void }) {
  const c = useCouleurs();
  const url = usePhoto(s.photo);
  return (
    <Pressable onLongPress={deMoi ? supprimer : undefined} delayLongPress={400}>
      <Carte style={{ padding: 0, overflow: "hidden", gap: 0 }}>
        {s.photo && (
          <View style={{ aspectRatio: 4 / 3, backgroundColor: c.carteDouce }}>{url && <Image source={{ uri: url }} style={{ flex: 1 }} resizeMode="cover" />}</View>
        )}
        <View style={{ padding: espace.lg, gap: espace.sm }}>
          <Text style={{ color: c.accentFonce, fontWeight: "800" }}>{dateMoment(s.moment)}</Text>
          {s.texte && <Text style={{ color: c.texte, fontSize: 16, lineHeight: 23 }}>{s.texte}</Text>}
          <View style={{ flexDirection: "row", alignItems: "center", gap: espace.sm, marginTop: espace.xs }}>
            <Avatar pseudo={auteur} chemin={avatar} taille={22} />
            <Text style={{ color: c.texteDoux, fontSize: 13, flex: 1 }}>
              {deMoi ? "Vous" : (auteur ?? "…")}
              {deMoi ? " · appui long pour supprimer" : ""}
            </Text>
          </View>
        </View>
      </Carte>
      <View style={{ position: "absolute", left: -espace.sm, top: espace.lg, width: 4, height: 24, borderRadius: rayon.sm, backgroundColor: c.accent }} />
    </Pressable>
  );
}
