import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ImagePlus, X } from "lucide-react-native";

import * as api from "@/api";
import { Bouton, Champ, Erreur } from "@/composants/ui";
import { aujourdhui, lireDate } from "@/format";
import { choisirPhoto } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import { espace, rayon, useCouleurs } from "@/theme";

/** Publier un moment : texte et/ou photo, daté (aujourd'hui par défaut, ou une date passée). */
export default function NouveauMoment() {
  const c = useCouleurs();
  const router = useRouter();
  const { conv } = useLocalSearchParams<{ conv: string }>();
  const [texte, setTexte] = useState("");
  const [date, setDate] = useState(aujourdhui());
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function ajouterPhoto() {
    try {
      const p = await choisirPhoto();
      if (p) setPhoto(p);
    } catch (e) {
      Alert.alert("Photo", messageErreur(e));
    }
  }

  async function publier() {
    setErreur(null);
    const moment = lireDate(date);
    if (!moment) return setErreur("Date invalide : format AAAA-MM-JJ, pas dans le futur.");
    if (!texte.trim() && !photo) return setErreur("Ajoutez un texte ou une photo.");
    setOccupe(true);
    let chemin: string | null = null;
    try {
      if (photo) chemin = await api.envoyerPhoto(`stories/${conv}`, photo.base64);
      await api.publierStory({ conversationId: conv, texte: texte.trim() || null, photo: chemin, moment });
      router.back();
    } catch (e) {
      if (chemin) await api.supprimerPhoto(chemin).catch(() => {});
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, gap: espace.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: rayon.lg }} resizeMode="cover" />
          <Pressable onPress={() => setPhoto(null)} style={{ position: "absolute", top: espace.sm, right: espace.sm, backgroundColor: "#0008", borderRadius: 16, padding: 6 }} accessibilityLabel="Retirer la photo">
            <X size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={ajouterPhoto}
          style={{ aspectRatio: 4 / 3, borderRadius: rayon.lg, borderWidth: 2, borderStyle: "dashed", borderColor: c.bordure, alignItems: "center", justifyContent: "center", gap: espace.sm }}
        >
          <ImagePlus size={36} color={c.accent} />
          <Text style={{ color: c.texteDoux }}>Ajouter une photo (facultatif)</Text>
        </Pressable>
      )}
      <Champ libelle="Ce moment" value={texte} onChangeText={setTexte} multiline maxLength={2000} placeholder="Notre premier concert ensemble, la randonnée sous la pluie…" />
      <Champ libelle="Date du moment" value={date} onChangeText={setDate} placeholder="AAAA-MM-JJ" keyboardType="numbers-and-punctuation" maxLength={10} aide="Aujourd'hui par défaut ; une date passée pour un souvenir." />
      <Erreur texte={erreur} />
      <Bouton libelle="Publier" onPress={publier} occupe={occupe} desactive={!texte.trim() && !photo} />
    </ScrollView>
  );
}
