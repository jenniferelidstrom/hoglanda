// Supabase Edge Function: publicera-aktivitet
// Anropas från appen (admin) när veckans aktiviteter ska publiceras. Skickar en
// push till medryttarna för de valda hästarna (koppling i tabellen user_horses).
//
// Deploy: Verify JWT = PÅ (appen skickar användarens token). Funktionen
// kontrollerar själv att anroparen har role='admin' i profiles.
// Secrets som måste finnas: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// (SUPABASE_URL, SUPABASE_ANON_KEY och SUPABASE_SERVICE_ROLE_KEY finns automatiskt.)

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:info@hoglanda.se'
webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

const admin = createClient(SUPABASE_URL, SERVICE_KEY)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    // 1) Kontrollera att anroparen är inloggad OCH admin.
    const authHeader = req.headers.get('Authorization') ?? ''
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return json({ error: 'ej inloggad' }, 401)
    const { data: prof } = await admin.from('profiles').select('role').eq('id', user.id).single()
    if (!prof || prof.role !== 'admin') return json({ error: 'kräver admin' }, 403)

    // 2) Läs valda hästar.
    const body = await req.json().catch(() => ({}))
    const horses: string[] = Array.isArray(body.horses)
      ? body.horses.filter((h: unknown) => typeof h === 'string' && h)
      : []
    if (horses.length === 0) return json({ error: 'inga hästar valda' }, 400)

    // 3) Häst -> medryttare (user_horses). Samla varje användares valda hästar.
    const { data: uh } = await admin.from('user_horses').select('user_id, horse').in('horse', horses)
    const perUser = new Map<string, Set<string>>()
    for (const row of uh ?? []) {
      if (!row.horse) continue
      if (!perUser.has(row.user_id)) perUser.set(row.user_id, new Set())
      perUser.get(row.user_id)!.add(row.horse)
    }
    if (perUser.size === 0) return json({ ok: true, sent: 0, note: 'inga medryttare för valda hästar' })

    // 4) Hämta prenumerationer för berörda användare.
    const userIds = [...perUser.keys()]
    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('user_id, endpoint, p256dh, auth')
      .in('user_id', userIds)
    if (!subs || subs.length === 0) return json({ ok: true, sent: 0, note: 'inga prenumerationer' })

    // 5) Skicka en personlig push per enhet (namnger just den användarens hästar).
    let sent = 0
    await Promise.all(subs.map(async (s) => {
      const hs = [...(perUser.get(s.user_id) ?? [])]
      if (hs.length === 0) return
      const list = hs.sort((a, b) => a.localeCompare(b, 'sv')).join(', ')
      const notif = JSON.stringify({
        title: 'Nya aktiviteter 🐎',
        body: `Veckans aktiviteter är publicerade för: ${list}`,
        url: '/',
        tag: 'aktivitet-publicerad',
      })
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, notif)
        sent++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        }
      }
    }))
    return json({ ok: true, sent, horses })
  } catch (e: any) {
    return json({ error: String(e?.message ?? e) }, 500)
  }
})

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { headers: { ...cors, 'Content-Type': 'application/json' }, status })
}
