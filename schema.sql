create table public.profiles(id uuid primary key references auth.users on delete cascade,email text,role text not null default 'user' check(role in('user','admin')),status text not null default 'active' check(status in('active','suspended')),created_at timestamptz default now());
create table public.conversations(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles on delete cascade,title text not null default 'New chat',created_at timestamptz default now());
create table public.messages(id uuid primary key default gen_random_uuid(),conversation_id uuid not null references public.conversations on delete cascade,role text not null check(role in('user','assistant')),content text not null,created_at timestamptz default now());
create table public.usage_logs(id bigserial primary key,user_id uuid references public.profiles on delete cascade,kind text not null default 'chat',model text,ok boolean default true,error text,created_at timestamptz default now());
create table public.user_quotas(user_id uuid primary key references public.profiles on delete cascade,monthly_limit int not null default 100,used int not null default 0,period_start date not null default date_trunc('month',now())::date);
create table public.platform_settings(key text primary key,value jsonb not null,updated_at timestamptz default now());
create index on public.messages(conversation_id,created_at);create index on public.usage_logs(user_id,created_at);

create function public.is_admin() returns boolean language sql security definer set search_path=public stable as $$select exists(select 1 from profiles where id=auth.uid() and role='admin' and status='active')$$;
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$begin
insert into profiles(id,email) values(new.id,new.email);insert into user_quotas(user_id) values(new.id);return new;end$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table profiles enable row level security;alter table conversations enable row level security;alter table messages enable row level security;
alter table usage_logs enable row level security;alter table user_quotas enable row level security;alter table platform_settings enable row level security;
create policy p_sel on profiles for select using(id=auth.uid() or is_admin());
create policy p_adm on profiles for update using(is_admin()) with check(is_admin());
create policy c_all on conversations for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy m_all on messages for all using(exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid())) with check(exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()));
create policy u_sel on usage_logs for select using(user_id=auth.uid() or is_admin());
create policy q_sel on user_quotas for select using(user_id=auth.uid() or is_admin());
create policy q_adm on user_quotas for update using(is_admin()) with check(is_admin());
create policy s_sel on platform_settings for select using(is_admin());
create policy s_adm on platform_settings for all using(is_admin()) with check(is_admin());
-- Inserts to usage_logs / quota increments are done server-side with the service role (bypasses RLS).
-- First admin (run once, after you register): update profiles set role='admin' where email='YOU@EXAMPLE.COM';

-- Atomic usage reservation: prevents parallel requests from exceeding quota/rate limits.
create or replace function public.reserve_chat_request(p_user_id uuid, p_model text, p_rate_limit integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.user_quotas%rowtype;
  recent_count integer;
  new_log_id bigint;
  today_month date := date_trunc('month', now())::date;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select * into q from public.user_quotas where user_id = p_user_id for update;
  if not found then return jsonb_build_object('status', 'quota_exhausted'); end if;
  if q.period_start < today_month then
    update public.user_quotas set used = 0, period_start = today_month where user_id = p_user_id returning * into q;
  end if;
  select count(*) into recent_count from public.usage_logs
    where user_id = p_user_id and kind = 'chat_request' and created_at >= now() - interval '1 minute';
  if recent_count >= greatest(1, least(coalesce(p_rate_limit, 10), 60)) then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  if q.used >= q.monthly_limit then return jsonb_build_object('status', 'quota_exhausted'); end if;
  update public.user_quotas set used = used + 1 where user_id = p_user_id;
  insert into public.usage_logs(user_id, kind, model, ok)
    values (p_user_id, 'chat_request', p_model, true) returning id into new_log_id;
  return jsonb_build_object('status', 'reserved', 'log_id', new_log_id);
end;
$$;

create or replace function public.finish_chat_request(p_user_id uuid, p_log_id bigint, p_ok boolean, p_error text, p_refund boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.usage_logs set ok = p_ok, error = left(p_error, 500)
    where id = p_log_id and user_id = p_user_id and kind = 'chat_request';
  if p_refund then
    update public.user_quotas set used = greatest(0, used - 1) where user_id = p_user_id;
  end if;
end;
$$;

revoke all on function public.reserve_chat_request(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.finish_chat_request(uuid, bigint, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.reserve_chat_request(uuid, text, integer) to service_role;
grant execute on function public.finish_chat_request(uuid, bigint, boolean, text, boolean) to service_role;
