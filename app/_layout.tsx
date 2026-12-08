import { ScrollView, Text } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { Carte } from "@/composants/ui";
import { MoiProvider } from "@/hooks";
import { SessionProvider, useSession } from "@/nuage/session";
import { espace, useCouleurs } from "@/theme";

export default function RootLayout() {
  return (
    <SessionProvider>
      <MoiProvider>
        <StatusBar style="auto" />
        <Navigation />
      </MoiProvider>
    </SessionProvider>
  );
}

/** Connexion OBLIGATOIRE : sans session, seul l'écran de connexion est accessible. */
function Navigation() {
  const c = useCouleurs();
  const { configure, pret, session } = useSession();

  if (!configure) {
    return (
      <ScrollView style={{ backgroundColor: c.fond }} contentContainerStyle={{ padding: espace.lg, paddingTop: 80 }}>
        <Carte>
          <Text style={{ color: c.texte, fontWeight: "800", fontSize: 18 }}>Configuration manquante</Text>
          <Text style={{ color: c.texteDoux }}>
            Ajoutez EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_KEY (fichier .env, ou variables Expo pour une publication). Voir docs/supabase.md.
          </Text>
        </Carte>
      </ScrollView>
    );
  }
  if (!pret) return null; // lecture de la session enregistrée

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.fond },
        headerTintColor: c.texte,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.fond },
        headerBackTitle: "Retour",
      }}
    >
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(onglets)" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[id]" options={{ title: "" }} />
        <Stack.Screen name="groupe/nouveau" options={{ title: "Nouveau groupe", presentation: "modal" }} />
        <Stack.Screen name="groupe/[id]" options={{ title: "Gérer le groupe" }} />
        <Stack.Screen name="ami/[id]" options={{ title: "" }} />
        <Stack.Screen name="stories/[id]" options={{ title: "Nos moments" }} />
        <Stack.Screen name="stories/nouvelle" options={{ title: "Nouveau moment", presentation: "modal" }} />
        <Stack.Screen name="compte" options={{ title: "Mon compte" }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="connexion" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
