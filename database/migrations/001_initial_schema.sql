-- NeuroSpark production-oriented schema foundation. Never load real patient data into this demo.
create extension if not exists pgcrypto;

create type public.appointment_status as enum ('pending', 'confirmed', 'cancelled', 'completed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale text not null default 'en-IN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'professional')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create function public.has_role(requested_role text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = requested_role);
$$;

create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  specialty text not null,
  qualifications text,
  languages text[] not null default '{}',
  fee_minor integer not null check (fee_minor >= 0),
  currency text not null default 'INR',
  verification_status text not null default 'pending' check (verification_status in ('pending', 'verified', 'rejected', 'demo')),
  is_listed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.professional_availability (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Asia/Kolkata',
  is_available boolean not null default true,
  check (ends_at > starts_at),
  unique (professional_id, starts_at)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module text not null check (module in ('autism', 'dyslexia', 'general')),
  consent_recorded_at timestamptz not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'paused', 'completed', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('assistant', 'user')),
  content text not null check (char_length(content) <= 4000),
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  summary jsonb not null,
  generated_at timestamptz not null default now()
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  professional_id uuid not null references public.professionals(id),
  availability_id uuid not null references public.professional_availability(id),
  consultation_type text not null check (consultation_type in ('video', 'audio', 'messaging')),
  status public.appointment_status not null default 'pending',
  amount_minor integer not null check (amount_minor >= 0),
  currency text not null default 'INR',
  created_at timestamptz not null default now(),
  unique (availability_id)
);

create table public.payment_references (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique references public.appointments(id) on delete cascade,
  provider text not null check (provider in ('razorpay')),
  provider_order_id text unique,
  provider_payment_id text unique,
  status text not null check (status in ('created', 'verified', 'failed', 'refunded')),
  amount_minor integer not null check (amount_minor >= 0),
  currency text not null default 'INR',
  created_at timestamptz not null default now()
);

create table public.consultation_messages (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) <= 4000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.professionals enable row level security;
alter table public.professional_availability enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.reports enable row level security;
alter table public.appointments enable row level security;
alter table public.payment_references enable row level security;
alter table public.consultation_messages enable row level security;

create policy "Users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users cannot read role assignments" on public.user_roles for select using (auth.uid() = user_id and public.has_role('admin'));
create policy "Listed verified professionals are visible" on public.professionals for select using (is_listed and verification_status = 'verified' or public.has_role('admin') or owner_user_id = auth.uid());
create policy "Admins manage professionals" on public.professionals for all using (public.has_role('admin')) with check (public.has_role('admin'));
create policy "Public availability for listed professionals" on public.professional_availability for select using (is_available and exists (select 1 from public.professionals p where p.id = professional_id and p.is_listed and p.verification_status = 'verified'));
create policy "Owners and admins manage availability" on public.professional_availability for all using (public.has_role('admin') or exists (select 1 from public.professionals p where p.id = professional_id and p.owner_user_id = auth.uid())) with check (public.has_role('admin') or exists (select 1 from public.professionals p where p.id = professional_id and p.owner_user_id = auth.uid()));
create policy "Users manage own conversations" on public.conversations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own conversation messages" on public.conversation_messages for all using (auth.uid() = user_id and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid())) with check (auth.uid() = user_id and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy "Users read own reports" on public.reports for select using (auth.uid() = user_id);
create policy "Users create own reports" on public.reports for insert with check (auth.uid() = user_id and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy "Users and assigned professionals read appointments" on public.appointments for select using (auth.uid() = user_id or exists (select 1 from public.professionals p where p.id = professional_id and p.owner_user_id = auth.uid()) or public.has_role('admin'));
create policy "Users create own pending appointments" on public.appointments for insert with check (auth.uid() = user_id and status = 'pending');
create policy "Users cancel own pending appointments" on public.appointments for update using (auth.uid() = user_id and status = 'pending') with check (auth.uid() = user_id and status in ('pending', 'cancelled'));
create policy "Admins update appointment status" on public.appointments for update using (public.has_role('admin')) with check (public.has_role('admin'));
create policy "Payment references visible to appointment owner and admins" on public.payment_references for select using (public.has_role('admin') or exists (select 1 from public.appointments a where a.id = appointment_id and a.user_id = auth.uid()));
create policy "Consultation participants read messages" on public.consultation_messages for select using (exists (select 1 from public.appointments a left join public.professionals p on p.id = a.professional_id where a.id = appointment_id and (a.user_id = auth.uid() or p.owner_user_id = auth.uid())) or public.has_role('admin'));
create policy "Participants send consultation messages" on public.consultation_messages for insert with check (sender_user_id = auth.uid() and exists (select 1 from public.appointments a left join public.professionals p on p.id = a.professional_id where a.id = appointment_id and (a.user_id = auth.uid() or p.owner_user_id = auth.uid())));

-- In production, add server-controlled status transitions, payment-webhook signature checks,
-- retention/deletion jobs, minor/guardian consent evidence, and professional credential review.