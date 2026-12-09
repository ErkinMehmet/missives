# Déploiement — Expo Go (iPhone) et stores (CI/CD)

Même mécanique que Garde-manger et Vocabulaire. Les données (profils, messages, moments) sont dans Supabase : avant tout, faire [docs/supabase.md](supabase.md), et [docs/ia.md](ia.md) pour l'IA.

---

## 0. Projet Expo (une fois)

```powershell
npx eas-cli@latest login            # même compte que garde-manger
npx eas-cli@latest init             # crée le projet « missives » sur expo.dev et ajoute extra.eas.projectId à app.json
npx eas-cli@latest update:configure # ajoute updates.url à app.json
```
Si `update:configure` modifie `runtimeVersion`, remettre `{ "policy": "fingerprint" }`. Cela n'empêche pas Expo Go : `npm run publier:expo-go` force `sdkVersion` pour ses publications (voir `app.config.js`). `fingerprint` protège les builds des stores : une mise à jour JavaScript n'est envoyée qu'aux installations dont la partie native est identique. Commiter ensuite `app.json`.

Ajouter ensuite les variables `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_KEY` sur expo.dev → projet **missives** → **Environment variables** (development, preview, production). Sans elles, l'app publiée affiche « Configuration manquante ».

## 1. Utiliser l'app sur l'iPhone avec Expo Go, ordinateur éteint

```powershell
npm run publier:expo-go -- "ce qui a changé"
```
Le JavaScript est envoyé chez Expo, sur la branche `expo-go`, avec la version d'exécution `exposdk:58.0.0` (voir `app.config.js`).

Ouvrir la mise à jour sur l'iPhone :
1. Installer **Expo Go** depuis l'App Store et s'y connecter avec le **même compte Expo**.
2. Aller sur expo.dev → projet **missives** → **Updates** → la mise à jour → **Preview** : scanner le QR code avec l'appareil photo.
   Ensuite, l'app reste dans Expo Go → *Recently opened*, ou dans l'onglet du projet.
3. Après chaque `npm run publier:expo-go`, fermer puis rouvrir l'app dans Expo Go pour recevoir la nouvelle version.

Les données sont en ligne : rien n'est perdu si Expo Go est désinstallé. Il suffit de se reconnecter. Pour tester à deux, votre ami installe Expo Go et ouvre le même lien de mise à jour, depuis un compte Expo invité dans le projet ou avec le QR code de la page *Preview*.

## 2. Publication automatique sur les stores (quand les comptes existeront)

Le workflow [`.eas/workflows/deploiement.yml`](../.eas/workflows/deploiement.yml) se déclenche à chaque push sur la branche **`release`** :
- **si seul le JavaScript a changé** → `eas update` sur le canal `production` ;
- **si la partie native a changé** → `eas build` puis `eas submit` : piste interne Google Play pour Android, TestFlight pour iOS.

Le passage en production reste manuel.

Les étapes sont celles de `garde-manger/docs/deploiement.md`, sections 1, 2 et 4 à 6, avec ces valeurs :

| Élément | Valeur |
|---|---|
| Identifiant Android / iOS | `ca.huachao.missives` (définitif après la première publication) |
| Dépôt GitHub à lier sur expo.dev | `ErkinMehmet/missives` |
| Variables d'environnement Expo | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` |
| Catégorie | Réseaux sociaux |
| Connexion requise / compte de démonstration | **oui** : créer un compte de test avec un ami et un chat de démonstration pour les réviseurs Google et Apple |
| Suppression de compte | dans l'app (Profil → Mon compte), plus une page web exigée par Google |
| Politique de confidentialité | obligatoire : courriel, profil, messages, photos et envoi à Anthropic pour l'IA. Par exemple `privacy-policy/missives/index.html`, comme pour garde-manger |

**Sécurité des données (Google Play)** et **Confidentialité de l'app (Apple)** : déclarer
- l'adresse courriel (compte) ;
- le nom, c'est-à-dire le pseudo, et les autres infos de profil ;
- les photos ;
- les messages (contenu généré par l'utilisateur) ;
- le partage avec un tiers (Anthropic) pour la fonction IA, seulement quand les deux amis l'ont activée.

Apps de discussion : les stores exigent aussi un moyen de **bloquer et signaler** un utilisateur. Ce n'est pas encore dans la v1 : il faudra l'ajouter avant la soumission.

Publier :
```powershell
git switch -c release   # la première fois ; ensuite : git switch release ; git merge master
git push -u origin release
```

## Limites

- **Plan gratuit d'Expo** : le nombre de builds par mois est limité. Les mises à jour (`eas update`, Expo Go) ne consomment pas de build.
- **Branches de mise à jour distinctes** : `expo-go` et la branche `production` du workflow ne se mélangent pas. Une version Expo Go n'est jamais envoyée aux installations des stores, et inversement.
