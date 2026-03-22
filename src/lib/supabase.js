import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Your Cloudflare Worker URL — set after deploying the worker
// e.g. https://vault-worker.YOUR_SUBDOMAIN.workers.dev
const WORKER_URL = import.meta.env.VITE_WORKER_URL

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

/* ─────────────────────────────────────────────────────────────────────────
   SUPABASE SETUP — run this SQL once in Supabase SQL Editor:
   https://supabase.com → your project → SQL Editor → New query

   create table public.files (
     id uuid default gen_random_uuid() primary key,
     name text not null,
     type text not null check (type in ('video','photo','audio')),
     purpose text not null,
     date date not null,
     size_kb bigint not null default 0,
     storage_path text not null,
     public_url text not null,
     created_at timestamptz default now()
   );

   alter table public.files enable row level security;
   create policy "public access" on public.files for all using (true) with check (true);

   NOTE: No storage bucket needed in Supabase — files go to Cloudflare R2.
───────────────────────────────────────────────────────────────────────── */

export async function fetchFiles() {
  const { data, error } = await supabase
    .from('files')
    .select('*')
    .order('date', { ascending: false })
  if (error) throw error
  return data
}

export async function uploadFile({ file, name, purpose, date }) {
  // 1. Upload file to Cloudflare R2 via the Worker
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${WORKER_URL}/upload`, { method: 'POST', body: formData })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error || 'Upload to R2 failed')
  }
  const { key, publicUrl } = await res.json()

  // 2. Save metadata to Supabase (for realtime sync + search)
  const ext = file.name.split('.').pop()
  const type = detectType(file.name)
  const sizeKb = Math.round(file.size / 1024)

  const { data, error: dbError } = await supabase
    .from('files')
    .insert({
      name: name + '.' + ext,
      type,
      purpose,
      date,
      size_kb: sizeKb,
      storage_path: key,
      public_url: publicUrl,
    })
    .select()
    .single()
  if (dbError) throw dbError
  return data
}

export async function deleteFile(file) {
  // 1. Delete from R2 via Worker
  await fetch(`${WORKER_URL}/delete?key=${encodeURIComponent(file.storage_path)}`, {
    method: 'DELETE',
  })
  // 2. Delete metadata from Supabase
  const { error } = await supabase.from('files').delete().eq('id', file.id)
  if (error) throw error
}

export function subscribeToFiles(callback) {
  return supabase
    .channel('files-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'files' }, callback)
    .subscribe()
}

function detectType(name) {
  const ext = name.split('.').pop().toLowerCase()
  if (['mp4','mov','avi','mkv','webm','m4v'].includes(ext)) return 'video'
  if (['jpg','jpeg','png','gif','webp','heic','svg','tiff','bmp'].includes(ext)) return 'photo'
  return 'audio'
}
