-- Run once in the Supabase SQL editor. Safe to rerun for this schema version.
begin;
create table if not exists public.startype_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  owner_id uuid not null references auth.users(id),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id)
);
create table if not exists public.startype_members (
  project_id uuid references public.startype_projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  display_name text not null,
  primary key (project_id,user_id)
);
create table if not exists public.startype_documents (
  project_id uuid primary key references public.startype_projects(id) on delete cascade,
  snapshot jsonb not null
);
create table if not exists public.startype_invites (
  token_hash text primary key,
  project_id uuid references public.startype_projects(id) on delete cascade,
  role text not null check (role in ('editor','viewer')),
  expires_at timestamptz not null default (now() + interval '7 days')
);
create table if not exists public.startype_history (
  project_id uuid not null references public.startype_projects(id) on delete cascade,
  revision integer not null,
  created_at timestamptz not null default now(),
  snapshot jsonb not null,
  primary key(project_id,revision)
);
alter table public.startype_history enable row level security;
alter table public.startype_projects enable row level security;
alter table public.startype_members enable row level security;
alter table public.startype_documents enable row level security;
alter table public.startype_invites enable row level security;

create or replace function public.startype_role(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.startype_members where project_id=p_id and user_id=auth.uid();
$$;
drop policy if exists member_read on public.startype_projects;
create policy member_read on public.startype_projects for select to authenticated using (public.startype_role(id) is not null);
drop policy if exists member_read on public.startype_members;
create policy member_read on public.startype_members for select to authenticated using (public.startype_role(project_id) is not null);
drop policy if exists member_read on public.startype_documents;
create policy member_read on public.startype_documents for select to authenticated using (public.startype_role(project_id) is not null);
drop policy if exists member_read on public.startype_history;
create policy member_read on public.startype_history for select to authenticated using (public.startype_role(project_id) is not null);
revoke all on public.startype_history from public,anon,authenticated;
grant select on public.startype_history to authenticated;
revoke all on public.startype_projects,public.startype_members,public.startype_documents,public.startype_invites from public,anon,authenticated;
grant select on public.startype_projects,public.startype_members,public.startype_documents to authenticated;

create or replace function public.startype_validate(p_snapshot jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if p_snapshot is null or p_snapshot->>'schema' is distinct from 'startype-project/1'
     or jsonb_typeof(p_snapshot->'datasets') is distinct from 'array'
     or jsonb_typeof(p_snapshot->'reviews') is distinct from 'object' then
    raise exception 'Invalid project document';
  end if;
  if p_snapshot ? 'trash' and jsonb_typeof(p_snapshot->'trash') is distinct from 'array' then
    raise exception 'Invalid project trash';
  end if;
  if jsonb_array_length(p_snapshot->'datasets') + jsonb_array_length(coalesce(p_snapshot->'trash','[]'::jsonb)) not between 0 and 25
     or octet_length(p_snapshot::text)>4194304 then
    raise exception 'Project limit: 25 datasets and 4 MB of JSON';
  end if;
end;
$$;
create or replace function public.startype_create(p_name text,p_snapshot jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid:=auth.uid(); v_label text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  perform public.startype_validate(p_snapshot);
  select coalesce(nullif(split_part(email,'@',1),''),'Researcher') into v_label from auth.users where id=v_uid;
  insert into public.startype_projects(name,owner_id,updated_by) values(trim(p_name),v_uid,v_uid) returning id into v_id;
  insert into public.startype_members values(v_id,v_uid,'owner',left(v_label,60));
  insert into public.startype_documents values(v_id,p_snapshot);
  insert into public.startype_history(project_id,revision,snapshot) values(v_id,1,p_snapshot);
  return v_id;
end;
$$;
create or replace function public.startype_save(p_id uuid,p_revision integer,p_snapshot jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_revision integer;
begin
  -- Lock before checking membership to serialize writes and membership changes.
  select revision into v_revision from public.startype_projects where id=p_id for update;
  if coalesce(public.startype_role(p_id),'') not in ('owner','editor') then raise exception 'Editor access required'; end if;
  if v_revision is distinct from p_revision then raise exception 'REVISION_CONFLICT: a collaborator saved a newer revision'; end if;
  perform public.startype_validate(p_snapshot);
  update public.startype_documents set snapshot=p_snapshot where project_id=p_id;
  update public.startype_projects set revision=revision+1,updated_at=now(),updated_by=auth.uid() where id=p_id returning revision into v_revision;
  insert into public.startype_history(project_id,revision,snapshot) values(p_id,v_revision,p_snapshot);
  delete from public.startype_history where project_id=p_id and revision not in (select revision from public.startype_history where project_id=p_id order by revision desc limit 20);
  return v_revision;
end;
$$;
create or replace function public.startype_invite(p_id uuid,p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if public.startype_role(p_id) is distinct from 'owner' then raise exception 'Owner access required'; end if;
  if p_role not in ('editor','viewer') then raise exception 'Invalid invitation role'; end if;
  v_token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  insert into public.startype_invites(token_hash,project_id,role) values(encode(sha256(convert_to(v_token,'UTF8')),'hex'),p_id,p_role);
  return v_token;
end;
$$;
create or replace function public.startype_join(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_inv public.startype_invites; v_uid uuid:=auth.uid(); v_label text;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_inv from public.startype_invites where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and expires_at>now() for update;
  if not found then raise exception 'Invitation expired, revoked or already used'; end if;
  select coalesce(nullif(split_part(email,'@',1),''),'Researcher') into v_label from auth.users where id=v_uid;
  insert into public.startype_members values(v_inv.project_id,v_uid,v_inv.role,left(v_label,60)) on conflict do nothing;
  delete from public.startype_invites where token_hash=v_inv.token_hash;
  return v_inv.project_id;
end;
$$;
create or replace function public.startype_revoke_invites(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.startype_role(p_id) is distinct from 'owner' then raise exception 'Owner access required'; end if;
  delete from public.startype_invites where project_id=p_id;
end;
$$;
create or replace function public.startype_remove_member(p_id uuid,p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.startype_projects where id=p_id for update;
  if public.startype_role(p_id) is distinct from 'owner' then raise exception 'Owner access required'; end if;
  delete from public.startype_members where project_id=p_id and user_id=p_user and role<>'owner';
  update public.startype_projects set revision=revision+1,updated_at=now(),updated_by=auth.uid() where id=p_id;
  insert into public.startype_history(project_id,revision,snapshot) select p.id,p.revision,d.snapshot from public.startype_projects p join public.startype_documents d on d.project_id=p.id where p.id=p_id;
  delete from public.startype_history where project_id=p_id and revision not in (select revision from public.startype_history where project_id=p_id order by revision desc limit 20);
end;
$$;
revoke all on function public.startype_role(uuid),public.startype_validate(jsonb),public.startype_create(text,jsonb),public.startype_save(uuid,integer,jsonb),public.startype_invite(uuid,text),public.startype_join(text),public.startype_revoke_invites(uuid),public.startype_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.startype_role(uuid),public.startype_create(text,jsonb),public.startype_save(uuid,integer,jsonb),public.startype_invite(uuid,text),public.startype_join(text),public.startype_revoke_invites(uuid),public.startype_remove_member(uuid,uuid) to authenticated;
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='startype_projects') then
    alter publication supabase_realtime add table public.startype_projects;
  end if;
end $$;
-- Preserve the current revision when upgrading existing installations.
insert into public.startype_history(project_id,revision,created_at,snapshot)
select p.id,p.revision,p.updated_at,d.snapshot from public.startype_projects p join public.startype_documents d on d.project_id=p.id
on conflict do nothing;
create table if not exists public.startype_reviews(
 id bigint generated always as identity primary key,
 project_id uuid references public.startype_projects on delete cascade not null,
 dataset text not null, reviewer uuid not null references auth.users,
 verdict text not null check(verdict in ('PMS','EB','EB-PMS','Other','Uncertain')),
 evidence text not null check(length(evidence) between 1 and 120),
 reason text not null check(length(trim(reason)) between 1 and 2000),
 revision integer not null, created_at timestamptz default now() not null
);
create index if not exists startype_review_index on public.startype_reviews(project_id,dataset,reviewer);
alter table public.startype_reviews enable row level security;
revoke all on public.startype_reviews from public,anon,authenticated;
create or replace function public.startype_review_list(p_id uuid)
returns setof public.startype_reviews language sql stable security definer set search_path='' as $$
 select r.* from public.startype_reviews r where r.project_id=p_id and public.startype_role(p_id) is not null
 and exists(select 1 from public.startype_reviews a where a.project_id=p_id and a.dataset=r.dataset and a.reviewer=auth.uid())
 order by r.id desc
$$;
create or replace function public.startype_review(p_id uuid,p_dataset text,p_verdict text,p_evidence text,p_reason text,p_revision integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 if coalesce(public.startype_role(p_id),'') not in ('owner','editor') then raise exception 'Editor access required'; end if;
 if not exists(select from public.startype_documents d join public.startype_projects p on p.id=d.project_id where p.id=p_id and p.revision=p_revision and d.snapshot->'datasets' @> jsonb_build_array(jsonb_build_object('id',p_dataset))) then raise exception 'Save or refresh this project before reviewing'; end if;
 insert into public.startype_reviews(project_id,dataset,reviewer,verdict,evidence,reason,revision) values(p_id,p_dataset,auth.uid(),p_verdict,p_evidence,p_reason,p_revision);
end $$;
revoke all on function public.startype_review_list(uuid),public.startype_review(uuid,text,text,text,text,integer) from public,anon;
grant execute on function public.startype_review_list(uuid),public.startype_review(uuid,text,text,text,text,integer) to authenticated;
commit;
