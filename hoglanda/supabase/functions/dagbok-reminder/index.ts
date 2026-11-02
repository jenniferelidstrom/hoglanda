// Supabase Edge Function: dagbok-reminder
// Körs av ett schemalagt jobb (pg_cron) och påminner medryttare kl 22 (svensk tid)
// om deras häst saknar dagboksanteckning för dagen.
//
// Logik: hitta alla hästar i user_horses som INTE har någon rad i dagbok med
// dagens datum. Skicka en push till varje medryttare med de hästar som saknas.
//
// Deploy: Verify JWT = AV (anropas av pg_cron utan användartoken).
// Secrets som måste finnas: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
// (SUPABASE_URL och SUPABASE_SERVICE_ROLE_KEY finns automatiskt.)
// Valfritt: CRON_SECRET – sätts den måste anroparen skicka headern x-cron-secret.

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:info@hoglanda.se'
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? ''

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

Deno.serve(async (req) => {
  try {
    // Valfri delad hemlighet så inte vem som helst kan trigga påminnelsen.
    if (CRON_SECRET && req.headers.get('x-cron-secret') !== CRON_SECRET) {
      return json({ error: 'fel hemlighet' }, 401)
    }

    // Kör bara kl 22 svensk tid. pg_cron schemaläggs i UTC (20:00 + 21:00) så att
    // ett av anropen alltid träffar kl 22 oavsett sommar-/vintertid – detta släpper
    // bara igenom det rätta.
    const now = new Date()
    const hour = Number(
      new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', hour12: false }).format(now),
    )
    // ?force=1 hoppar över tidskontrollen – för att testa funktionen när som helst.
    const force = new URL(req.url).searchParams.get('force') === '1'
    if (!force && hour !== 22) return json({ skipped: 'inte kl 22 svensk tid', hour })

    // Dagens datum i svensk tid, format YYYY-MM-DD (sv-SE ger just det).
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now)

    // Hästar som redan har en anteckning idag.
    const { data: entries } = await supabase.from('dagbok').select('horse').eq('date', today)
    const logged = new Set((entries ?? []).map((e) => e.horse))

    // Medryttare -> hästar.
    const { data: uh } = await supabase.from('user_horses').select('user_id, horse')
    if (!uh || uh.length === 0) return json({ skipped: 'inga medryttare' })

    // Samla saknade hästar per användare.
    const perUser = new Map<string, Set<string>>()
    for (const row of uh) {
      if (!row.horse || logged.has(row.horse)) continue
      if (!perUser.has(row.user_id)) perUser.set(row.user_id, new Set())
      perUser.get(row.user_id)!.add(row.horse)
    }
    if (perUser.size === 0) return json({ ok: true, sent: 0, note: 'allt loggat' })

    // Hämta prenumerationer för berörda användare.
    const userIds = [...perUser.keys()]
    const { data: subs } = await supabase
      .from('push_subscriptions')
      .select('user_id, endpoint, p256dh, auth')
      .in('user_id', userIds)
    if (!subs || subs.length === 0) return json({ skipped: 'inga prenumerationer' })

    let sent = 0
    await Promise.all(subs.map(async (s) => {
      const horses = [...(perUser.get(s.user_id) ?? [])]
      if (horses.length === 0) return
      const list = horses.sort((a, b) => a.localeCompare(b, 'sv')).join(', ')
      const notif = JSON.stringify({
        title: 'Glöm inte dagboken 🐴',
        body: `Inget är inlagt idag för: ${list}`,
        url: '/',
        tag: 'dagbok-paminnelse',
      })
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          notif,
        )
        sent++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) {
          await supabase.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        }
      }
    }))
    return json({ ok: true, sent, date: today })
  } catch (e: any) {
    return json({ error: String(e?.message ?? e) })
  }
})

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' }, status })
}
