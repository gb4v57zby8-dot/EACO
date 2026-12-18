-- =====================================================================
-- Lavagna Cantieri — schema del database per Supabase
-- Come si usa: Supabase → SQL Editor → New query → incolla tutto → Run.
-- Si può rieseguire senza perdere dati (crea solo ciò che manca e aggiorna le funzioni).
--
-- Ruoli (tabella profili):
--   admin   → tutto, incluso assegnare persone ai cantieri e gestire gli utenti
--   ufficio → eventi, materiali, lavorazioni e note dei blocchi; NON assegna né sposta persone
--   lettura → solo consultazione (team leader, schermo TV)
--   attesa  → nessun accesso ai dati finché l'admin non assegna un ruolo (sicurezza in più)
-- I permessi sono applicati dal database (Row Level Security), non solo dall'interfaccia.
-- =====================================================================

-- ---------- utenti e ruoli ----------
create table if not exists public.profili (
  id     uuid primary key references auth.users(id) on delete cascade,
  email  text not null default '',
  nome   text not null default '',
  ruolo  text not null default 'attesa' check (ruolo in ('admin', 'ufficio', 'lettura', 'attesa'))
);

alter table public.profili drop constraint if exists profili_ruolo_check;
alter table public.profili add constraint profili_ruolo_check check (ruolo in ('admin', 'ufficio', 'lettura', 'attesa'));
alter table public.profili alter column ruolo set default 'attesa';

-- Ruolo dell'utente collegato (null se non collegato)
create or replace function public.mio_ruolo() returns text
language sql stable security definer set search_path = public as $$
  select ruolo from public.profili where id = auth.uid()
$$;

-- Ogni nuovo utente riceve un profilo: il primo in assoluto è admin, gli altri restano "in attesa"
-- (non vedono nulla) finché l'admin non assegna un ruolo dall'app.
create or replace function public.nuovo_utente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profili (id, email, ruolo)
  values (new.id, coalesce(new.email, ''),
          case when exists (select 1 from public.profili where ruolo = 'admin') then 'attesa' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists lavagna_nuovo_utente on auth.users;
create trigger lavagna_nuovo_utente after insert on auth.users
  for each row execute function public.nuovo_utente();

-- Profili per utenti già esistenti prima dell'installazione dello schema
insert into public.profili (id, email, ruolo)
select u.id, coalesce(u.email, ''), 'attesa' from auth.users u
on conflict (id) do nothing;
update public.profili set ruolo = 'admin'
where not exists (select 1 from public.profili where ruolo = 'admin')
  and id = (select id from auth.users order by created_at limit 1);

-- Deve restare sempre almeno un amministratore
create or replace function public.profili_controllo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'DELETE' and old.ruolo = 'admin') or (tg_op = 'UPDATE' and old.ruolo = 'admin' and new.ruolo <> 'admin') then
    if not exists (select 1 from public.profili where ruolo = 'admin' and id <> old.id) then
      raise exception 'Deve restare almeno un amministratore';
    end if;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists lavagna_profili_controllo on public.profili;
create trigger lavagna_profili_controllo before update or delete on public.profili
  for each row execute function public.profili_controllo();

-- ---------- dati della lavagna ----------
create table if not exists public.cantieri (
  id         bigint generated always as identity primary key,
  nome       text not null check (btrim(nome) <> ''),
  colore     text not null default '#8C7B6B' check (colore ~ '^#[0-9A-Fa-f]{6}$'),
  indirizzo  text not null default '',
  attivo     boolean not null default true
);

create table if not exists public.persone (
  id      bigint generated always as identity primary key,
  nome    text not null check (btrim(nome) <> ''),
  tipo    text not null default 'interno' check (tipo in ('interno', 'esterno', 'terzista')),
  attiva  boolean not null default true
);

-- Blocco di lavoro = una colonna della lavagna
create table if not exists public.blocchi (
  id           bigint generated always as identity primary key,
  cantiere_id  bigint not null references public.cantieri(id) on delete cascade,
  data_inizio  date not null,
  data_fine    date not null,
  lavorazioni  text[] not null default '{}',
  note         text not null default '',
  constraint blocchi_date check (data_fine >= data_inizio)
);
create index if not exists blocchi_date_idx on public.blocchi (data_inizio, data_fine);

