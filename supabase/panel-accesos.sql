-- ════════════════════════════════════════════════════════════════════
-- Boom Zapas · accesos al panel (quién puede entrar)
-- Pegar completo en Supabase → SQL Editor → Run. Se puede volver a correr sin problema.
-- Requiere haber corrido antes supabase/panel.sql.
-- ════════════════════════════════════════════════════════════════════

-- ── 1. Los mails de la lista siempre en minúscula y sin espacios ─────
update public.admins set email = lower(trim(email)) where email <> lower(trim(email));
alter table public.admins drop constraint if exists admins_email_normalizado;
alter table public.admins add constraint admins_email_normalizado
  check (email = lower(trim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- ── 2. es_admin compara sin importar mayúsculas ni espacios ──────────
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $fn$
  select coalesce(auth.role() = 'authenticated', false)
     and exists (
       select 1 from public.admins a
       where a.email = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
     );
$fn$;
revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to anon, authenticated;

-- ── 3. Ver los accesos desde el panel (sólo quien ya es administrador) ─
-- Para cada mail de la lista dice si ya tiene usuario creado, si está confirmado y cuándo entró por última vez.
create or replace function public.accesos_panel()
returns table (email text, tiene_cuenta boolean, confirmado boolean, ultimo_ingreso timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $fn$
begin
  if not public.es_admin() then
    raise exception 'sin permiso';
  end if;
  return query
    select a.email,
           u.id is not null,
           coalesce(u.email_confirmed_at is not null, false),
           u.last_sign_in_at
    from public.admins a
    left join auth.users u on lower(u.email) = a.email
    order by a.email;
end;
$fn$;
revoke all on function public.accesos_panel() from public;
grant execute on function public.accesos_panel() to authenticated;

-- ── 4. Dar acceso a un mail ──────────────────────────────────────────
create or replace function public.agregar_acceso(mail text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  limpio text := lower(trim(coalesce(mail, '')));
begin
  if not public.es_admin() then
    raise exception 'sin permiso';
  end if;
  if limpio !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'mail inválido';
  end if;
  insert into public.admins (email) values (limpio) on conflict do nothing;
end;
$fn$;
revoke all on function public.agregar_acceso(text) from public;
grant execute on function public.agregar_acceso(text) to authenticated;

-- ── 5. Sacar el acceso a un mail (nunca el propio ni el último) ──────
create or replace function public.quitar_acceso(mail text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  limpio text := lower(trim(coalesce(mail, '')));
begin
  if not public.es_admin() then
    raise exception 'sin permiso';
  end if;
  if limpio = lower(trim(coalesce(auth.jwt() ->> 'email', ''))) then
    raise exception 'no podés sacarte el acceso a vos mismo';
  end if;
  if (select count(*) from public.admins) <= 1 then
    raise exception 'tiene que quedar al menos un administrador';
  end if;
  delete from public.admins where email = limpio;
end;
$fn$;
revoke all on function public.quitar_acceso(text) from public;
grant execute on function public.quitar_acceso(text) to authenticated;

notify pgrst, 'reload schema';
