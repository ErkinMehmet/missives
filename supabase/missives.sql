-- Missives : schéma complet, dans le projet Supabase PARTAGÉ (même comptes que Garde-manger et Vocabulaire).
-- À exécuter dans Supabase → SQL Editor → New query → coller → Run. Peut être relancé sans danger (idempotent).
-- Toutes les tables, fonctions et politiques commencent par « missives_ » : elles ne touchent pas aux autres apps.
--
-- Sécurité : la RLS est active partout. Les écritures sensibles (amitiés, groupes, consentement IA)
-- passent par des fonctions « security definer » qui vérifient les règles ; l'app ne peut écrire directement
-- que son profil (colonnes permises), ses messages texte et ses stories.

-- =====================================================================================================
-- 1. Tables
-- =====================================================================================================

create table if not exists public.missives_profils (
  id        uuid primary key references auth.users (id) on delete cascade,
  pseudo    text not null check (char_length(pseudo) between 1 and 40),
  code_ami  text not null unique check (code_ami ~ '^[A-Z0-9]{6}$'),  -- identifiant à partager pour être ajouté
  age       smallint check (age between 13 and 120),
  loisirs   text check (char_length(loisirs) <= 300),
  bio       text check (char_length(bio) <= 500),
  avatar    text,                                                     -- chemin dans le bucket missives-photos
  cree_le   timestamptz not null default now(),
  maj_le    timestamptz not null default now(),
  check (avatar is null or avatar like 'avatars/' || id::text || '/%')
);

create table if not exists public.missives_amities (
  demandeur    uuid not null references public.missives_profils (id) on delete cascade,
  destinataire uuid not null references public.missives_profils (id) on delete cascade,
  statut       text not null default 'en_attente' check (statut in ('en_attente', 'acceptee')),
  cree_le      timestamptz not null default now(),
  primary key (demandeur, destinataire),
  check (demandeur <> destinataire)
);
-- Une seule ligne par paire, quel que soit le sens de la demande
create unique index if not exists missives_amities_paire
  on public.missives_amities (least(demandeur, destinataire), greatest(demandeur, destinataire));
create index if not exists missives_amities_destinataire on public.missives_amities (destinataire);

create table if not exists public.missives_conversations (
  id                 uuid primary key default gen_random_uuid(),
  type               text not null check (type in ('directe', 'groupe')),
  nom                text check (char_length(nom) <= 60),
  cle_directe        text unique,          -- « uuidA:uuidB » triés : une seule conversation par paire d'amis
  ia_active          boolean not null default false,
  ia_active_depuis   timestamptz,          -- l'IA ne lit que les messages écrits depuis ce moment
  cree_par           uuid references public.missives_profils (id) on delete set null,
  cree_le            timestamptz not null default now(),
  dernier_message_le timestamptz not null default now(),
  check ((type = 'directe') = (cle_directe is not null)),
  check (type = 'directe' or not ia_active)  -- l'IA n'existe que dans les chats à deux
);

create table if not exists public.missives_membres (
  conversation_id uuid not null references public.missives_conversations (id) on delete cascade,
  user_id         uuid not null references public.missives_profils (id) on delete cascade,
  role            text not null default 'membre' check (role in ('admin', 'membre')),
  consent_ia      boolean not null default false,
  lu_le           timestamptz not null default now(),
  ajoute_le       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists missives_membres_user on public.missives_membres (user_id);

create table if not exists public.missives_messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.missives_conversations (id) on delete cascade,
  -- null pour l'IA, ou si l'auteur a supprimé son compte
  auteur_id       uuid default auth.uid() references public.missives_profils (id) on delete set null,
  type            text not null default 'texte' check (type in ('texte', 'ia', 'systeme')),
  contenu         text not null check (char_length(contenu) between 1 and 4000),
  cree_le         timestamptz not null default now()
);
create index if not exists missives_messages_conv on public.missives_messages (conversation_id, id desc);

-- « Stories » : espace commun à deux amis (rattaché à leur conversation directe), moments datés avec texte et photo
create table if not exists public.missives_stories (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.missives_conversations (id) on delete cascade,
  auteur_id       uuid not null default auth.uid() references public.missives_profils (id) on delete cascade,
  texte           text check (char_length(texte) <= 2000),
  photo           text,                    -- chemin « stories/<conversation_id>/<fichier> » dans missives-photos
  moment          timestamptz not null default now(),
  cree_le         timestamptz not null default now(),
  check (coalesce(char_length(texte), 0) > 0 or photo is not null),
  check (photo is null or split_part(photo, '/', 1) = 'stories' and split_part(photo, '/', 2) = conversation_id::text)
);
create index if not exists missives_stories_conv on public.missives_stories (conversation_id, moment desc);

