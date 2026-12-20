-- Gym cloud backup (2026-12-20) -- one row per user holding their strength sessions, routines,
-- weekly plan and the list of things they deleted, so a workout logged on one device shows up on the
-- next and survives clearing the browser.
-- Same one-time manual step as every earlier migration: the app only holds the publishable/anon key,
-- which cannot run DDL. Run this once, by hand, in the Supabase SQL Editor (SQL Editor -> paste -> Run).
--
-- SAFE TO RUN EVEN IF ALREADY APPLIED: every statement is guarded.
-- UNTIL THIS IS RUN: the app keeps working exactly as before (gym data stays on the device) and the
-- Gym card shows a plain note that cloud backup is not set up yet. Nothing is lost or faked.

create table if not exists public.gym_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sessions jsonb not null default '[]'::jsonb,
  routines jsonb not null default '[]'::jsonb,
  plan jsonb not null default '[]'::jsonb,
  plan_at timestamptz,
  tombs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.gym_state enable row level security;

drop policy if exists "gym_state_select_own" on public.gym_state;
drop policy if exists "gym_state_insert_own" on public.gym_state;
drop policy if exists "gym_state_update_own" on public.gym_state;
drop policy if exists "gym_state_delete_own" on public.gym_state;
create policy "gym_state_select_own" on public.gym_state for select using (auth.uid() = user_id);
create policy "gym_state_insert_own" on public.gym_state for insert with check (auth.uid() = user_id);
create policy "gym_state_update_own" on public.gym_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "gym_state_delete_own" on public.gym_state for delete using (auth.uid() = user_id);

-- Row level security only filters rows: the signed-in role also needs plain table privileges (found when the live app got HTTP 403).
grant select, insert, update, delete on public.gym_state to authenticated;
grant all on public.gym_state to service_role;
