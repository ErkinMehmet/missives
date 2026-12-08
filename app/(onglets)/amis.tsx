import { useState } from "react";
import { Alert, RefreshControl, ScrollView, Share, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Check, MessageCircle, Share2, UserPlus, X } from "lucide-react-native";

import * as api from "@/api";
import { Avatar, Bouton, Carte, Champ, EtatVide, Erreur, Ligne, TitreSection } from "@/composants/ui";
import { normaliserCode } from "@/format";
import { useMoi, useProfils, useRequete, useTempsReel } from "@/hooks";
import { messageErreur } from "@/nuage/supabase";
import { espace, rayon, useCouleurs } from "@/theme";

const MESSAGES: Record<api.ResultatDemande, string> = {
  envoyee: "Demande envoyée ! Votre ami doit l'accepter.",
  acceptee: "Cette personne vous avait déjà invité : vous êtes maintenant amis 🎉",
  deja_envoyee: "Demande déjà envoyée : en attente de réponse.",
  deja_amis: "Vous êtes déjà amis.",
};

export default function Amis() {
  const c = useCouleurs();
  const router = useRouter();
  const { moi } = useMoi();
  const { donnees, erreur, chargement, recharger } = useRequete(api.amities, [moi?.id]);
  useTempsReel("missives_amities", null, () => void recharger(), !!moi);

  const liste = donnees ?? [];
  const autreDe = (a: { demandeur: string; destinataire: string }) => (a.demandeur === moi?.id ? a.destinataire : a.demandeur);
  const profils = useProfils(liste.map(autreDe));
  const recues = liste.filter((a) => a.statut === "en_attente" && a.destinataire === moi?.id);
  const envoyees = liste.filter((a) => a.statut === "en_attente" && a.demandeur === moi?.id);
  const amis = liste
    .filter((a) => a.statut === "acceptee")
    .map(autreDe)
    .sort((x, y) => (profils.get(x)?.pseudo ?? "").localeCompare(profils.get(y)?.pseudo ?? "", "fr"));

  const [code, setCode] = useState("");
  const [resultat, setResultat] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState<string | null>(null);

  async function executer(cle: string, action: () => Promise<void>) {
    setOccupe(cle);
    try {
      await action();
      await recharger();
    } catch (e) {
      Alert.alert("Oups", messageErreur(e));
    } finally {
      setOccupe(null);
    }
  }

  async function ajouter() {
    setResultat(null);
    const propre = normaliserCode(code);
    if (propre.length !== 6) return setResultat({ ok: false, texte: "Un code ami a 6 caractères, par exemple K7Q2M9." });
    setOccupe("ajout");
    try {
      const r = await api.demanderAmi(propre);
      setResultat({ ok: true, texte: MESSAGES[r] });
      setCode("");
      await recharger();
    } catch (e) {
      setResultat({ ok: false, texte: messageErreur(e) });
    } finally {
      setOccupe(null);
    }
  }

  async function ouvrirChat(ami: string) {
    await executer(`chat-${ami}`, async () => {
      const id = await api.conversationDirecte(ami);
      router.push({ pathname: "/chat/[id]", params: { id } });
    });
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.fond }}
      contentContainerStyle={{ padding: espace.lg, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={chargement && !!donnees} onRefresh={recharger} tintColor={c.accent} />}
    >
      <Carte style={{ gap: espace.md }}>
        <Text style={{ color: c.texteDoux, fontWeight: "700" }}>Mon code ami</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espace.md }}>
          <Text selectable style={{ color: c.accentFonce, fontSize: 32, fontWeight: "800", letterSpacing: 6, flex: 1 }}>
            {moi?.code_ami ?? "······"}
          </Text>
          <Bouton
            variante="doux"
            libelle="Partager"
            icone={<Share2 size={18} color={c.accentFonce} />}
            desactive={!moi}
            onPress={() => void Share.share({ message: `Ajoute-moi sur Missives 💌 Mon code ami : ${moi?.code_ami}` })}
          />
        </View>
        <Text style={{ color: c.texteDoux, fontSize: 13 }}>Donnez ce code à vos amis : ils pourront vous ajouter. Votre courriel reste privé.</Text>
      </Carte>

      <TitreSection titre="Ajouter un ami" />
      <Carte style={{ gap: espace.md }}>
        <Champ
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          placeholder="Code de votre ami (ex. K7Q2M9)"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={9}
          onSubmitEditing={ajouter}
          style={{ letterSpacing: 3, fontWeight: "700" }}
        />
        {resultat && (
          <Text style={{ color: resultat.ok ? c.succes : c.danger, backgroundColor: resultat.ok ? c.succesDoux : c.dangerDoux, padding: espace.md, borderRadius: rayon.md }}>
            {resultat.texte}
          </Text>
        )}
        <Bouton libelle="Ajouter" icone={<UserPlus size={18} color="#fff" />} onPress={ajouter} desactive={!code.trim()} occupe={occupe === "ajout"} />
      </Carte>

      <Erreur texte={erreur} />

      {recues.length > 0 && (
        <>
          <TitreSection titre={`Demandes reçues (${recues.length})`} />
          <View style={{ gap: espace.sm }}>
            {recues.map((a) => {
              const p = profils.get(a.demandeur);
              return (
                <Ligne
                  key={a.demandeur}
                  gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
                  titre={p?.pseudo ?? "…"}
                  sousTitre={p?.loisirs ? `Loisirs : ${p.loisirs}` : "veut devenir votre ami"}
                  droite={
                    <View style={{ flexDirection: "row", gap: espace.sm }}>
                      <Bouton variante="danger" libelle="" icone={<X size={18} color={c.danger} />} onPress={() => void executer(a.demandeur, () => api.repondreAmi(a.demandeur, false))} desactive={occupe === a.demandeur} />
                      <Bouton libelle="" icone={<Check size={18} color="#fff" />} onPress={() => void executer(a.demandeur, () => api.repondreAmi(a.demandeur, true))} desactive={occupe === a.demandeur} />
                    </View>
                  }
                />
              );
            })}
          </View>
        </>
      )}

      <TitreSection titre={`Mes amis${amis.length ? ` (${amis.length})` : ""}`} />
      {amis.length === 0 && !chargement ? (
        <EtatVide emoji="🤝" titre="Pas encore d'amis" message="Partagez votre code ou entrez celui d'un ami ci-dessus." />
      ) : (
        <View style={{ gap: espace.sm }}>
          {amis.map((id) => {
            const p = profils.get(id);
            return (
              <Ligne
                key={id}
                onPress={() => router.push({ pathname: "/ami/[id]", params: { id } })}
                gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
                titre={p?.pseudo ?? "…"}
                sousTitre={p?.loisirs}
                droite={<Bouton variante="doux" libelle="" icone={<MessageCircle size={18} color={c.accentFonce} />} onPress={() => void ouvrirChat(id)} desactive={occupe === `chat-${id}`} />}
              />
            );
          })}
        </View>
      )}

      {envoyees.length > 0 && (
        <>
          <TitreSection titre="Demandes envoyées" />
          <View style={{ gap: espace.sm }}>
            {envoyees.map((a) => {
              const p = profils.get(a.destinataire);
              return (
                <Ligne
                  key={a.destinataire}
                  gauche={<Avatar pseudo={p?.pseudo} chemin={p?.avatar} />}
                  titre={p?.pseudo ?? "…"}
                  sousTitre="en attente de réponse"
                  droite={<Bouton variante="contour" libelle="Annuler" onPress={() => void executer(a.destinataire, () => api.retirerAmi(a.destinataire))} desactive={occupe === a.destinataire} />}
                />
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}