-- =====================================================================================================
-- 2. Fonctions utilitaires (utilisées par la RLS ; security definer pour éviter la récursion des politiques)
-- =====================================================================================================

create or replace function public.missives_sont_amis(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.missives_amities
    where statut = 'acceptee' and ((demandeur = a and destinataire = b) or (demandeur = b and destinataire = a)));
$$;

create or replace function public.missives_est_membre(conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.missives_membres where conversation_id = conv and user_id = auth.uid());
$$;

-- Variante texte, pour les chemins du stockage (un segment de chemin n'est pas forcément un uuid valide)
create or replace function public.missives_est_membre_texte(conv text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.missives_membres where conversation_id::text = conv and user_id = auth.uid());
$$;

-- Écrire : être membre ; dans un chat à deux, être encore ami avec l'autre personne
create or replace function public.missives_peut_ecrire(conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.missives_membres m
    join public.missives_conversations c on c.id = m.conversation_id
    where m.conversation_id = conv and m.user_id = auth.uid()
      and (c.type = 'groupe' or exists (
        select 1 from public.missives_membres m2
        where m2.conversation_id = conv and m2.user_id <> auth.uid() and public.missives_sont_amis(auth.uid(), m2.user_id))));
$$;

-- Voir un profil : le sien, celui d'un ami ou d'une demande en cours, ou d'un membre d'une conversation commune
create or replace function public.missives_peut_voir_profil(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = auth.uid()
    or exists (select 1 from public.missives_amities
               where (demandeur = auth.uid() and destinataire = p) or (demandeur = p and destinataire = auth.uid()))
    or exists (select 1 from public.missives_membres m1
               join public.missives_membres m2 on m2.conversation_id = m1.conversation_id
               where m1.user_id = auth.uid() and m2.user_id = p);
$$;

create or replace function public.missives_nouveau_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sans 0/O ni 1/I : faciles à dicter
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.missives_profils where code_ami = code);
  end loop;
  return code;
end $$;

-- Message système (« X a créé le groupe »), écrit au nom de l'utilisateur connecté
create or replace function public.missives_message_systeme(conv uuid, texte text) returns void
language sql security definer set search_path = '' as $$
  insert into public.missives_messages (conversation_id, auteur_id, type, contenu) values (conv, auth.uid(), 'systeme', texte);
$$;

create or replace function public.missives_mon_pseudo() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select pseudo from public.missives_profils where id = auth.uid()), 'Quelqu''un');
$$;

-- =====================================================================================================
-- 3. Déclencheurs
-- =====================================================================================================

create or replace function public.missives_profils_maj_le() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.maj_le := now();
  return new;
end $$;

drop trigger if exists missives_profils_maj_le on public.missives_profils;
create trigger missives_profils_maj_le before update on public.missives_profils
  for each row execute function public.missives_profils_maj_le();

-- Nouveau message : la conversation remonte en tête de liste, et l'auteur l'a « lu »
create or replace function public.missives_apres_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.missives_conversations set dernier_message_le = new.cree_le where id = new.conversation_id;
  if new.auteur_id is not null then
    update public.missives_membres set lu_le = new.cree_le
    where conversation_id = new.conversation_id and user_id = new.auteur_id;
  end if;
  return null;
end $$;

drop trigger if exists missives_apres_message on public.missives_messages;
create trigger missives_apres_message after insert on public.missives_messages
  for each row execute function public.missives_apres_message();

-- =====================================================================================================
-- 4. Fonctions appelées par l'app (RPC)
-- =====================================================================================================

-- Mon profil ; créé à la première ouverture de Missives (pseudo provisoire = début du courriel)
create or replace function public.missives_mon_profil() returns public.missives_profils
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  p public.missives_profils;
begin
  if moi is null then raise exception 'Non connecté'; end if;
  select * into p from public.missives_profils where id = moi;
  if not found then
    insert into public.missives_profils (id, pseudo, code_ami)
    values (moi,
            left(coalesce(nullif(split_part((select email from auth.users where id = moi), '@', 1), ''), 'Moi'), 40),
            public.missives_nouveau_code())
    on conflict (id) do nothing;
    select * into p from public.missives_profils where id = moi;
  end if;
  return p;
