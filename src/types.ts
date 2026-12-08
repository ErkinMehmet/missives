// Formes des lignes Supabase (voir supabase/missives.sql).

export type Profil = {
  id: string;
  pseudo: string;
  code_ami: string;
  age: number | null;
  loisirs: string | null;
  bio: string | null;
  avatar: string | null;
};

export type Amitie = {
  demandeur: string;
  destinataire: string;
  statut: "en_attente" | "acceptee";
  cree_le: string;
};

export type TypeConversation = "directe" | "groupe";

export type Conversation = {
  id: string;
  type: TypeConversation;
  nom: string | null;
  ia_active: boolean;
  ia_active_depuis: string | null;
  cree_par: string | null;
};

export type ResumeConversation = {
  id: string;
  type: TypeConversation;
  nom: string | null;
  ia_active: boolean;
  autre_id: string | null;
  dernier_contenu: string | null;
  dernier_type: TypeMessage | null;
  dernier_auteur: string | null;
  dernier_message_le: string;
  non_lus: number;
  nb_membres: number;
};

export type Membre = {
  conversation_id: string;
  user_id: string;
  role: "admin" | "membre";
  consent_ia: boolean;
  lu_le: string;
  ajoute_le: string;
};

export type TypeMessage = "texte" | "ia" | "systeme";

export type Message = {
  id: number;
  conversation_id: string;
  auteur_id: string | null;
  type: TypeMessage;
  contenu: string;
  cree_le: string;
};

export type Story = {
  id: string;
  conversation_id: string;
  auteur_id: string;
  texte: string | null;
  photo: string | null;
  moment: string;
  cree_le: string;
};
