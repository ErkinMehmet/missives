import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Bouton, Carte, Lien } from "@/composants/ui";
import { APP } from "@/nuage/config";
import { messageErreur, supabase } from "@/nuage/supabase";
import { espace, rayon, useCouleurs } from "@/theme";

type Mode = "connexion" | "inscription" | "code-inscription" | "oubli" | "code-oubli";

const TITRES: Record<Mode, string> = {
  connexion: "Connexion",
  inscription: "Créer un compte",
  "code-inscription": "Confirmer votre courriel",
  oubli: "Mot de passe oublié",
  "code-oubli": "Nouveau mot de passe",
};

/**
 * Connexion OBLIGATOIRE dans Missives : courriel + mot de passe, création de compte et mot de passe oublié.
 * Les confirmations se font par un code à 6 chiffres reçu par courriel (pas de lien à ouvrir) : fonctionne
 * aussi dans Expo Go. Le même compte sert à toutes les apps (projet Supabase partagé).
 * Une fois connecté, la navigation (app/_layout.tsx, Stack.Protected) ouvre l'app d'elle-même.
 */
export default function Connexion() {
  const c = useCouleurs();
  const [mode, setMode] = useState<Mode>("connexion");
  const [courriel, setCourriel] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const email = courriel.trim().toLowerCase();

  function changer(m: Mode) {
    setMode(m);
    setErreur(null);
    setInfo(null);
    setCode("");
  }

  async function executer(action: () => Promise<void>) {
    setErreur(null);
    setInfo(null);
    setOccupe(true);
    try {
      await action();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  const valider = () =>
    executer(async () => {
      const sb = supabase;
      if (!sb) throw new Error("Comptes non configurés (fichier .env).");
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Entrez une adresse courriel valide.");
      if (mode === "connexion") {
        const { error } = await sb.auth.signInWithPassword({ email, password: motDePasse });
        if (error?.code === "email_not_confirmed") {
          await sb.auth.resend({ type: "signup", email });
          changer("code-inscription");
          setInfo(`Un nouveau code a été envoyé à ${email}.`);
          return;
        }
        if (error) throw error;
      } else if (mode === "inscription") {
        if (motDePasse.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
        const { data, error } = await sb.auth.signUp({ email, password: motDePasse });
        if (error) throw error;
        // Si la confirmation du courriel est désactivée dans Supabase, la session est ouverte tout de suite
        if (!data.session) {
          changer("code-inscription");
          setInfo(`Un code de confirmation a été envoyé à ${email}.`);
        }
      } else if (mode === "code-inscription") {
        const { error } = await sb.auth.verifyOtp({ email, token: code.trim(), type: "signup" });
        if (error) throw error;
      } else if (mode === "oubli") {
        const { error } = await sb.auth.resetPasswordForEmail(email);
        if (error) throw error;
        changer("code-oubli");
        setInfo(`Si un compte existe pour ${email}, un code y a été envoyé.`);
      } else if (mode === "code-oubli") {
        if (motDePasse.length < 8) throw new Error("Le nouveau mot de passe doit contenir au moins 8 caractères.");
        const { error } = await sb.auth.verifyOtp({ email, token: code.trim(), type: "recovery" });
        if (error) throw error;
        const { error: e2 } = await sb.auth.updateUser({ password: motDePasse });
        if (e2) throw e2;
      }
    });

  const renvoyer = () =>
    executer(async () => {
      const { error } =
        mode === "code-inscription" ? await supabase!.auth.resend({ type: "signup", email }) : await supabase!.auth.resetPasswordForEmail(email);
      if (error) throw error;
      setInfo(`Nouveau code envoyé à ${email}.`);
    });

  const champ = {
    color: c.texte,
    borderWidth: 1,
    borderColor: c.bordure,
    borderRadius: rayon.md,
    paddingHorizontal: espace.md,
    paddingVertical: 13,
    fontSize: 16,
    backgroundColor: c.carte,
  } as const;
  const avecCode = mode === "code-inscription" || mode === "code-oubli";
  const avecMotDePasse = mode === "connexion" || mode === "inscription" || mode === "code-oubli";
  const libelle = { connexion: "Se connecter", inscription: "Créer le compte", "code-inscription": "Confirmer", oubli: "Recevoir un code", "code-oubli": "Changer le mot de passe" }[mode];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fond, paddingTop: 48 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: espace.lg, gap: espace.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: c.accent, borderRadius: rayon.lg, padding: espace.xl, alignItems: "center", gap: 4 }}>
          <Text style={{ fontSize: 44 }}>{APP.emoji}</Text>
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800" }}>{APP.nom}</Text>
          <Text style={{ color: "#ffffffdd", textAlign: "center" }}>{APP.slogan}</Text>
        </View>

        <Carte style={{ gap: espace.md }}>
          <Text style={{ color: c.texte, fontSize: 20, fontWeight: "800" }}>{TITRES[mode]}</Text>
          {info && <Text style={{ color: c.accentFonce, backgroundColor: c.accentDoux, padding: espace.md, borderRadius: rayon.md }}>{info}</Text>}

          <TextInput
            value={courriel}
            onChangeText={setCourriel}
            placeholder="Courriel"
            placeholderTextColor={c.texteDoux}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            editable={!avecCode}
            style={[champ, avecCode && { opacity: 0.6 }]}
          />
          {avecCode && (
            <TextInput
              value={code}
              onChangeText={setCode}
              placeholder="Code reçu par courriel"
              placeholderTextColor={c.texteDoux}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={10}
              style={[champ, { letterSpacing: 4, fontSize: 20, textAlign: "center" }]}
            />
          )}
          {avecMotDePasse && (
            <TextInput
              value={motDePasse}
              onChangeText={setMotDePasse}
              placeholder={mode === "code-oubli" ? "Nouveau mot de passe (8 caractères min.)" : mode === "inscription" ? "Mot de passe (8 caractères min.)" : "Mot de passe"}
              placeholderTextColor={c.texteDoux}
              secureTextEntry
              autoComplete={mode === "connexion" ? "current-password" : "new-password"}
              textContentType={mode === "connexion" ? "password" : "newPassword"}
              onSubmitEditing={valider}
              style={champ}
            />
          )}
          {erreur && <Text style={{ color: c.danger }}>{erreur}</Text>}

          {occupe ? <ActivityIndicator color={c.accent} style={{ paddingVertical: 13 }} /> : <Bouton libelle={libelle} onPress={valider} />}

          <View style={{ gap: espace.sm, alignItems: "center" }}>
            {mode === "connexion" && (
              <>
                <Lien texte="Mot de passe oublié ?" onPress={() => changer("oubli")} />
                <Lien texte="Pas de compte ? Créer un compte" onPress={() => changer("inscription")} />
              </>
            )}
            {mode === "inscription" && <Lien texte="Déjà un compte ? Se connecter" onPress={() => changer("connexion")} />}
            {avecCode && <Lien texte="Renvoyer le code" onPress={renvoyer} />}
            {mode !== "connexion" && mode !== "inscription" && <Lien texte="Retour à la connexion" onPress={() => changer("connexion")} />}
          </View>
        </Carte>

        <Text style={{ color: c.texteDoux, textAlign: "center", fontSize: 13 }}>
          Un compte est nécessaire pour retrouver vos amis. Le même compte sert à toutes mes apps.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