create table if not exists public.blocco_persone (
  blocco_id   bigint not null references public.blocchi(id) on delete cascade,
  persona_id  bigint not null references public.persone(id) on delete cascade,
  primary key (blocco_id, persona_id)
);
create index if not exists blocco_persone_persona_idx on public.blocco_persone (persona_id);

create table if not exists public.eventi (
  id           bigint generated always as identity primary key,
  data         date not null,
  cantiere_id  bigint not null references public.cantieri(id) on delete cascade,
  tipo         text not null default 'altro' check (tipo in ('arrivo_terzista', 'consegna_materiale', 'sopralluogo', 'altro')),
  descrizione  text not null check (btrim(descrizione) <> ''),
  ditta        text not null default ''
);
create index if not exists eventi_data_idx on public.eventi (data);

create table if not exists public.materiali (
  id           bigint generated always as identity primary key,
  cantiere_id  bigint not null references public.cantieri(id) on delete cascade,
  descrizione  text not null check (btrim(descrizione) <> ''),
  fornitore    text not null default '',
  entro        date,
  stato        text not null default 'da_ordinare' check (stato in ('da_ordinare', 'ordinato', 'in_cantiere'))
);

create table if not exists public.chiusure (
  id           bigint generated always as identity primary key,
  descrizione  text not null default 'Chiusura aziendale',
  data_inizio  date not null,
  data_fine    date not null,
  constraint chiusure_date check (data_fine >= data_inizio)
);

-- L'ufficio tecnico può modificare solo lavorazioni e note di un blocco, non cantiere né date.
create or replace function public.blocchi_controllo() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.mio_ruolo() is distinct from 'admin' and auth.uid() is not null
     and (new.cantiere_id, new.data_inizio, new.data_fine) is distinct from (old.cantiere_id, old.data_inizio, old.data_fine) then
    raise exception 'Solo l''amministratore può spostare un blocco o cambiarne le date';
  end if;
  return new;
end $$;

drop trigger if exists lavagna_blocchi_controllo on public.blocchi;
create trigger lavagna_blocchi_controllo before update on public.blocchi
  for each row execute function public.blocchi_controllo();

-- ---------- permessi (Row Level Security) ----------
do $$
declare t text;
begin
  foreach t in array array['profili','cantieri','persone','blocchi','blocco_persone','eventi','materiali','chiusure'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    -- elimina le regole precedenti di questo schema, per poterlo rieseguire
    execute format('drop policy if exists lettura on public.%I', t);
    execute format('drop policy if exists scrittura on public.%I', t);
    execute format('drop policy if exists modifica on public.%I', t);
  end loop;
end $$;

-- Tutti gli utenti collegati leggono la lavagna
create policy lettura on public.cantieri       for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.persone        for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.blocchi        for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.blocco_persone for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.eventi         for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.materiali      for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));
create policy lettura on public.chiusure       for select to authenticated using (public.mio_ruolo() in ('admin', 'ufficio', 'lettura'));

-- Solo admin: cantieri, persone, chiusure, assegnazione persone, creazione/eliminazione blocchi
create policy scrittura on public.cantieri       for all to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
create policy scrittura on public.persone        for all to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
create policy scrittura on public.chiusure       for all to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
create policy scrittura on public.blocco_persone for all to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
create policy scrittura on public.blocchi        for all to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
-- Ufficio tecnico: modifica dei blocchi (il trigger limita a lavorazioni e note)
create policy modifica  on public.blocchi        for update to authenticated using (public.mio_ruolo() = 'ufficio') with check (public.mio_ruolo() = 'ufficio');

-- Admin e ufficio tecnico: eventi e materiali
create policy scrittura on public.eventi    for all to authenticated using (public.mio_ruolo() in ('admin', 'ufficio')) with check (public.mio_ruolo() in ('admin', 'ufficio'));
create policy scrittura on public.materiali for all to authenticated using (public.mio_ruolo() in ('admin', 'ufficio')) with check (public.mio_ruolo() in ('admin', 'ufficio'));

-- Profili: ognuno vede il proprio, l'admin vede e modifica tutti
create policy lettura  on public.profili for select to authenticated using (id = auth.uid() or public.mio_ruolo() = 'admin');
create policy modifica on public.profili for update to authenticated using (public.mio_ruolo() = 'admin') with check (public.mio_ruolo() = 'admin');
revoke insert, delete on public.profili from authenticated;

