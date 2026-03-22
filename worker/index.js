/**
 * VAULT — Cloudflare Worker (R2 Upload Proxy)
 *
 * This worker runs on Cloudflare's free tier and acts as a secure
 * middleman between your frontend and R2 storage. Your R2 credentials
 * never touch the browser.
 *
 * Deploy steps are in README.md
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const corsHeaders = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    }

    // Handle preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders })
    }

    try {
      // ── POST /upload  →  upload a file to R2 ──────────────────────────
      if (request.method === 'POST' && url.pathname === '/upload') {
        const formData = await request.formData()
        const file = formData.get('file')
        if (!file) return json({ error: 'No file provided' }, 400, corsHeaders)

        const ext = file.name.split('.').pop()
        const key = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`

        await env.VAULT_BUCKET.put(key, file.stream(), {
          httpMetadata: { contentType: file.type },
        })

        const publicUrl = `${env.R2_PUBLIC_URL}/${key}`
        return json({ key, publicUrl }, 200, corsHeaders)
      }

      // ── DELETE /delete?key=xxx  →  remove a file from R2 ─────────────
      if (request.method === 'DELETE' && url.pathname === '/delete') {
        const key = url.searchParams.get('key')
        if (!key) return json({ error: 'No key provided' }, 400, corsHeaders)
        await env.VAULT_BUCKET.delete(key)
        return json({ deleted: key }, 200, corsHeaders)
      }

      return json({ error: 'Not found' }, 404, corsHeaders)
    } catch (e) {
      return json({ error: e.message }, 500, corsHeaders)
    }
  },
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}
