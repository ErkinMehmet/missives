import { useState } from "react";
import { ActionSheetIOS, Alert, Platform, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LogOut, UserPlus } from "lucide-react-native";

import * as api from "@/api";
import { ChoixAmis, useSelection } from "@/composants/choix-amis";
import { Avatar, Bouton, Carte, Champ, Erreur, Ligne, TitreSection } from "@/composants/ui";
import { useMoi, useProfils, useRequete, useTempsReel } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import type { Membre } from "@/types";
import { espace, useCouleurs } from "@/theme";

/** Gestion d'un groupe : renommer, ajouter / retirer des membres, nommer un administrateur, quitter. */
export default function GererGroupe() {
  const c = useCouleurs();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { moi } = useMoi();
  const { donnees, erreur, recharger } = useRequete(async () => {
    const [conv, membres] = await Promise.all([api.conversation(id), api.membres(id)]);
    return { conv, membres };
  }, [id]);
  useTempsReel("missives_membres", `conversation_id=eq.${id}`, () => void recharger());

  const membres = donnees?.membres ?? [];
  const profils = useProfils(membres.map((m) => m.user_id));
  const admin = membres.some((m) => m.user_id === moi?.id && m.role === "admin");

  const [nom, setNom] = useState<string | null>(null);
  const [ajout, setAjout] = useState(false);
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const basculer = useSelection()(setChoisis);
  const [occupe, setOccupe] = useState(false);

  async function executer(action: () => Promise<void>) {
    setOccupe(true);
    try {
      await action();
      await recharger();
    } catch (e) {
      Alert.alert("Oups", messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  function actionsMembre(m: Membre) {
    const pseudo = profils.get(m.user_id)?.pseudo ?? "ce membre";
    const options = [
      ...(m.role !== "admin" ? [{ texte: "Nommer administrateur", action: () => api.nommerAdmin(id, m.user_id) }] : []),
      { texte: `Retirer ${pseudo} du groupe`, action: () => api.retirerMembre(id, m.user_id), danger: true },
    ];
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...options.map((o) => o.texte), "Annuler"], cancelButtonIndex: options.length, destructiveButtonIndex: options.length - 1, title: pseudo },
        (i) => i < options.length && void executer(options[i]!.action),
      );
    } else {
      Alert.alert(pseudo, undefined, [...options.map((o) => ({ text: o.texte, style: o.danger ? ("destructive" as const) : ("default" as const), onPress: () => void executer(o.action) })), { text: "Annuler", style: "cancel" as const }]);
    }
  }

  function quitter() {
    Alert.alert("Quitter le groupe ?", "Vous ne verrez plus ses messages. Un membre pourra vous ajouter de nouveau.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Quitter",
        style: "destructive",
        onPress: async () => {
          try {
            await api.retirerMembre(id, moi!.id);
            router.dismissAll();
          } catch (e) {
            Alert.alert("Oups", messageErreur(e));
          }
        },
      },
    ]);
  }

  const nomAffiche = nom ?? donnees?.conv?.nom ?? "";

  return (
    <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Erreur texte={erreur} />
      <Carte style={{ gap: espace.md }}>
        <Champ libelle="Nom du groupe" value={nomAffiche} onChangeText={setNom} maxLength={60} editable={admin} />
        {admin && nom !== null && nom.trim() !== (donnees?.conv?.nom ?? "") && (
          <Bouton libelle="Renommer" onPress={() => void executer(async () => { await api.renommerGroupe(id, nom); setNom(null); })} occupe={occupe} />
        )}
        {!admin && <Text style={{ color: c.texteDoux, fontSize: 12 }}>Seuls les administrateurs peuvent renommer le groupe et gérer les membres.</Text>}
      </Carte>

      <TitreSection titre={`Membres (${membres.length})`} />
      <View style={{ gap: espace.sm }}>
        {membres.map((m) => {
          const p = profils.get(m.user_id);
          const estMoi = m.user_id === moi?.id;
          return (
            <Ligne
              key={m.user_id}
              onPress={admin && !estMoi ? () => actionsMembre(m) : undefined}
              gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
              titre={`${p?.pseudo ?? "…"}${estMoi ? " (vous)" : ""}`}
              sousTitre={m.role === "admin" ? "Administrateur" : null}
            />
          );
        })}
      </View>

      {admin && (
        <>
          <TitreSection titre="Ajouter des amis" />
          {ajout ? (
            <View style={{ gap: espace.md }}>
              <ChoixAmis choisis={choisis} basculer={basculer} exclus={membres.map((m) => m.user_id)} />
              <Bouton
                libelle={`Ajouter${choisis.size ? ` (${choisis.size})` : ""}`}
                desactive={!choisis.size}
                occupe={occupe}
                onPress={() =>
                  void executer(async () => {
                    await api.ajouterMembres(id, [...choisis]);
                    setChoisis(new Set());
                    setAjout(false);
                  })
                }
              />
            </View>
          ) : (
            <Bouton variante="doux" libelle="Ajouter des membres" icone={<UserPlus size={18} color={c.accentFonce} />} onPress={() => setAjout(true)} />
          )}
        </>
      )}

      <View style={{ height: espace.xl }} />
      <Bouton variante="danger" libelle="Quitter le groupe" icone={<LogOut size={18} color={c.danger} />} onPress={quitter} />
    </ScrollView>
  );
}