-- ---------- funzioni usate dall'app ----------

-- Tutto ciò che serve alla Lavagna per una settimana, in una sola richiesta (veloce anche con poco segnale).
create or replace function public.lavagna(giorno date) returns jsonb
language sql stable set search_path = public as $$
  with s as (select (giorno - (extract(isodow from giorno)::int - 1)) as lun)
  select jsonb_build_object(
    'lunedi', s.lun,
    'sabato', s.lun + 5,
    'cantieri', coalesce((select jsonb_agg(to_jsonb(c) order by lower(c.nome)) from cantieri c where c.attivo), '[]'),
    'persone',  coalesce((select jsonb_agg(to_jsonb(p) order by lower(p.nome)) from persone p), '[]'),
    'blocchi',  coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('persone',
                    coalesce((select jsonb_agg(bp.persona_id) from blocco_persone bp where bp.blocco_id = b.id), '[]'))
                  order by b.data_inizio, b.id)
                from blocchi b where b.data_inizio <= s.lun + 5 and b.data_fine >= s.lun), '[]'),
    'eventi',   coalesce((select jsonb_agg(to_jsonb(e) order by e.data, e.id) from eventi e where e.data between s.lun and s.lun + 5), '[]'),
    -- materiali in scadenza nella settimana + quelli in ritardo o senza data non ancora in cantiere
    'materiali', coalesce((select jsonb_agg(to_jsonb(m) order by m.entro nulls last, m.id) from materiali m
                  where m.entro between s.lun and s.lun + 5 or (m.stato <> 'in_cantiere' and (m.entro < s.lun or m.entro is null))), '[]'),
    'chiusure', coalesce((select jsonb_agg(to_jsonb(c) order by c.data_inizio) from chiusure c where c.data_inizio <= s.lun + 5 and c.data_fine >= s.lun), '[]')
  ) from s
$$;

-- Salva un blocco con le persone assegnate in un'unica operazione.
-- Admin: tutto. Ufficio tecnico: solo lavorazioni e note di blocchi esistenti.
create or replace function public.salva_blocco(dati jsonb) returns bigint
language plpgsql set search_path = public as $$
declare
  bid bigint := nullif(dati->>'id', '')::bigint;
  r text := public.mio_ruolo();
  lav text[] := coalesce(array(select btrim(x) from jsonb_array_elements_text(coalesce(dati->'lavorazioni', '[]')) x where btrim(x) <> ''), '{}');
begin
  if r = 'admin' then
    if (dati->>'data_fine')::date < (dati->>'data_inizio')::date then
      raise exception 'La data di fine è precedente alla data di inizio';
    end if;
    if bid is null then
      insert into blocchi (cantiere_id, data_inizio, data_fine, lavorazioni, note)
      values ((dati->>'cantiere_id')::bigint, (dati->>'data_inizio')::date, (dati->>'data_fine')::date, lav, coalesce(dati->>'note', ''))
      returning id into bid;
    else
      update blocchi set cantiere_id = (dati->>'cantiere_id')::bigint, data_inizio = (dati->>'data_inizio')::date,
             data_fine = (dati->>'data_fine')::date, lavorazioni = lav, note = coalesce(dati->>'note', '')
      where id = bid;
      if not found then raise exception 'Blocco non trovato'; end if;
    end if;
    delete from blocco_persone where blocco_id = bid;
    insert into blocco_persone (blocco_id, persona_id)
      select distinct bid, x::bigint from jsonb_array_elements_text(coalesce(dati->'persone', '[]')) x;
  elsif r = 'ufficio' then
    if bid is null then raise exception 'Solo l''amministratore può creare blocchi di lavoro'; end if;
    update blocchi set lavorazioni = lav, note = coalesce(dati->>'note', '') where id = bid;
    if not found then raise exception 'Blocco non trovato'; end if;
  else
    raise exception 'Non hai i permessi per modificare i blocchi';
  end if;
  return bid;
end $$;

revoke execute on function public.lavagna(date), public.salva_blocco(jsonb) from anon, public;
grant execute on function public.lavagna(date), public.salva_blocco(jsonb), public.mio_ruolo() to authenticated;