end $$;

-- Ajouter un ami avec son code. Retour : envoyee | acceptee (il m'avait déjà invité) | deja_envoyee | deja_amis
create or replace function public.missives_demander_ami(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  autre uuid;
  existant public.missives_amities;
begin
  if moi is null then raise exception 'Non connecté'; end if;
  perform public.missives_mon_profil();
  select id into autre from public.missives_profils
  where code_ami = upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  if autre is null then raise exception 'Aucune personne avec ce code. Vérifiez les 6 caractères.'; end if;
  if autre = moi then raise exception 'C''est votre propre code.'; end if;

  select * into existant from public.missives_amities
  where (demandeur = moi and destinataire = autre) or (demandeur = autre and destinataire = moi);
  if found then
    if existant.statut = 'acceptee' then return 'deja_amis'; end if;
    if existant.demandeur = autre then
      update public.missives_amities set statut = 'acceptee' where demandeur = autre and destinataire = moi;
      return 'acceptee';
    end if;
    return 'deja_envoyee';
  end if;
  insert into public.missives_amities (demandeur, destinataire) values (moi, autre);
  return 'envoyee';
end $$;

create or replace function public.missives_repondre_ami(demandeur_id uuid, accepter boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if accepter then
    update public.missives_amities set statut = 'acceptee'
    where demandeur = demandeur_id and destinataire = auth.uid() and statut = 'en_attente';
  else
    delete from public.missives_amities
    where demandeur = demandeur_id and destinataire = auth.uid() and statut = 'en_attente';
  end if;
end $$;

-- Retirer un ami, ou annuler une demande envoyée. L'historique du chat reste visible, mais on ne peut plus y écrire.
create or replace function public.missives_retirer_ami(autre uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.missives_amities
  where (demandeur = auth.uid() and destinataire = autre) or (demandeur = autre and destinataire = auth.uid());
  -- L'IA ne reste pas active entre deux personnes qui ne sont plus amies
  update public.missives_conversations set ia_active = false, ia_active_depuis = null
  where cle_directe = least(auth.uid(), autre)::text || ':' || greatest(auth.uid(), autre)::text;
  update public.missives_membres m set consent_ia = false
  from public.missives_conversations c
  where c.id = m.conversation_id
    and c.cle_directe = least(auth.uid(), autre)::text || ':' || greatest(auth.uid(), autre)::text;
end $$;

-- Conversation à deux avec un ami (créée au besoin) ; sert aussi d'espace « stories »
create or replace function public.missives_conversation_directe(ami uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  cle text := least(moi, ami)::text || ':' || greatest(moi, ami)::text;
  conv uuid;
begin
  if moi is null then raise exception 'Non connecté'; end if;
  if not public.missives_sont_amis(moi, ami) then raise exception 'Vous n''êtes pas (ou plus) amis.'; end if;
  insert into public.missives_conversations (type, cle_directe, cree_par) values ('directe', cle, moi)
  on conflict (cle_directe) do nothing;
  select id into conv from public.missives_conversations where cle_directe = cle;
  insert into public.missives_membres (conversation_id, user_id) values (conv, moi), (conv, ami)
  on conflict do nothing;
  return conv;
end $$;

create or replace function public.missives_creer_groupe(nom text, membres uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  conv uuid;
  m uuid;
  nom_propre text := btrim(coalesce(nom, ''));
begin
  if moi is null then raise exception 'Non connecté'; end if;
  if nom_propre = '' then raise exception 'Donnez un nom au groupe.'; end if;
  if coalesce(array_length(membres, 1), 0) = 0 then raise exception 'Choisissez au moins un ami.'; end if;
  foreach m in array membres loop
    if not public.missives_sont_amis(moi, m) then raise exception 'On ne peut ajouter que ses amis.'; end if;
  end loop;
  insert into public.missives_conversations (type, nom, cree_par) values ('groupe', left(nom_propre, 60), moi)
  returning id into conv;
  insert into public.missives_membres (conversation_id, user_id, role) values (conv, moi, 'admin');
  insert into public.missives_membres (conversation_id, user_id)
  select conv, x from unnest(membres) as x where x <> moi on conflict do nothing;
  perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' a créé le groupe « ' || left(nom_propre, 60) || ' ».');
  return conv;
end $$;

create or replace function public.missives_est_admin(conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.missives_membres where conversation_id = conv and user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.missives_ajouter_membres(conv uuid, membres uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m uuid;
  noms text;
begin
  if not public.missives_est_admin(conv) then raise exception 'Seuls les administrateurs du groupe peuvent ajouter des membres.'; end if;
  if (select type from public.missives_conversations where id = conv) <> 'groupe' then raise exception 'Ce n''est pas un groupe.'; end if;
  foreach m in array membres loop
    if not public.missives_sont_amis(auth.uid(), m) then raise exception 'On ne peut ajouter que ses amis.'; end if;
  end loop;
  with ajoutes as (
    insert into public.missives_membres (conversation_id, user_id)
    select conv, x from unnest(membres) as x on conflict do nothing
    returning user_id)
  select string_agg(p.pseudo, ', ') into noms from ajoutes a join public.missives_profils p on p.id = a.user_id;
  if noms is not null then
    perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' a ajouté ' || noms || '.');
  end if;
end $$;

-- Retirer un membre (administrateur) ou quitter le groupe (soi-même)
create or replace function public.missives_retirer_membre(conv uuid, membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  nom_membre text := coalesce((select pseudo from public.missives_profils where id = membre), 'Quelqu''un');
begin
  if (select type from public.missives_conversations where id = conv) is distinct from 'groupe' then
    raise exception 'Ce n''est pas un groupe.';
  end if;
  if membre <> moi and not public.missives_est_admin(conv) then
    raise exception 'Seuls les administrateurs du groupe peuvent retirer un membre.';
  end if;
  if membre = moi then
    perform public.missives_message_systeme(conv, nom_membre || ' a quitté le groupe.');
  else
    perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' a retiré ' || nom_membre || '.');
  end if;
  delete from public.missives_membres where conversation_id = conv and user_id = membre;

  if not exists (select 1 from public.missives_membres where conversation_id = conv) then
    delete from public.missives_conversations where id = conv;   -- plus personne : le groupe disparaît
  elsif not exists (select 1 from public.missives_membres where conversation_id = conv and role = 'admin') then
    update public.missives_membres set role = 'admin'              -- le plus ancien membre prend le relais
    where conversation_id = conv
      and user_id = (select user_id from public.missives_membres where conversation_id = conv order by ajoute_le limit 1);
  end if;
end $$;

create or replace function public.missives_renommer_groupe(conv uuid, nom text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  nom_propre text := left(btrim(coalesce(nom, '')), 60);
begin
  if not public.missives_est_admin(conv) then raise exception 'Seuls les administrateurs peuvent renommer le groupe.'; end if;
  if nom_propre = '' then raise exception 'Donnez un nom au groupe.'; end if;
  update public.missives_conversations set nom = nom_propre where id = conv and type = 'groupe';
  perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' a renommé le groupe « ' || nom_propre || ' ».');
end $$;

create or replace function public.missives_nommer_admin(conv uuid, membre uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.missives_est_admin(conv) then raise exception 'Réservé aux administrateurs.'; end if;
  update public.missives_membres set role = 'admin' where conversation_id = conv and user_id = membre;
end $$;

-- Accord pour l'IA dans un chat à deux : active seulement quand LES DEUX ont accepté ; un seul « non » la retire.
create or replace function public.missives_consentir_ia(conv uuid, oui boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  active boolean;
  avant boolean;
begin
  if (select type from public.missives_conversations where id = conv) is distinct from 'directe' then
    raise exception 'L''IA n''est disponible que dans les chats à deux.';
  end if;
  if oui and not public.missives_peut_ecrire(conv) then raise exception 'Vous n''êtes plus amis.'; end if;
  if not public.missives_est_membre(conv) then raise exception 'Conversation introuvable.'; end if;

  select ia_active into avant from public.missives_conversations where id = conv;
  update public.missives_membres set consent_ia = oui where conversation_id = conv and user_id = auth.uid();
  select bool_and(consent_ia) into active from public.missives_membres where conversation_id = conv;
  update public.missives_conversations
  set ia_active = active,
      ia_active_depuis = case when active and not avant then now() when active then ia_active_depuis end
  where id = conv;

  if oui and active and not avant then
    perform public.missives_message_systeme(conv, '✨ L''IA est activée : écrivez @ia pour lui parler. Elle lit les derniers messages de ce chat.');
  elsif oui and not active then
    perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' propose d''ajouter l''IA à ce chat. Elle sera activée quand vous l''aurez accepté tous les deux.');
  elsif not oui and avant then
    perform public.missives_message_systeme(conv, public.missives_mon_pseudo() || ' a retiré l''IA de ce chat.');
  end if;
  return active;
end $$;

create or replace function public.missives_marquer_lu(conv uuid) returns void
language sql security definer set search_path = '' as $$
  update public.missives_membres set lu_le = now() where conversation_id = conv and user_id = auth.uid();
$$;

-- Liste des discussions avec le dernier message et le nombre de non-lus (une seule requête pour l'écran d'accueil)
create or replace function public.missives_mes_conversations()
returns table (
  id uuid, type text, nom text, ia_active boolean, autre_id uuid,
  dernier_contenu text, dernier_type text, dernier_auteur uuid,
  dernier_message_le timestamptz, non_lus integer, nb_membres integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.nom, c.ia_active,
         (select m2.user_id from public.missives_membres m2
          where m2.conversation_id = c.id and m2.user_id <> auth.uid() limit 1),
         d.contenu, d.type, d.auteur_id, c.dernier_message_le,
         (select count(*)::int from public.missives_messages x
          where x.conversation_id = c.id and x.cree_le > m.lu_le and x.auteur_id is distinct from auth.uid()),
         (select count(*)::int from public.missives_membres m3 where m3.conversation_id = c.id)
  from public.missives_membres m
  join public.missives_conversations c on c.id = m.conversation_id
  left join lateral (
    select x.contenu, x.type, x.auteur_id from public.missives_messages x
    where x.conversation_id = c.id order by x.id desc limit 1) d on true
  where m.user_id = auth.uid()
    and (c.type = 'groupe' or d.contenu is not null)   -- un chat à deux apparaît dès le premier message
  order by c.dernier_message_le desc;
$$;

-- =====================================================================================================
-- 4 bis. Notifications push : jetons Expo des téléphones, et marque « déjà notifié » sur les messages
-- =====================================================================================================

create table if not exists public.missives_jetons_push (
  jeton    text primary key,                 -- ExponentPushToken[...] : un par téléphone
  user_id  uuid not null references auth.users (id) on delete cascade,
  maj_le   timestamptz not null default now()
);
create index if not exists missives_jetons_push_user on public.missives_jetons_push (user_id);

-- Posée par la fonction Edge missives-notifier : un message ne déclenche qu'une seule notification
alter table public.missives_messages add column if not exists notifie_le timestamptz;

-- Le téléphone enregistre son jeton pour le compte connecté (un téléphone passé à un autre compte change de propriétaire)
create or replace function public.missives_enregistrer_jeton(j text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Non connecté.'; end if;
  if j is null or j !~ '^Expo(nent)?PushToken\[.+\]$' then raise exception 'Jeton de notification invalide.'; end if;
  insert into public.missives_jetons_push (jeton, user_id) values (j, auth.uid())
  on conflict (jeton) do update set user_id = excluded.user_id, maj_le = now();
end $$;

-- À la déconnexion : ce téléphone ne reçoit plus les notifications de ce compte
create or replace function public.missives_oublier_jeton(j text) returns void
language sql security definer set search_path = '' as $$
  delete from public.missives_jetons_push where jeton = j and user_id = auth.uid();
$$;

-- =====================================================================================================
-- 5. Droits et RLS
-- =====================================================================================================

revoke all on public.missives_profils, public.missives_amities, public.missives_conversations,
              public.missives_membres, public.missives_messages, public.missives_stories from anon, authenticated;

grant select on public.missives_profils, public.missives_amities, public.missives_conversations,
                public.missives_membres, public.missives_messages, public.missives_stories to authenticated;
grant update (pseudo, age, loisirs, bio, avatar) on public.missives_profils to authenticated;
grant insert (conversation_id, contenu) on public.missives_messages to authenticated;
grant insert (conversation_id, texte, photo, moment) on public.missives_stories to authenticated;
grant update (texte, moment) on public.missives_stories to authenticated;
grant delete on public.missives_stories to authenticated;

alter table public.missives_profils enable row level security;
alter table public.missives_amities enable row level security;
alter table public.missives_conversations enable row level security;
alter table public.missives_membres enable row level security;
alter table public.missives_messages enable row level security;
alter table public.missives_stories enable row level security;
-- Jetons push : aucun accès direct (seulement les deux fonctions ci-dessus et la fonction Edge, en service role)
revoke all on public.missives_jetons_push from anon, authenticated;
alter table public.missives_jetons_push enable row level security;

drop policy if exists "missives voir profils" on public.missives_profils;
drop policy if exists "missives modifier son profil" on public.missives_profils;
drop policy if exists "missives voir ses amities" on public.missives_amities;
drop policy if exists "missives voir ses conversations" on public.missives_conversations;
drop policy if exists "missives voir les membres" on public.missives_membres;
drop policy if exists "missives lire les messages" on public.missives_messages;
drop policy if exists "missives envoyer un message" on public.missives_messages;
drop policy if exists "missives voir les stories" on public.missives_stories;
drop policy if exists "missives publier une story" on public.missives_stories;
drop policy if exists "missives modifier sa story" on public.missives_stories;
drop policy if exists "missives supprimer sa story" on public.missives_stories;

create policy "missives voir profils" on public.missives_profils
  for select to authenticated using (public.missives_peut_voir_profil(id));
create policy "missives modifier son profil" on public.missives_profils
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "missives voir ses amities" on public.missives_amities
  for select to authenticated using ((select auth.uid()) in (demandeur, destinataire));

create policy "missives voir ses conversations" on public.missives_conversations
  for select to authenticated using (public.missives_est_membre(id));

create policy "missives voir les membres" on public.missives_membres
  for select to authenticated using (public.missives_est_membre(conversation_id));

create policy "missives lire les messages" on public.missives_messages
  for select to authenticated using (public.missives_est_membre(conversation_id));
create policy "missives envoyer un message" on public.missives_messages
  for insert to authenticated
  with check (auteur_id = (select auth.uid()) and type = 'texte' and public.missives_peut_ecrire(conversation_id));

create policy "missives voir les stories" on public.missives_stories
  for select to authenticated using (public.missives_est_membre(conversation_id));
create policy "missives publier une story" on public.missives_stories
  for insert to authenticated
  with check (auteur_id = (select auth.uid()) and public.missives_peut_ecrire(conversation_id)
              and exists (select 1 from public.missives_conversations c where c.id = conversation_id and c.type = 'directe'));
create policy "missives modifier sa story" on public.missives_stories
  for update to authenticated using (auteur_id = (select auth.uid())) with check (auteur_id = (select auth.uid()));
create policy "missives supprimer sa story" on public.missives_stories
  for delete to authenticated using (auteur_id = (select auth.uid()));

-- Fonctions : exécutables seulement par les comptes connectés (et jamais les fonctions internes)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'missives\_%'
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname in ('missives_nouveau_code', 'missives_message_systeme', 'missives_profils_maj_le', 'missives_apres_message') then
      execute format('revoke all on function %s from authenticated', f.sig);
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- =====================================================================================================
-- 6. Photos (Storage) : bucket privé, lecture par URL signée
--    avatars/<user_id>/<fichier>         : visibles par les comptes connectés (noms de fichiers aléatoires)
--    stories/<conversation_id>/<fichier> : visibles par les deux amis de l'espace seulement
-- =====================================================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('missives-photos', 'missives-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "missives photos lire" on storage.objects;
drop policy if exists "missives photos envoyer" on storage.objects;
drop policy if exists "missives photos supprimer" on storage.objects;

create policy "missives photos lire" on storage.objects
  for select to authenticated using (
    bucket_id = 'missives-photos' and (
      (storage.foldername(name))[1] = 'avatars'
      or ((storage.foldername(name))[1] = 'stories' and public.missives_est_membre_texte((storage.foldername(name))[2]))));

create policy "missives photos envoyer" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'missives-photos' and (
      ((storage.foldername(name))[1] = 'avatars' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or ((storage.foldername(name))[1] = 'stories' and public.missives_est_membre_texte((storage.foldername(name))[2]))));

create policy "missives photos supprimer" on storage.objects
  for delete to authenticated using (bucket_id = 'missives-photos' and owner_id = (select auth.uid())::text);

-- =====================================================================================================
-- 7. Temps réel : l'app reçoit les nouveaux messages, demandes d'amis, etc. (filtrés par la RLS)
-- =====================================================================================================

do $$
declare t text;
begin
  foreach t in array array['missives_messages', 'missives_amities', 'missives_membres', 'missives_conversations', 'missives_stories'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
