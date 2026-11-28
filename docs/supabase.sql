-- RetroVM hesap sunucusu şeması (Supabase → SQL Editor'da bir kez çalıştırın)
-- Her tabloda satır düzeyi güvenlik (RLS) açıktır: herkes yalnızca kendi verisini yazar.

-- Profil: ad, profil resmi, isteğe bağlı GitHub kullanıcı adı (mağazada "eklentilerim" için)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  avatar_url text check (avatar_url is null or avatar_url like 'https://%'),
  github text check (github is null or github ~ '^[A-Za-z0-9-]{1,39}$'),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiller herkese açık okunur" on public.profiles for select using (true);
create policy "kendi profilini ekle" on public.profiles for insert with check (auth.uid() = id);
create policy "kendi profilini güncelle" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Ayar eşitleme: kullanıcı başına tek satır (tercihler + VM ayarları; diskler ve parolalar yok)
create table if not exists public.retrovm_sync (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  constraint retrovm_sync_boyut check (pg_column_size(data) < 512000)
);
alter table public.retrovm_sync enable row level security;
create policy "yalnızca kendi eşitlemesi" on public.retrovm_sync for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Eklenti mağazası: kullanıcı başına eklenti başına bir puan + yorum
create table if not exists public.plugin_ratings (
  plugin_id text not null check (plugin_id ~ '^[a-z0-9][a-z0-9.-]{2,63}$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  primary key (plugin_id, user_id)
);
alter table public.plugin_ratings enable row level security;
create policy "puanlar herkese açık okunur" on public.plugin_ratings for select using (true);
create policy "kendi puanını ekle" on public.plugin_ratings for insert with check (auth.uid() = user_id);
create policy "kendi puanını güncelle" on public.plugin_ratings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "kendi puanını sil" on public.plugin_ratings for delete using (auth.uid() = user_id);
