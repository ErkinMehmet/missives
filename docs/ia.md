# Agent IA (chats à deux)

## Fonctionnement

```
iPhone A ── message « @ia une recette ? » ──► table missives_messages ──temps réel──► iPhone B
   │
   └─► fonction Edge « missives-ia » (serveur Supabase)
         1. vérifie le compte, l'appartenance au chat et que l'IA est activée par LES DEUX amis
         2. quota : 60 réponses par jour et par chat au maximum
         3. lit les 40 derniers messages écrits DEPUIS l'activation, plus les pseudos et loisirs
         4. appelle l'API Claude (modèle claude-haiku-5-5, effort « low »)
         5. enregistre la réponse comme message de type « ia » → les deux amis la voient en temps réel
```

- **Activation** : bouton ✨ en haut du chat. L'IA est active seulement quand les deux ont accepté. Un seul « Retirer » la désactive. Chaque changement est annoncé par un message système.
- **Déclenchement** : seulement quand un message contient `@ia` (le bouton `@ia` à gauche du champ l'ajoute).
- **Personnalité** : les consignes sont dans [`transcription.ts`](../supabase/functions/missives-ia/transcription.ts) (constante `CONSIGNES`) : chaleureuse, brève, en français ; recettes, sorties, voyage, animation ; elle n'invente pas de prix ou d'horaires actuels, puisqu'elle n'a pas accès au web.
- **Refus** : si Claude refuse une demande (`stop_reason: "refusal"`), l'IA répond poliment qu'elle préfère ne pas répondre. Haiku 5.5 n'a pas de modèle de repli côté serveur.
- **Pourquoi côté serveur ?** Une clé API placée dans l'app pourrait être extraite par n'importe qui, qui ferait alors des appels à vos frais. Ici, la clé ne quitte jamais Supabase.

## Coût

Claude Haiku 5.5 coûte 0,10 $ par million de jetons en entrée et 0,50 $ par million en sortie. Une réponse typique (consignes, environ 40 messages de contexte et une réponse courte) coûte environ **0,03 ¢**, soit environ 3 000 réponses pour 1 $. Avec le quota de 60 réponses par jour et par chat, un chat très actif coûte au plus environ 2 ¢ par jour.

Pour changer de modèle, modifier `MODELE` dans [`index.ts`](../supabase/functions/missives-ia/index.ts) : `claude-sonnet-5-5` (environ 20 fois plus cher, meilleures réponses) ou `claude-opus-5-5` (le meilleur, environ 40 fois plus cher). Puis redéployer.

## Mise en place (une fois)

1. **Compte Claude Console** : sur https://platform.claude.com (distinct de claude.ai) :
   - ajouter un moyen de paiement ou des crédits ;
   - **Settings → Limits** : fixer une **limite de dépenses mensuelle**, par exemple 5 $ ;
   - **API keys → Create key** : nommer la clé `missives`.
2. **Enregistrer la clé comme secret Supabase**. Ne la mettez **jamais** dans le code, le `.env` ou un message. Dans Supabase, aller dans **Edge Functions**, puis **Secrets**, et ajouter un secret nommé `ANTHROPIC_API_KEY` avec la clé comme valeur.
3. **Déployer la fonction**, depuis le dossier `missives`. L'identifiant du projet se trouve dans l'URL Supabase, `https://<identifiant>.supabase.co` :
   ```powershell
   npx supabase@latest login
   npx supabase@latest functions deploy missives-ia --project-ref <identifiant> --use-api
   ```
   La vérification du jeton de connexion reste active (par défaut) : seuls les comptes connectés peuvent appeler la fonction.
4. **Tester** : dans un chat à deux, activer l'IA des deux côtés, puis écrire « @ia une idée de souper rapide ? ». En cas de problème, consulter les journaux : Supabase → **Edge Functions** → `missives-ia` → **Logs**.

## Si l'IA n'est pas configurée

L'app demande à la fonction si l'IA est utilisable (`{ action: "statut" }`). La fonction vérifie que le secret `ANTHROPIC_API_KEY` existe et que l'API l'accepte, en lisant les infos du modèle. Cette vérification est gratuite et ne consomme aucun jeton. L'IA est indisponible si :
- la fonction n'est pas déployée ;
- le secret manque ou la clé est refusée ;
- les crédits sont épuisés, ce qui n'est détecté qu'au premier appel qui échoue.

Quand l'IA est indisponible, l'app cache le bouton ✨, l'invitation, le bouton `@ia` et la mention « IA présente ». Un chat où l'IA était déjà activée garde seulement la possibilité de la retirer. Après avoir corrigé la clé, comptez jusqu'à 5 minutes pour que l'app la voie (cache de l'app, plus 2 minutes pour un échec côté fonction). Pour aller plus vite, fermez et rouvrez l'app.

## Confidentialité

- Quand l'IA est appelée, les messages du chat écrits depuis son activation, ainsi que les pseudos et loisirs des deux amis, sont envoyés à **Anthropic** (le fournisseur de Claude). L'écran d'invitation le dit avant l'accord.
- Les autres conversations, les groupes, les photos et les courriels ne sont jamais envoyés.
- À mentionner dans la politique de confidentialité de l'app, avant la publication sur les stores.
