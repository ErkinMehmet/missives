# Base de données Supabase (une fois)

Missives utilise le **projet Supabase partagé** : les mêmes comptes, le même SMTP et les mêmes modèles de courriel que Garde-manger et Vocabulaire. Toutes ses tables commencent par `missives_` ; elles ne touchent pas aux autres apps.

## 1. Créer le schéma

Supabase → **SQL Editor** → **New query** → coller [`supabase/missives.sql`](../supabase/missives.sql) → **Run**.

Le script peut être relancé sans danger. Il crée :

| Élément | Contenu |
|---|---|
| `missives_profils` | pseudo, code ami (6 caractères), âge, loisirs, bio, photo |
| `missives_amities` | demandes et amitiés (une ligne par paire) |
| `missives_conversations`, `missives_membres` | chats à deux et groupes, rôles, accord pour l'IA, dernier message lu |
| `missives_messages` | messages texte, réponses de l'IA, messages système |
| `missives_stories` | moments partagés entre deux amis |
| `missives_jetons_push` | jeton de notification de chaque téléphone (aucun accès direct depuis l'app) |
| bucket `missives-photos` | photos de profil et des moments, **privé** (URL signées d'une heure) |
| fonctions `missives_*` | ajouter un ami, créer et gérer un groupe, accord IA, liste des discussions… |
| publication `supabase_realtime` | messages, amitiés, membres, conversations et moments en temps réel |

**Sécurité** : RLS sur toutes les tables. On ne voit que ses conversations, les profils de ses amis (et des membres de ses groupes) et les moments partagés avec soi. Les actions sensibles passent par des fonctions qui vérifient les règles (seuls des amis peuvent être ajoutés à un groupe, seuls les administrateurs gèrent un groupe, etc.). Le schéma a été testé dans un Postgres local : refus attendus, passation d'administrateur, suppression de compte.

## 2. Notifications push (fonction Edge, une fois)

Depuis le dossier `missives` (pas `missives\supabase`), l'identifiant étant la partie `xxxx` de `https://xxxx.supabase.co` :
```powershell
npx supabase@latest functions deploy missives-notifier --remote=<identifiant> --use-api
```
Aucun secret à ajouter. Chaîne complète : l'app envoie un message, puis appelle `missives-notifier`. La fonction vérifie que l'appelant est l'auteur et marque le message comme notifié (`notifie_le`, une seule fois). Elle lit ensuite les jetons des autres membres et les envoie au service push d'Expo, qui relaie à Apple et Google. Les réponses de l'IA sont notifiées par `missives-ia`, avec le même code (`supabase/functions/_shared/notifier.ts`). Après une modification de `_shared`, redéployer **les deux** fonctions.

- **iPhone avec Expo Go** : fonctionne. Accepter l'autorisation à la première ouverture après connexion. La notification arrive par Expo Go.
- **Android avec Expo Go** : Expo Go ne reçoit plus de notifications push depuis le SDK 53 ; il faut une build de développement ou une build des stores.
- Le chat ouvert à l'écran n'affiche pas ses propres notifications. Toucher une notification ouvre le chat.
- À la déconnexion, le téléphone retire son jeton. À la suppression du compte, les jetons disparaissent avec lui.
- Le texte de la notification (aperçu de 180 caractères) transite par Expo, puis Apple ou Google : à mentionner dans la politique de confidentialité.

## 3. Variables de l'app

Le fichier `.env` (pas dans git) contient les deux mêmes lignes que les autres apps (voir `.env.example`). Pour Expo Go et les builds, ajouter ces deux variables sur expo.dev, projet **missives**, **Environment variables**, en *Plain text*, pour **development**, **preview** et **production**.

## 4. Bon à savoir

- **Suppression du compte** (écran Mon compte) : la fonction `supprimer_mon_compte` existe déjà et supprime le compte **dans toutes les apps**. Dans Missives, le profil, les amitiés, les moments et l'appartenance aux groupes disparaissent. Les anciens messages restent visibles par les amis, sans nom d'auteur (« Ancien membre »).
- **Photos orphelines** : quand un compte est supprimé, ses photos restent dans le bucket (Supabase interdit leur suppression en SQL). On peut les nettoyer à la main dans Storage.
- **Retirer un ami** : on ne peut plus s'écrire ni publier de moments, et l'IA est retirée. L'historique reste visible.
- **Âge** : entre 13 et 120 ans, ou vide.
