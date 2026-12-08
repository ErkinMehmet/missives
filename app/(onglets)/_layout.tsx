import { Tabs } from "expo-router";
import { Heart, MessageCircle, UserRound, Users } from "lucide-react-native";

import * as api from "@/api";
import { useMoi, useRequete, useTempsReel } from "@/hooks";
import { useCouleurs } from "@/theme";

export default function OngletsLayout() {
  const c = useCouleurs();
  const { moi } = useMoi();
  // Pastille sur « Amis » : demandes reçues en attente
  const { donnees: amities, recharger } = useRequete(api.amities, [moi?.id]);
  useTempsReel("missives_amities", null, () => void recharger(), !!moi);
  const demandes = (amities ?? []).filter((a) => a.statut === "en_attente" && a.destinataire === moi?.id).length;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.texteDoux,
        tabBarStyle: { backgroundColor: c.carte, borderTopColor: c.bordure },
        tabBarLabelStyle: { fontWeight: "600" },
        headerStyle: { backgroundColor: c.fond },
        headerTintColor: c.texte,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: "800", fontSize: 22 },
        headerTitleAlign: "left",
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Discussions", tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} /> }} />
      <Tabs.Screen
        name="amis"
        options={{
          title: "Amis",
          tabBarBadge: demandes || undefined,
          tabBarBadgeStyle: { backgroundColor: c.accent, color: "#fff" },
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
      <Tabs.Screen name="moments" options={{ title: "Moments", tabBarIcon: ({ color, size }) => <Heart color={color} size={size} /> }} />
      <Tabs.Screen name="profil" options={{ title: "Profil", tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} /> }} />
    </Tabs>
  );
}
