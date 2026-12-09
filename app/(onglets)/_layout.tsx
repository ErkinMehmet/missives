import { useEffect, useRef } from "react";
import { Tabs, useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { Heart, MessageCircle, UserRound, Users } from "lucide-react-native";

import * as api from "@/api";
import { useAuRetour, useMoi, useRequete, useTempsReel } from "@/hooks";
import { activerNotifications } from "@/notifications";
import { useCouleurs } from "@/theme";

export default function OngletsLayout() {
  const c = useCouleurs();
  const { moi } = useMoi();
  // Pastille sur « Amis » : demandes reçues en attente
  const { donnees: amities, recharger } = useRequete(api.amities, [moi?.id]);
  useTempsReel("missives_amities", null, () => void recharger(), !!moi);
  useAuRetour(() => void recharger());
  useNotifications(moi?.id);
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

/**
 * Une fois connecté : enregistre ce téléphone pour les notifications, et ouvre le bon chat quand on en touche une
 * (y compris quand elle a lancé l'app).
 */
function useNotifications(moiId: string | undefined) {
  const router = useRouter();
  const derniere = Notifications.useLastNotificationResponse();
  const traitee = useRef<string | null>(null);

  useEffect(() => {
    if (moiId) void activerNotifications();
  }, [moiId]);

  useEffect(() => {
    const id = derniere?.notification.request.content.data?.conversation_id;
    const cle = derniere?.notification.request.identifier ?? null;
    if (!moiId || typeof id !== "string" || !cle || traitee.current === cle) return;
    traitee.current = cle;
    router.push({ pathname: "/chat/[id]", params: { id } });
  }, [derniere, moiId, router]);
}
