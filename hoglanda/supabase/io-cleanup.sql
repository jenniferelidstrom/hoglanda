-- ============================================================
-- Höglanda – Disk IO-rensning och index
-- ============================================================
-- Kör detta i Supabase SQL Editor NÄR databasen svarar igen
-- (efter att du startat om projektet eller väntat tills appen laddar).
-- Kör ett avsnitt i taget. Avsnitt 1 är bara läsning (visar problemet).
-- ============================================================


-- 1) DIAGNOS – visar var IO:t kommer ifrån (ändrar ingenting) ----------------

-- 1a) Hur stor är varje app_data-klump? (den översta är troligen boven)
select key,
       pg_size_pretty(length(value::text)::bigint) as storlek,
       length(value::text)                          as bytes
from public.app_data
order by length(value::text) desc;

-- 1b) Tabellstorlek + "döda rader" (bloat). Hög dead_tup = mycket vacuum-IO.
select relname                                   as tabell,
       n_live_tup                                as rader,
       n_dead_tup                                as doda_rader,
       pg_size_pretty(pg_total_relation_size(relid)) as total_storlek
from pg_stat_user_tables
order by pg_total_relation_size(relid) desc;


-- 2) RENSA UPPBLÅSNINGEN ------------------------------------------------------
-- app_data skrivs om hela tiden (hela schemat sparas vid varje bock), vilket
-- lämnar massor av döda rader som vacuum sliter disk på. VACUUM FULL skriver
-- om tabellen kompakt och frigör utrymmet. Går på sekunder (få rader), men
-- låser tabellen helt korta stunden – kör när ingen aktivt ändrar i appen.

vacuum (full, analyze) public.app_data;

-- Logg-tabellerna med (frigör ev. bloat där också – ofarligt):
vacuum (analyze) public.stro_log;
vacuum (analyze) public.ho_log;
vacuum (analyze) public.dagbok;


-- 3) INDEX – så att läsningar slutar skanna hela tabeller ---------------------
-- Appen filtrerar loggar på datum och häst. Utan index läses hela tabellen
-- vid varje öppning; med index läses bara det som behövs = mindre IO när
-- tabellerna växer. "if not exists" gör det ofarligt att köra om.

create index if not exists idx_stro_log_date        on public.stro_log (date);
create index if not exists idx_stro_log_horse_date   on public.stro_log (horse, date);
create index if not exists idx_ho_log_date           on public.ho_log (date);
create index if not exists idx_ho_log_horse_date     on public.ho_log (horse, date);
create index if not exists idx_dagbok_date           on public.dagbok (date);
create index if not exists idx_dagbok_horse_date     on public.dagbok (horse, date);
create index if not exists idx_user_horses_user      on public.user_horses (user_id);


-- 4) KOLLA EFTERÅT (valfritt) -------------------------------------------------
-- Kör 1a och 1b igen: doda_rader ska nu vara nära 0 och total_storlek mindre.
