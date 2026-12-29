-- Stand-in for the parts of a hosted Supabase project that migrations expect. Synthetic data only.
-- Run by the superuser supabase_admin. Migrations then run as "postgres", which, as on the hosted service, is not a superuser,
-- so somebody else's SQL cannot run programs or read files on this machine.
create role postgres login nosuperuser createdb createrole bypassrls password 'local'; grant create on database postgres to postgres;
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password 'local'; grant anon, authenticated, service_role to authenticator; grant anon, authenticated, service_role to postgres with admin option;
create role supabase_auth_admin nologin; create role supabase_storage_admin nologin; create role dashboard_user nologin;
create schema if not exists extensions; create schema if not exists auth; create schema if not exists storage; create schema if not exists vault; create schema if not exists cron; create schema if not exists net; create schema if not exists realtime; create schema if not exists graphql_public;
create extension if not exists pgcrypto with schema extensions; create extension if not exists "uuid-ossp" with schema extensions;
grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
alter schema public owner to postgres; grant all on schema extensions, auth, storage, vault, cron, net, realtime, graphql_public to postgres;
-- Hosted default at the time most projects were created: everything new in public is granted to the API roles; row-level security is the only wall.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
-- auth
create table auth.users (id uuid primary key default gen_random_uuid(), instance_id uuid, aud text default 'authenticated', role text default 'authenticated', email text unique, encrypted_password text, email_confirmed_at timestamptz default now(), invited_at timestamptz, phone text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', is_super_admin boolean, is_anonymous boolean default false, last_sign_in_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now(), deleted_at timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, identity_data jsonb, created_at timestamptz default now());
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now());
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, status text, factor_type text, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
create function auth.email() returns text language sql stable as $$ select auth.jwt() ->> 'email' $$;
grant execute on all functions in schema auth to anon, authenticated, service_role; grant select on auth.users to service_role;
-- storage
create table storage.buckets (id text primary key, name text not null unique, owner uuid, owner_id text, public boolean default false, avif_autodetection boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, owner_id text, metadata jsonb, path_tokens text[] generated always as (string_to_array(name, '/')) stored, version text, user_metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), last_accessed_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create function storage.filename(name text) returns text language sql immutable as $$ select (string_to_array(name, '/'))[array_length(string_to_array(name, '/'), 1)] $$;
create function storage.extension(name text) returns text language sql immutable as $$ select reverse(split_part(reverse(name), '.', 1)) $$;
grant execute on all functions in schema storage to anon, authenticated, service_role;
-- vault, cron, net: accept the calls, do nothing
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text, secret text, description text); create view vault.decrypted_secrets as select id, name, secret as decrypted_secret, description from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '') returns uuid language sql as $$ insert into vault.secrets(name, secret, description) values (new_name, new_secret, new_description) returning id $$;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values ($1, $2, $3) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.schedule(schedule text, command text) returns bigint language sql as $$ insert into cron.job(schedule, command) values ($1, $2) returning jobid $$;
create function cron.unschedule(job_name text) returns boolean language sql as $$ delete from cron.job where jobname = $1 returning true $$;
create function cron.unschedule(job_id bigint) returns boolean language sql as $$ delete from cron.job where jobid = $1 returning true $$;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 0::bigint $$;
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 0::bigint $$;
create publication supabase_realtime;
do $$ declare r record; begin
  for r in select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('auth','storage','vault','cron') loop execute 'alter table ' || r.t || ' owner to postgres'; end loop;
  for r in select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('auth','storage','vault','cron','net') loop execute 'alter function ' || r.f || ' owner to postgres'; end loop;
end $$; alter view vault.decrypted_secrets owner to postgres; alter publication supabase_realtime owner to postgres;
create function extensions.fake_distance(a real[], b real[]) returns double precision language sql immutable as $$ select 0::double precision $$;
create operator extensions.<=> (leftarg = real[], rightarg = real[], function = extensions.fake_distance); create operator extensions.<-> (leftarg = real[], rightarg = real[], function = extensions.fake_distance); create operator extensions.<#> (leftarg = real[], rightarg = real[], function = extensions.fake_distance);
