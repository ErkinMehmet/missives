import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Camera, ChevronRight, Settings } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, Carte, Champ, Erreur, Ligne } from "@/composants/ui";
import { lireAge } from "@/format";
import { choisirPhoto, memoriserProfils, useMoi } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import { espace, useCouleurs } from "@/theme";

/** Mon profil, visible par mes amis : pseudo, photo, âge, loisirs, bio. */
export default function MonProfil() {
  const c = useCouleurs();
  const router = useRouter();
  const { moi, erreur: erreurMoi, recharger } = useMoi();
  const [pseudo, setPseudo] = useState("");
  const [age, setAge] = useState("");
  const [loisirs, setLoisirs] = useState("");
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState<"profil" | "photo" | null>(null);

  useEffect(() => {
    if (!moi) return;
    setPseudo(moi.pseudo);
    setAge(moi.age ? String(moi.age) : "");
    setLoisirs(moi.loisirs ?? "");
    setBio(moi.bio ?? "");
  }, [moi]);

  if (!moi) {
    return (
      <View style={{ flex: 1, backgroundColor: c.fond, padding: espace.lg }}>
        <Erreur texte={erreurMoi} />
      </View>
    );
  }

  const modifie = pseudo !== moi.pseudo || age !== (moi.age ? String(moi.age) : "") || loisirs !== (moi.loisirs ?? "") || bio !== (moi.bio ?? "");

  async function enregistrer() {
    setMessage(null);
    const p = pseudo.trim();
    if (!p) return setMessage({ ok: false, texte: "Choisissez un pseudo." });
    const a = lireAge(age);
    if (a === undefined) return setMessage({ ok: false, texte: "Âge : un nombre entre 13 et 120 (ou laissez vide)." });
    setOccupe("profil");
    try {
      await api.majProfil(moi!.id, { pseudo: p, age: a, loisirs: loisirs.trim() || null, bio: bio.trim() || null });
      await recharger();
      setMessage({ ok: true, texte: "Profil enregistré." });
    } catch (e) {
      setMessage({ ok: false, texte: messageErreur(e) });
    } finally {
      setOccupe(null);
    }
  }

  async function changerPhoto() {
    try {
      const photo = await choisirPhoto(true);
      if (!photo) return;
      setOccupe("photo");
      const ancien = moi!.avatar;
      const chemin = await api.envoyerPhoto(`avatars/${moi!.id}`, photo.base64);
      await api.majProfil(moi!.id, { avatar: chemin });
      if (ancien) await api.supprimerPhoto(ancien).catch(() => {});
      await recharger();
      memoriserProfils([{ ...moi!, avatar: chemin }]);
    } catch (e) {
      Alert.alert("Photo", messageErreur(e));
    } finally {
      setOccupe(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, gap: espace.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={changerPhoto} style={{ alignItems: "center", gap: espace.sm }} accessibilityLabel="Changer la photo de profil">
          <View>
            <Avatar pseudo={moi.pseudo} chemin={moi.avatar} taille={110} />
            <View style={{ position: "absolute", right: 0, bottom: 0, backgroundColor: c.accent, borderRadius: 18, padding: 7, borderWidth: 3, borderColor: c.fond }}>
              <Camera size={18} color="#fff" />
            </View>
          </View>
          <Text style={{ color: c.accentFonce, fontWeight: "600" }}>{occupe === "photo" ? "Envoi…" : "Changer la photo"}</Text>
        </Pressable>

        <Carte style={{ gap: espace.md }}>
          <Champ libelle="Pseudo" value={pseudo} onChangeText={setPseudo} maxLength={40} autoCapitalize="words" />
          <Champ libelle="Âge" value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} placeholder="Facultatif" />
          <Champ libelle="Loisirs" value={loisirs} onChangeText={setLoisirs} maxLength={300} placeholder="Cuisine, randonnée, jeux de société…" />
          <Champ libelle="À propos de moi" value={bio} onChangeText={setBio} maxLength={500} multiline placeholder="Quelques mots pour vos amis" />
          {message && <Text style={{ color: message.ok ? c.succes : c.danger }}>{message.texte}</Text>}
          <Bouton libelle="Enregistrer" onPress={enregistrer} desactive={!modifie} occupe={occupe === "profil"} />
          <Text style={{ color: c.texteDoux, fontSize: 12 }}>
            Visible par vos amis et les membres de vos groupes. Si vous activez l'IA dans un chat, votre pseudo et vos loisirs lui sont transmis pour personnaliser ses réponses.
          </Text>
        </Carte>

        <Ligne
          onPress={() => router.push("/compte")}
          gauche={<Settings size={22} color={c.texte} />}
          titre="Mon compte"
          sousTitre="Mot de passe, déconnexion, suppression"
          droite={<ChevronRight size={20} color={c.texteDoux} />}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
