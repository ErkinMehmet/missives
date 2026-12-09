import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Heart, SendHorizontal, Settings, Sparkles } from "lucide-react-native";

import * as api from "@/api";
import { Avatar } from "@/composants/ui";
import { heure, libelleJour, mentionneIA, nouveauJour } from "@/format";
import { useAuRetour, useMoi, useProfils, useTempsReel } from "@/hooks";
import { definirChatOuvert, notifierEnvoi } from "@/notifications";
import { messageErreur } from "@/nuage/supabase";
import type { Conversation, Membre, Message } from "@/types";
import { espace, rayon, useCouleurs } from "@/theme";

/** Fusionne des messages (sans doublons, triés par id). */
function fusionner(a: Message[], b: Message[]): Message[] {
  const parId = new Map<number, Message>();
  [...a, ...b].forEach((m) => parId.set(m.id, m));
  return [...parId.values()].sort((x, y) => x.id - y.id);
}

export default function Chat() {
  const c = useCouleurs();
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { moi } = useMoi();

  const [conv, setConv] = useState<Conversation | null>(null);
  const [membres, setMembres] = useState<Membre[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [toutCharge, setToutCharge] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [iaEcrit, setIaEcrit] = useState(false);
  // L'IA est-elle utilisable (clé configurée et valide côté Supabase) ? Sinon, on ne propose pas de l'inviter.
  const [iaDispo, setIaDispo] = useState(false);
  const enChargement = useRef(false);

  const profils = useProfils([...membres.map((m) => m.user_id), ...messages.map((m) => m.auteur_id)]);
  const autre = conv?.type === "directe" ? membres.find((m) => m.user_id !== moi?.id) : undefined;
  const autreProfil = autre ? profils.get(autre.user_id) : undefined;
  const moiMembre = membres.find((m) => m.user_id === moi?.id);

  const chargerConv = useCallback(async () => {
    const [cv, mb] = await Promise.all([api.conversation(id), api.membres(id)]);
    setConv(cv);
    setMembres(mb);
  }, [id]);

  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const [, msgs] = await Promise.all([chargerConv(), api.messages(id)]);
        if (!actif) return;
        setMessages(msgs);
        setToutCharge(msgs.length < api.TAILLE_PAGE);
      } catch (e) {
        Alert.alert("Oups", messageErreur(e));
      } finally {
        if (actif) setChargement(false);
      }
    })();
    return () => {
      actif = false;
    };
  }, [id, chargerConv]);

  useFocusEffect(
    useCallback(() => {
      void api.marquerLu(id).catch(() => {});
      definirChatOuvert(id); // pas de notification pour ce chat tant qu'il est à l'écran
      let actif = true;
      void api.iaDisponible().then((d) => actif && setIaDispo(d));
      return () => {
        actif = false;
        definirChatOuvert(null);
      };
    }, [id]),
  );

  // IA utilisable dans ce chat : activée par les deux amis ET disponible côté serveur
  const iaPresente = !!conv?.ia_active && iaDispo;

  // Temps réel : nouveaux messages, changements d'IA ou de membres
  useTempsReel("missives_messages", `conversation_id=eq.${id}`, (ch) => {
    if (ch.eventType !== "INSERT") return;
    const m = ch.new as unknown as Message;
    setMessages((l) => fusionner(l, [m]));
    if (m.type === "ia") setIaEcrit(false);
    void api.marquerLu(id).catch(() => {});
  });
  useTempsReel("missives_conversations", `id=eq.${id}`, () => void chargerConv().catch(() => {}));
  useTempsReel("missives_membres", `conversation_id=eq.${id}`, () => void chargerConv().catch(() => {}));

  // Retour au premier plan : rattrape les messages arrivés pendant que le WebSocket était coupé
  const dernierId = useRef(0);
  dernierId.current = messages.at(-1)?.id ?? 0;
  useAuRetour(() => {
    void chargerConv().catch(() => {});
    void api.iaDisponible().then(setIaDispo);
    const depuis = dernierId.current;
    const rattrapage = depuis ? api.messagesApres(id, depuis) : api.messages(id);
    void rattrapage
      .then((nouveaux) => {
        if (!nouveaux.length) return;
        setMessages((l) => fusionner(l, nouveaux));
        void api.marquerLu(id).catch(() => {});
      })
      .catch(() => {});
  });

  async function plusAnciens() {
    if (toutCharge || enChargement.current || !messages.length) return;
    enChargement.current = true;
    try {
      const anciens = await api.messages(id, messages[0]!.id);
      setMessages((l) => fusionner(anciens, l));
      if (anciens.length < api.TAILLE_PAGE) setToutCharge(true);
    } catch {
      /* on réessaiera au prochain défilement */
    } finally {
      enChargement.current = false;
    }
  }

  async function envoyer() {
    const contenu = texte.trim();
    if (!contenu || envoi) return;
    setEnvoi(true);
    try {
      const m = await api.envoyerMessage(id, contenu);
      setMessages((l) => fusionner(l, [m]));
      setTexte("");
      notifierEnvoi(m.id);
      if (iaPresente && mentionneIA(contenu)) {
        setIaEcrit(true);
        api
          .appelerIA(id)
          .catch((e) => {
            Alert.alert("IA", messageErreur(e));
            api.oublierStatutIA();
            void api.iaDisponible().then(setIaDispo);
          })
          .finally(() => setTimeout(() => setIaEcrit(false), 1500));
      }
    } catch (e) {
      Alert.alert("Message non envoyé", messageErreur(e));
    } finally {
      setEnvoi(false);
    }
  }

  async function consentir(oui: boolean) {
    try {
      await api.consentirIA(id, oui);
      await chargerConv();
    } catch (e) {
      Alert.alert("IA", messageErreur(e));
    }
  }

  function proposerIA() {
    if (conv?.ia_active) {
      Alert.alert("Retirer l'IA ?", "Elle ne pourra plus lire ni écrire dans ce chat. Il faudra de nouveau l'accord des deux pour la réactiver.", [
        { text: "Annuler", style: "cancel" },
        { text: "Retirer", style: "destructive", onPress: () => void consentir(false) },
      ]);
      return;
    }
    Alert.alert(
      "Inviter l'IA dans ce chat ?",
      `L'IA répond quand l'un de vous écrit « @ia » : recettes, idées de sorties, conseils de voyage, jeux pour animer la conversation…\n\nElle est activée seulement si ${autreProfil?.pseudo ?? "votre ami"} accepte aussi. Elle lit alors les messages écrits depuis son activation (envoyés à Anthropic, le fournisseur de l'IA), ainsi que vos pseudos et loisirs.`,
      [
        { text: "Annuler", style: "cancel" },
        { text: "Inviter l'IA", onPress: () => void consentir(true) },
      ],
    );
  }

  useLayoutEffect(() => {
    const titre = conv?.type === "groupe" ? (conv.nom ?? "Groupe") : (autreProfil?.pseudo ?? "");
    navigation.setOptions({
      headerTitle: () => (
        <Pressable
          onPress={() =>
            conv?.type === "groupe"
              ? router.push({ pathname: "/groupe/[id]", params: { id } })
              : autre && router.push({ pathname: "/ami/[id]", params: { id: autre.user_id } })
          }
          style={{ flexDirection: "row", alignItems: "center", gap: espace.sm }}
        >
          {conv?.type === "directe" && <Avatar pseudo={autreProfil?.pseudo} chemin={autreProfil?.avatar} taille={32} />}
          <View>
            <Text style={{ color: c.texte, fontWeight: "800", fontSize: 17 }} numberOfLines={1}>
              {titre}
            </Text>
            {conv?.type === "groupe" && <Text style={{ color: c.texteDoux, fontSize: 12 }}>{membres.length} membres</Text>}
            {iaPresente && <Text style={{ color: c.ia, fontSize: 12 }}>✨ IA présente</Text>}
          </View>
        </Pressable>
      ),
      headerRight: () =>
        conv?.type === "groupe" ? (
          <Pressable onPress={() => router.push({ pathname: "/groupe/[id]", params: { id } })} hitSlop={10} accessibilityLabel="Gérer le groupe">
            <Settings size={22} color={c.texte} />
          </Pressable>
        ) : conv ? (
          <View style={{ flexDirection: "row", gap: espace.lg }}>
            <Pressable onPress={() => router.push({ pathname: "/stories/[id]", params: { id } })} hitSlop={10} accessibilityLabel="Nos moments">
              <Heart size={22} color={c.accent} />
            </Pressable>
            {/* Retirer l'IA reste possible même si elle est indisponible ; l'inviter, seulement si elle fonctionne */}
            {(iaDispo || conv.ia_active) && (
              <Pressable onPress={proposerIA} hitSlop={10} accessibilityLabel={conv.ia_active ? "Retirer l'IA" : "Inviter l'IA"}>
                <Sparkles size={22} color={iaPresente ? c.ia : c.texteDoux} fill={iaPresente ? c.iaDoux : "transparent"} />
              </Pressable>
            )}
          </View>
        ) : null,
    });
  });

  // Liste inversée : le plus récent en bas, chargement des anciens en remontant
  const inverses = useMemo(() => [...messages].reverse(), [messages]);

  const banniereIA = (() => {
    if (conv?.type !== "directe" || conv.ia_active || !iaDispo) return null;
    const pseudoAutre = autreProfil?.pseudo ?? "Votre ami";
    if (autre?.consent_ia && !moiMembre?.consent_ia) {
      return (
        <View style={{ backgroundColor: c.iaDoux, padding: espace.md, gap: espace.sm }}>
          <Text style={{ color: c.texte }}>✨ {pseudoAutre} propose d'inviter l'IA dans ce chat. Elle répondra quand vous écrirez @ia.</Text>
          <View style={{ flexDirection: "row", gap: espace.lg }}>
            <Text onPress={() => void consentir(true)} style={{ color: c.ia, fontWeight: "800" }}>Accepter</Text>
            <Text onPress={() => void consentir(false)} style={{ color: c.texteDoux, fontWeight: "700" }}>Refuser</Text>
          </View>
        </View>
      );
    }
    if (moiMembre?.consent_ia) {
      return (
        <View style={{ backgroundColor: c.iaDoux, padding: espace.md, flexDirection: "row", alignItems: "center", gap: espace.md }}>
          <Text style={{ color: c.texte, flex: 1 }}>En attente de l'accord de {pseudoAutre} pour l'IA.</Text>
          <Text onPress={() => void consentir(false)} style={{ color: c.texteDoux, fontWeight: "700" }}>Annuler</Text>
        </View>
      );
    }
    return null;
  })();

  if (chargement) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.fond }}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.fond }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      {banniereIA}
      <FlatList
        inverted
        data={inverses}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={{ padding: espace.md, gap: 4 }}
        onEndReached={plusAnciens}
        onEndReachedThreshold={0.3}
        ListHeaderComponent={
          iaEcrit ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: espace.sm, paddingVertical: espace.sm }}>
              <Avatar ia taille={28} />
              <Text style={{ color: c.ia, fontStyle: "italic" }}>L'IA écrit…</Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <Text style={{ color: c.texteDoux, textAlign: "center", padding: espace.xl, transform: [{ scaleY: -1 }] }}>
            Écrivez le premier message 👋
          </Text>
        }
        renderItem={({ item: m, index }) => {
          const precedent = inverses[index + 1]; // chronologiquement avant
          const separateur = nouveauJour(precedent?.cree_le, m.cree_le);
          return (
            <View>
              {separateur && <Text style={{ color: c.texteDoux, textAlign: "center", fontSize: 12, fontWeight: "700", marginVertical: espace.md }}>{libelleJour(m.cree_le)}</Text>}
              <Bulle message={m} precedent={separateur ? undefined : precedent} moiId={moi?.id} groupe={conv?.type === "groupe"} profils={profils} />
            </View>
          );
        }}
      />

      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: espace.sm, padding: espace.sm, paddingBottom: Platform.OS === "ios" ? 28 : espace.sm, borderTopWidth: 1, borderTopColor: c.bordure, backgroundColor: c.carte }}>
        {iaPresente && (
          <Pressable
            onPress={() => setTexte((t) => (mentionneIA(t) ? t : `@ia ${t}`))}
            style={{ paddingHorizontal: 10, paddingVertical: 9, borderRadius: rayon.plein, backgroundColor: c.iaDoux }}
            accessibilityLabel="Mentionner l'IA"
          >
            <Text style={{ color: c.ia, fontWeight: "800" }}>@ia</Text>
          </Pressable>
        )}
        <TextInput
          value={texte}
          onChangeText={setTexte}
          placeholder={iaPresente ? "Message (ou @ia pour l'IA)" : "Message"}
          placeholderTextColor={c.texteDoux}
          multiline
          maxLength={4000}
          style={{ flex: 1, color: c.texte, fontSize: 16, maxHeight: 130, paddingHorizontal: espace.md, paddingVertical: 9, backgroundColor: c.fond, borderRadius: rayon.lg }}
        />
        <Pressable
          onPress={envoyer}
          disabled={!texte.trim() || envoi}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: texte.trim() ? c.accent : c.carteDouce, alignItems: "center", justifyContent: "center" }}
          accessibilityLabel="Envoyer"
        >
          {envoi ? <ActivityIndicator color="#fff" /> : <SendHorizontal size={20} color={texte.trim() ? "#fff" : c.texteDoux} />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Bulle({
  message: m,
  precedent,
  moiId,
  groupe,
  profils,
}: {
  message: Message;
  precedent: Message | undefined;
  moiId: string | undefined;
  groupe: boolean;
  profils: Map<string, { pseudo: string; avatar: string | null }>;
}) {
  const c = useCouleurs();
  if (m.type === "systeme") {
    return <Text style={{ color: c.texteDoux, textAlign: "center", fontSize: 12, marginVertical: espace.sm, paddingHorizontal: espace.xl }}>{m.contenu}</Text>;
  }
  const deMoi = m.type === "texte" && m.auteur_id === moiId;
  const ia = m.type === "ia";
  // Avatar et nom seulement au début d'une série de messages du même auteur
  const suite = precedent && precedent.type === m.type && precedent.auteur_id === m.auteur_id;
  const auteur = m.auteur_id ? profils.get(m.auteur_id) : undefined;
  const nom = ia ? "IA" : (auteur?.pseudo ?? "Ancien membre");

  return (
    <View style={{ flexDirection: "row", justifyContent: deMoi ? "flex-end" : "flex-start", alignItems: "flex-end", gap: espace.sm, marginTop: suite ? 0 : espace.sm }}>
      {!deMoi && <View style={{ width: 30 }}>{!suite && (ia ? <Avatar ia taille={30} /> : <Avatar pseudo={auteur?.pseudo} chemin={auteur?.avatar} taille={30} />)}</View>}
      <View style={{ maxWidth: "78%", gap: 2 }}>
        {!deMoi && !suite && (groupe || ia) && <Text style={{ color: ia ? c.ia : c.texteDoux, fontSize: 12, fontWeight: "700", marginLeft: 4 }}>{ia ? "✨ IA" : nom}</Text>}
        <View
          style={{
            backgroundColor: deMoi ? c.bulleMoi : ia ? c.iaDoux : c.bulleAutre,
            borderColor: deMoi ? c.bulleMoi : ia ? c.ia + "55" : c.bordure,
            borderWidth: 1,
            borderRadius: rayon.lg,
            paddingHorizontal: espace.md,
            paddingVertical: 8,
          }}
        >
          <Text selectable style={{ color: deMoi ? "#fff" : c.texte, fontSize: 16, lineHeight: 22 }}>
            {m.contenu}
          </Text>
          <Text style={{ color: deMoi ? "#ffffffaa" : c.texteDoux, fontSize: 11, alignSelf: "flex-end", marginTop: 2 }}>{heure(m.cree_le)}</Text>
        </View>
      </View>
    </View>
  );
}
