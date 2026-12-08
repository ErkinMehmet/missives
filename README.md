# Missives 💌

Messagerie entre amis (Expo / React Native, iPhone et Android) :

- **Connexion** obligatoire (courriel + mot de passe, code à 6 chiffres par courriel). Même compte que les autres apps (projet Supabase partagé).
- **Profil** modifiable : pseudo, photo, âge, loisirs, bio.
- **Amis** ajoutés avec un **code ami** de 6 caractères (le courriel reste privé), demandes à accepter ou refuser.
- **Chats à deux** et **groupes** en temps réel. Gestion des groupes : renommer, ajouter ou retirer des membres, nommer un administrateur, quitter.
- **Agent IA** dans les chats à deux : activé seulement avec l'accord des deux amis, il répond quand on écrit `@ia` (recettes, idées de sorties, conseils de voyage, jeux pour animer). Modèle Claude Haiku 5.5, appelé côté serveur. Voir [docs/ia.md](docs/ia.md).
- **Moments** (stories) : un album privé avec chaque ami. Texte et/ou photo, datés.

## Démarrer

```powershell
npm install
copy .env.example .env   # puis y mettre l'URL et la clé publishable du projet Supabase partagé
npm start                # QR code à scanner avec Expo Go
```

Mise en place, une seule fois :
1. **Base de données** : exécuter [`supabase/missives.sql`](supabase/missives.sql), voir [docs/supabase.md](docs/supabase.md).
2. **IA** : clé API Claude et déploiement de la fonction, voir [docs/ia.md](docs/ia.md).
3. **Expo Go et stores** : voir [docs/deploiement.md](docs/deploiement.md).

## Commandes

| Commande | Rôle |
|---|---|
| `npm start` | serveur de développement (Expo Go sur le même réseau) |
| `npm run tunnel` | idem, via un tunnel (autre réseau) |
| `npm test` | tests unitaires (formatage, logique de l'IA) |
| `npm run typecheck` | vérification TypeScript |
| `npm run publier:expo-go -- "message"` | publie pour Expo Go, sans ordinateur allumé ensuite |

## Organisation

```
app/                      écrans (expo-router)
  (onglets)/              Discussions, Amis, Moments, Profil
  chat/[id].tsx           chat (à deux ou en groupe), IA
  groupe/                 création et gestion des groupes
  ami/[id].tsx            profil d'un ami
  stories/                album de moments avec un ami
  connexion.tsx, compte.tsx
src/
  api.ts                  accès Supabase (tables et fonctions de missives.sql)
  hooks.tsx               requêtes, temps réel, profils en cache, photos
  format.ts               fonctions pures (dates, initiales, codes)
  nuage/                  client Supabase et session (copiés de Vocabulaire)
supabase/
  missives.sql            schéma, sécurité (RLS), fonctions, stockage, temps réel
  functions/missives-ia/  fonction Edge de l'agent IA (Deno)
```
