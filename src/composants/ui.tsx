import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Sparkles } from "lucide-react-native";

import { initiales } from "@/format";
import { usePhoto } from "@/hooks";
import { espace, rayon, useCouleurs } from "@/theme";

export function Carte({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useCouleurs();
  return <View style={[styles.carte, { backgroundColor: c.carte, borderColor: c.bordure }, style]}>{children}</View>;
}

type VarianteBouton = "plein" | "contour" | "doux" | "danger" | "ia";

export function Bouton({
  libelle,
  onPress,
  variante = "plein",
  icone,
  desactive = false,
  occupe = false,
  style,
}: {
  libelle: string;
  onPress: () => void;
  variante?: VarianteBouton;
  icone?: React.ReactNode;
  desactive?: boolean;
  occupe?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useCouleurs();
  const couleurs: Record<VarianteBouton, { fond: string; texte: string; bordure: string }> = {
    plein: { fond: c.accent, texte: "#fff", bordure: c.accent },
    contour: { fond: "transparent", texte: c.texte, bordure: c.bordure },
    doux: { fond: c.accentDoux, texte: c.accentFonce, bordure: c.accentDoux },
    danger: { fond: c.dangerDoux, texte: c.danger, bordure: c.dangerDoux },
    ia: { fond: c.iaDoux, texte: c.ia, bordure: c.iaDoux },
  };
  const v = couleurs[variante];
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive || occupe}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.bouton,
        { backgroundColor: v.fond, borderColor: v.bordure, opacity: desactive ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {occupe ? <ActivityIndicator color={v.texte} /> : icone}
      <Text style={{ color: v.texte, fontWeight: "700", fontSize: 15 }}>{libelle}</Text>
    </Pressable>
  );
}

export function Lien({ texte, onPress, couleur }: { texte: string; onPress: () => void; couleur?: string }) {
  const c = useCouleurs();
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ alignSelf: "center" }} accessibilityRole="link">
      <Text style={{ color: couleur ?? c.accentFonce, fontWeight: "600" }}>{texte}</Text>
    </Pressable>
  );
}

export function Champ({ libelle, aide, ...props }: TextInputProps & { libelle?: string; aide?: string }) {
  const c = useCouleurs();
  return (
    <View style={{ gap: 6 }}>
      {libelle ? <Text style={{ color: c.texteDoux, fontSize: 13, fontWeight: "700" }}>{libelle}</Text> : null}
      <TextInput
        placeholderTextColor={c.texteDoux}
        {...props}
        style={[
          {
            backgroundColor: c.carte,
            borderColor: c.bordure,
            borderWidth: 1,
            borderRadius: rayon.md,
            paddingHorizontal: espace.md,
            paddingVertical: 11,
            color: c.texte,
            fontSize: 16,
          },
          props.multiline ? { minHeight: 80, textAlignVertical: "top" } : null,
          props.style,
        ]}
      />
      {aide ? <Text style={{ color: c.texteDoux, fontSize: 12 }}>{aide}</Text> : null}
    </View>
  );
}

export function EtatVide({ emoji, titre, message, action }: { emoji: string; titre: string; message: string; action?: React.ReactNode }) {
  const c = useCouleurs();
  return (
    <View style={{ alignItems: "center", paddingVertical: 48, paddingHorizontal: espace.xl, gap: espace.sm }}>
      <Text style={{ fontSize: 56 }}>{emoji}</Text>
      <Text style={{ color: c.texte, fontSize: 18, fontWeight: "700", textAlign: "center" }}>{titre}</Text>
      <Text style={{ color: c.texteDoux, textAlign: "center", lineHeight: 20 }}>{message}</Text>
      {action && <View style={{ marginTop: espace.md }}>{action}</View>}
    </View>
  );
}

export function TitreSection({ titre, droite }: { titre: string; droite?: React.ReactNode }) {
  const c = useCouleurs();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: espace.lg, paddingBottom: espace.sm }}>
      <Text style={{ color: c.texteDoux, fontSize: 13, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" }}>{titre}</Text>
      {droite}
    </View>
  );
}

export function Erreur({ texte }: { texte: string | null | undefined }) {
  const c = useCouleurs();
  if (!texte) return null;
  return <Text style={{ color: c.danger, backgroundColor: c.dangerDoux, padding: espace.md, borderRadius: rayon.md }}>{texte}</Text>;
}

/** Photo de profil, ou initiales sur fond coloré. `ia` affiche l'avatar de l'agent IA. */
export function Avatar({ pseudo, chemin, taille = 44, ia = false }: { pseudo?: string; chemin?: string | null; taille?: number; ia?: boolean }) {
  const c = useCouleurs();
  const url = usePhoto(ia ? null : chemin);
  const base = { width: taille, height: taille, borderRadius: taille / 2 } as const;
  if (ia) {
    return (
      <View style={[base, { backgroundColor: c.iaDoux, alignItems: "center", justifyContent: "center" }]}>
        <Sparkles size={taille * 0.5} color={c.ia} />
      </View>
    );
  }
  if (url) return <Image source={{ uri: url }} style={[base, { backgroundColor: c.carteDouce }]} />;
  return (
    <View style={[base, { backgroundColor: c.accentDoux, alignItems: "center", justifyContent: "center" }]}>
      <Text style={{ color: c.accentFonce, fontWeight: "800", fontSize: taille * 0.38 }}>{initiales(pseudo ?? "?")}</Text>
    </View>
  );
}

/** Ligne de liste cliquable (ami, discussion…). */
export function Ligne({ gauche, titre, sousTitre, droite, onPress }: { gauche?: React.ReactNode; titre: string; sousTitre?: string | null; droite?: React.ReactNode; onPress?: () => void }) {
  const c = useCouleurs();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.ligne, { backgroundColor: pressed ? c.carteDouce : c.carte, borderColor: c.bordure }]}
    >
      {gauche}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.texte, fontWeight: "700", fontSize: 16 }} numberOfLines={1}>
          {titre}
        </Text>
        {sousTitre ? (
          <Text style={{ color: c.texteDoux }} numberOfLines={1}>
            {sousTitre}
          </Text>
        ) : null}
      </View>
      {droite}
    </Pressable>
  );
}

export function Pastille({ nombre }: { nombre: number }) {
  const c = useCouleurs();
  if (nombre <= 0) return null;
  return (
    <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>{nombre > 99 ? "99+" : nombre}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  carte: { borderWidth: StyleSheet.hairlineWidth, borderRadius: rayon.lg, padding: espace.lg, gap: espace.sm },
  bouton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: espace.sm,
    paddingHorizontal: espace.lg,
    paddingVertical: 13,
    borderRadius: rayon.md,
    borderWidth: 1,
  },
  ligne: {
    flexDirection: "row",
    alignItems: "center",
    gap: espace.md,
    padding: espace.md,
    borderRadius: rayon.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
