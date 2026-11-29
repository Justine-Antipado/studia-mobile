-- Minimal stand-ins for what Supabase provides, so the REAL migrations run on plain Postgres.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb,
  raw_app_meta_data jsonb,
  banned_until timestamptz
);
-- same contract as Supabase: sub comes from the request.jwt.claim.sub setting
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
-- same contract as Supabase: the folder parts of an object path, without the file name
create function storage.foldername(name text) returns text[] language sql immutable as
$$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1] $$;

-- Supabase ships this publication; migrations add their Realtime tables to it
create publication supabase_realtime;

-- pg_net, pg_cron and Vault are not in PGlite: inert stand-ins (the runner skips "create extension")
create schema extensions;
create schema cron;
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as 'select 1::bigint';
create schema vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create schema net;
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
  headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as 'select 1::bigint';

grant usage on schema public, auth, storage to anon, authenticated, service_role;
-- Supabase default privileges: every new public/storage object is granted to the API roles
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
