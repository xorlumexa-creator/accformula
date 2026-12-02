-- Feedback page: each user can write and read their own feedback
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  category text not null default 'idea' check (category in ('bug','idea','praise','question','other')),
  rating smallint check (rating between 1 and 5),
  message text not null check (char_length(message) between 3 and 4000),
  page text,
  created_at timestamptz not null default now()
);
create index if not exists feedback_user_id_idx on public.feedback (user_id, created_at desc);
alter table public.feedback enable row level security;
create policy "Users can send own feedback" on public.feedback for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can view own feedback" on public.feedback for select to authenticated using (auth.uid() = user_id);

-- Private bucket for files, images and voice notes attached in the new-project chat.
-- Each user can only touch files inside their own folder (<user id>/...).
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-attachments', 'project-attachments', false, 26214400)
on conflict (id) do nothing;

create policy "Users add own project attachments" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users read own project attachments" on storage.objects for select to authenticated
  using (bucket_id = 'project-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own project attachments" on storage.objects for delete to authenticated
  using (bucket_id = 'project-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
