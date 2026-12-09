// Notifications push : enregistrement du téléphone, affichage, et ouverture du chat quand on touche la notification.
//
// Chaîne complète : l'app envoie un message → elle appelle la fonction Edge missives-notifier → celle-ci lit les
// jetons des autres membres (table missives_jetons_push) → service push d'Expo → Apple/Google → téléphone.
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

import { supabase } from "@/nuage/supabase";

// Chat actuellement à l'écran : ses notifications ne s'affichent pas (les messages y arrivent déjà en direct)
let chatOuvert: string | null = null;
export function definirChatOuvert(id: string | null): void {
  chatOuvert = id;
}

// Comment afficher une notification reçue pendant que l'app est ouverte
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const montrer = n.request.content.data?.conversation_id !== chatOuvert;
    return { shouldShowBanner: montrer, shouldShowList: montrer, shouldPlaySound: montrer, shouldSetBadge: false };
  },
});

let jetonActuel: string | null = null;

/**
 * Demande l'autorisation (une seule fois : iOS ne redemande plus après un refus), puis enregistre le jeton de ce
 * téléphone pour le compte connecté. Silencieux en cas d'échec (simulateur, refus, pas de réseau) : l'app fonctionne sans.
 */
export async function activerNotifications(): Promise<void> {
  if (!supabase) return;
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("messages", {
        name: "Messages",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: jeton } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc("missives_enregistrer_jeton", { j: jeton });
    if (!error) jetonActuel = jeton;
  } catch {
    /* pas de notifications sur cet appareil */
  }
}

/** À appeler AVANT de se déconnecter : ce téléphone ne reçoit plus les messages du compte. */
export async function desactiverNotifications(): Promise<void> {
  if (!supabase || !jetonActuel) return;
  await supabase.rpc("missives_oublier_jeton", { j: jetonActuel }).then(
    () => undefined,
    () => undefined,
  );
  jetonActuel = null;
}

/** Demande la notification d'un message qu'on vient d'envoyer (sans attendre ni signaler d'erreur). */
export function notifierEnvoi(messageId: number): void {
  if (!supabase) return;
  void supabase.functions.invoke("missives-notifier", { body: { message_id: messageId } }).catch(() => {});
}
