import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { KeyRound, LogOut, Trash2 } from "lucide-react-native";

import { Bouton, Carte, Champ } from "@/composants/ui";
import { oublierProfils } from "@/hooks";
import { desactiverNotifications } from "@/notifications";
import { useSession } from "@/nuage/session";
import { messageErreur, supabase } from "@/nuage/supabase";
import { espace, useCouleurs } from "@/theme";

/** Mon compte : mot de passe, déconnexion et suppression du compte (exigée par Google Play et l'App Store). */
export default function Compte() {
  const c = useCouleurs();
  const { session } = useSession();
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function changerMotDePasse() {
    setMessage(null);
    if (nouveau.length < 8) return setMessage({ ok: false, texte: "Au moins 8 caractères." });
    if (nouveau !== confirmation) return setMessage({ ok: false, texte: "Les deux mots de passe ne correspondent pas." });
    setOccupe(true);
    const { error } = await supabase!.auth.updateUser({ password: nouveau });
    setOccupe(false);
    if (error) return setMessage({ ok: false, texte: messageErreur(error) });
    setNouveau("");
    setConfirmation("");
    setMessage({ ok: true, texte: "Mot de passe changé." });
  }

  function deconnecter() {
    Alert.alert("Se déconnecter ?", "Vos discussions restent en ligne : vous les retrouverez en vous reconnectant.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Se déconnecter",
        style: "destructive",
        onPress: async () => {
          await desactiverNotifications(); // avant : il faut encore être connecté pour retirer le jeton
          await supabase!.auth.signOut();
          oublierProfils();
        },
      },
    ]);
  }

  function supprimerCompte() {
    Alert.alert(
      "Supprimer votre compte ?",
      "Votre compte sera supprimé définitivement, dans TOUTES les apps qui l'utilisent. Dans Missives : votre profil, vos amitiés, vos stories et votre place dans les groupes. Vos anciens messages restent visibles par vos amis, sans votre nom. Action irréversible.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer",
          style: "destructive",
          onPress: () =>
            Alert.alert("Dernière confirmation", "Tout supprimer maintenant ?", [
              { text: "Annuler", style: "cancel" },
              { text: "Oui, supprimer", style: "destructive", onPress: () => void confirmerSuppression() },
            ]),
        },
      ],
    );
  }

  async function confirmerSuppression() {
    setOccupe(true);
    const { error } = await supabase!.rpc("supprimer_mon_compte");
    setOccupe(false);
    if (error) return Alert.alert("Suppression impossible", messageErreur(error));
    await supabase!.auth.signOut({ scope: "local" }); // le compte n'existe plus : on ferme la session de ce téléphone
    oublierProfils();
  }

  return (
    <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, gap: espace.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Carte style={{ gap: 4 }}>
        <Text style={{ color: c.texteDoux, fontSize: 13 }}>Connecté en tant que</Text>
        <Text style={{ color: c.texte, fontWeight: "800", fontSize: 18 }}>{session?.user.email}</Text>
        <Text style={{ color: c.texteDoux, fontSize: 13 }}>Ce courriel n'est jamais montré à vos amis : ils vous trouvent par votre code ami.</Text>
      </Carte>

      <Carte style={{ gap: espace.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espace.sm }}>
          <KeyRound size={20} color={c.texte} />
          <Text style={{ color: c.texte, fontWeight: "800", fontSize: 16 }}>Changer le mot de passe</Text>
        </View>
        <Champ value={nouveau} onChangeText={setNouveau} placeholder="Nouveau mot de passe" secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Champ value={confirmation} onChangeText={setConfirmation} placeholder="Confirmer" secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        {message && <Text style={{ color: message.ok ? c.succes : c.danger }}>{message.texte}</Text>}
        <Bouton libelle="Changer" onPress={changerMotDePasse} desactive={!nouveau} occupe={occupe} />
      </Carte>

      <Bouton variante="contour" libelle="Se déconnecter" icone={<LogOut size={18} color={c.texte} />} onPress={deconnecter} />

      <Carte style={{ gap: espace.sm }}>
        <Text style={{ color: c.texte, fontWeight: "800", fontSize: 16 }}>Supprimer le compte</Text>
        <Text style={{ color: c.texteDoux }}>Supprime définitivement votre compte (commun à toutes les apps) et vos données Missives.</Text>
        <Bouton variante="danger" libelle="Supprimer mon compte" icone={<Trash2 size={18} color={c.danger} />} onPress={supprimerCompte} desactive={occupe} />
      </Carte>
    </ScrollView>
  );
}
