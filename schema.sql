-- ═══════════════════════════════════════════════════════════
--  ACCelerate'26 — Supabase Database Schema
--  Run this in: Supabase Dashboard → SQL Editor
-- ═══════════════════════════════════════════════════════════

-- 1. PARTICIPANTS TABLE
create table if not exists participants (
  id           text primary key,           -- e.g. ACC26-123456
  name         text not null,
  email        text not null unique,
  roll_no      text,
  department   text,
  event_team   text,
  phone        text,
  status       text default 'registered'   -- registered | checked_in | checked_out
                   check (status in ('registered','checked_in','checked_out')),
  created_at   timestamptz default now()
);

-- 2. ATTENDANCE TABLE
create table if not exists attendance (
  id             bigint generated always as identity primary key,
  participant_id text not null references participants(id) on delete cascade,
  day            int  not null check (day in (1,2,3)),
  date           date not null,
  check_in       text,                     -- "HH:MM"
  check_out      text,                     -- "HH:MM" (null until checked out)
  created_at     timestamptz default now(),
  unique (participant_id, day, date)       -- one record per participant per day
);

-- 3. INDEXES for fast lookups
create index if not exists idx_att_participant on attendance(participant_id);
create index if not exists idx_att_date        on attendance(date);
create index if not exists idx_att_day         on attendance(day);
create index if not exists idx_part_email      on participants(email);

-- ═══════════════════════════════════════════════════════════
--  ROW LEVEL SECURITY (RLS)
--  The frontend uses the anon key and reads its own data.
--  The backend uses the service_role key (bypasses RLS).
-- ═══════════════════════════════════════════════════════════

alter table participants enable row level security;
alter table attendance   enable row level security;

-- Allow anon reads (needed for frontend Supabase direct queries)
create policy "allow_anon_read_participants"
  on participants for select using (true);

create policy "allow_anon_read_attendance"
  on attendance for select using (true);

-- Allow anon inserts/updates (frontend does these directly via Supabase JS)
create policy "allow_anon_insert_participants"
  on participants for insert with check (true);

create policy "allow_anon_update_participants"
  on participants for update using (true);

create policy "allow_anon_insert_attendance"
  on attendance for insert with check (true);

create policy "allow_anon_update_attendance"
  on attendance for update using (true);

-- ═══════════════════════════════════════════════════════════
--  OPTIONAL: Seed test data (remove before production)
-- ═══════════════════════════════════════════════════════════
-- insert into participants (id, name, email, roll_no, department, event_team, status)
-- values
--   ('ACC26-TEST01', 'Arjun Sharma',  'arjun@test.com',  'CS22001', 'Computer Science', 'Hackathon – Team Nova',  'registered'),
--   ('ACC26-TEST02', 'Priya Kapoor', 'priya@test.com',  'EC22045', 'Electronics',       'Roborace – Team Blaze', 'registered'),
--   ('ACC26-TEST03', 'Rahul Dev',    'rahul@test.com',  'ME21090', 'Mechanical',         'Design Sprint',         'registered');
