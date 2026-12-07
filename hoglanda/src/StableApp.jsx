import React, { useState, useEffect, useRef } from 'react'
import { supabase } from '@/integrations/supabase/client'
import inbetningshagarSkiss from '@/assets/inbetningshagar-skiss.png'
import hagarSkiss from '@/assets/hagar-skiss.png'
import { isIOS, isStandalone, getPushState, enablePush, disablePush } from './push.js'
import hoglandaLogo from '@/assets/logo-light.svg'

const C = {
  forest:'#2d4a2d', moss:'#4a6741', sage:'#7a9970',
  straw:'#c8a96e', cream:'#f7f2e8', parchment:'#ede6d3',
  earth:'#8b6347', bark:'#3d2b1a', gold:'#c49a2a', muted:'#9a8a6a',
}

const r2 = (n) => Math.round((Number(n)||0) * 100) / 100
// Hämtar ALLA rader i omgångar. Supabase/PostgREST returnerar som standard max
// 1000 rader per anrop, så utan paginering tappas äldre rader tyst när en tabell
// växer förbi 1000 rader. buildQuery(from, to) ska returnera en query med .range(from, to).
async function fetchAllRows(buildQuery, pageSize = 1000) {
  let all = []
  let from = 0
  for (let guard = 0; guard < 1000; guard++) {
    const { data, error } = await buildQuery(from, from + pageSize - 1)
    if (error || !data || data.length === 0) break
    all = all.concat(data)
    if (data.length < pageSize) break
    from += pageSize
  }
  return all
}
function mergeById(prev, incoming) {
  const m = new Map(prev.map(x => [x.id, x]))
  incoming.forEach(x => m.set(x.id, x))
  return Array.from(m.values())
}
const PASS = ['Utsläpp','Lunchfodring','Gå med Stella','Lägga in middag','Göra ny middag','Insläpp','Kvällsfodring']
const PASS_ICONS = ['🌅','🥕','🚶','🍽️','🔄','🏠','🌙']
const ADMIN_ONLY_PASS = ['Gå med Stella','Lägga in middag','Göra ny middag']
const PASS_SUMMER = ['Utsläpp','Lunchfodring','Gå med Stella','Flytta hästarna till grus','Lägga in och göra ny mat','Insläpp_sommar']
const PASS_SUMMER_ICONS = ['🌅','🥕','🚶','🪨','🍽️','🏠']
const ADMIN_ONLY_PASS_SUMMER = ['Gå med Stella','Flytta hästarna till grus','Lägga in och göra ny mat']
const PASS_SUMMER_LABELS = { 'Insläpp_sommar':'Insläpp' }
const PASS_AUTUMN = ['Utsläpp','Lunchfodring','Gå med Stella','Ge/Lägga in middag','Lägga in kväll','Insläpp','Kvällsfodring']
const PASS_AUTUMN_ICONS = ['🌅','🥕','🚶','🍽️','🌆','🏠','🌙']
const ADMIN_ONLY_PASS_AUTUMN = ['Gå med Stella','Lägga in kväll']
const PASS_AUTUMN_LABELS = { 'Gå med Stella':'Stella' }
const SCHEMA_SEASONS = {
  vinter: { label:'Vinter ❄️', pass: PASS,        icons: PASS_ICONS,        adminOnly: ADMIN_ONLY_PASS,        labels: {},                 timePass:'Insläpp',        timeKey:'Insläpp_tid' },
  höst:   { label:'Höst 🍂',   pass: PASS_AUTUMN, icons: PASS_AUTUMN_ICONS, adminOnly: ADMIN_ONLY_PASS_AUTUMN, labels: PASS_AUTUMN_LABELS, timePass:'Insläpp',        timeKey:'Insläpp_tid' },
  sommar: { label:'Sommar ☀️', pass: PASS_SUMMER, icons: PASS_SUMMER_ICONS, adminOnly: ADMIN_ONLY_PASS_SUMMER, labels: PASS_SUMMER_LABELS, timePass:'Insläpp_sommar', timeKey:'Insläpp_sommar_tid' },
}
const DAGAR = ['Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag','Söndag']
const DAGAR_SHORT = ['Mån','Tis','Ons','Tor','Fre','Lör','Sön']
const PERSONER = ['Lars','Agneta','Jennifer','Linnea']
const TODAY_DATE = stockholmDateStr()
const TODAY = ['Söndag','Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag'][weekdayIndexFromDateStr(TODAY_DATE)]
const FODER_MEALS = ['Morgon','Lunch','Middag','Kväll']
const FODER_COLS = ['ho','kraft','mash','ovrigt']
const FODER_COL_LABELS = ['Hö','Kraft','Mash/Blötlagd','Övrig info']
const MONTHS_SV = ['Januari','Februari','Mars','April','Maj','Juni','Juli','Augusti','September','Oktober','November','December']
const MONTHS_SHORT = ['jan','feb','mar','apr','maj','jun','jul','aug','sep','okt','nov','dec']

const HO_AMOUNTS = []
for (let kg = 0.25; kg <= 30; kg += 0.25) HO_AMOUNTS.push(Math.round(kg * 100) / 100)

const PADDOCK_SLOTS = []
for (let h = 7; h < 22; h++) {
  ['00','30'].forEach(m => {
    const start = String(h).padStart(2,'0') + ':' + m
    const [eh, em] = m === '00' ? [h,'30'] : [h+1,'00']
    PADDOCK_SLOTS.push(start + '-' + String(eh).padStart(2,'0') + ':' + String(em).padStart(2,'0'))
  })
}

const INBETNING_SLOTS = []
for (let h = 7; h < 20; h++) {
  ['00','30'].forEach(m => {
    const start = String(h).padStart(2,'0') + ':' + m
    const [eh, em] = m === '00' ? [h,'30'] : [h+1,'00']
    INBETNING_SLOTS.push(start + '-' + String(eh).padStart(2,'0') + ':' + String(em).padStart(2,'0'))
  })
}
const INBETNING_HAGAR = [1, 2, 3, 4]

const INITIAL_HORSES = [
  { name:'Calle',   riders:['Linnea','Jennifer'] },
  { name:'Celma',   riders:[] },
  { name:'Charina', riders:['Linnea'] },
  { name:'Hippo',   riders:['Linnea'] },
  { name:'Storm',   riders:['Linnea','Märtha','Alva/Agnes'] },
  { name:'Skye',    riders:['Linnea','Sofie','Frida','Cornelia'] },
  { name:'Joker',   riders:['Linnea','Julia'] },
  { name:'Maggan',  riders:['Linnea','Mollie','Sigrid','Freja'] },
  { name:'Lova',    riders:['Jennifer','Lova','Linnea'] },
  { name:'Selma',   riders:[] },
  { name:'Spot',    riders:[] },
  { name:'Spotty',  riders:[] },
]
const ACTIVITY_HORSE_ORDER = ['Hippo','Charina','Calle','Joker','Skye','Maggan','Dazzler','Storm','Mini','Sune','Lova','Celma','Fafnir','Selma','Spotty']
// Per-konto: hästar som ska ligga överst i aktivitetsvyn (påverkar bara det kontot).
const ACTIVITY_TOP_BY_EMAIL = { 'jenniferelidstrom@gmail.com': ['Sune','Lova'] }

function useIsMobile() {
  const [mobile, setMobile] = useState(window.innerWidth < 640)
  useEffect(() => {
    const fn = () => setMobile(window.innerWidth < 640)
    window.addEventListener('resize', fn); return () => window.removeEventListener('resize', fn)
  }, [])
  return mobile
}
function stockholmNowParts() {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Stockholm',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date())
  const pick = type => parts.find(p => p.type === type)?.value || '00'
  return { year: +pick('year'), month: +pick('month'), day: +pick('day'), hour: +pick('hour'), minute: +pick('minute'), second: +pick('second') }
}
function stockholmDateStr() {
  const p = stockholmNowParts()
  return p.year + '-' + String(p.month).padStart(2,'0') + '-' + String(p.day).padStart(2,'0')
}
function stockholmNowDate() {
  const p = stockholmNowParts()
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
}
function weekdayIndexFromDateStr(ds) {
  const [y, m, d] = ds.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}
function getMonday(date) {
  const d = new Date(date); const day = d.getDay()
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day)); d.setHours(0,0,0,0); return d
}
function localDateStr(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0') }
function weekKey(monday) { return localDateStr(monday) }
function weekLabel(monday) {
  const sun = new Date(monday); sun.setDate(monday.getDate() + 6)
  const fmt = d => d.getDate() + '/' + (d.getMonth()+1)
  const jan4 = new Date(monday.getFullYear(), 0, 4)
  const wk = Math.round((monday - getMonday(jan4)) / 604800000) + 1
  return { num: 'Vecka ' + wk, dates: fmt(monday) + ' – ' + fmt(sun) + ' ' + monday.getFullYear() }
}
function getDaysInMonth(year, month) {
  const days = []; const d = new Date(year, month, 1)
  while (d.getMonth() === month) { days.push(new Date(d)); d.setDate(d.getDate()+1) }
  return days
}
function monthKey(year, month) { return year + '-' + String(month+1).padStart(2,'0') }

// Håll period-nycklade blobbar små: behåll bara nycklar inom ett rullande
// fönster runt idag. Nycklar är 'YYYY-MM-DD' (vecka/dag) eller 'YYYY-MM' (månad).
// Okända nycklar behålls alltid (säkert). Minskar Disk IO: varje spar skriver
// en liten rad i stället för att skriva om hela historiken.
function periodBounds(backDays, fwdDays) {
  const base = new Date(TODAY_DATE + 'T12:00:00')
  const lo = new Date(base); lo.setDate(lo.getDate() - backDays)
  const hi = new Date(base); hi.setDate(hi.getDate() + fwdDays)
  return { lo: localDateStr(lo), hi: localDateStr(hi) }
}
function trimPeriods(obj, backDays, fwdDays) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj
  const { lo, hi } = periodBounds(backDays, fwdDays)
  const out = {}
  for (const k of Object.keys(obj)) {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(k)) { out[k] = obj[k]; continue }
    const loc = k.length === 7 ? lo.slice(0, 7) : lo
    const hic = k.length === 7 ? hi.slice(0, 7) : hi
    if (k >= loc && k <= hic) out[k] = obj[k]
  }
  return out
}
// Blobbar som växer över tid, och fönstret (dagar bak, dagar fram) de kapas till.
const TRIM_KEYS = {
  allScheds: [180, 400], allActs: [180, 400],
  allPaddock: [180, 400], allInbetning: [180, 400],
  allLastbil: [180, 400],
}
function dateKey(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0') }
function emptySchedule() {
  const s = {}; DAGAR.forEach(d => { s[d] = {}; PASS.forEach(p => { s[d][p] = [] }) }); return s
}
function defaultSchedule() {
  const s = emptySchedule()
  s['Måndag']['Utsläpp'] = ['Lars','Jennifer']
  s['Tisdag']['Utsläpp'] = ['Lars','Agneta','Linnea']
  s['Onsdag']['Utsläpp'] = ['Lars','Linnea']
  s['Torsdag']['Utsläpp'] = ['Lars','Agneta','Linnea']
  s['Fredag']['Utsläpp'] = ['Lars','Jennifer']
  s['Måndag']['Lunchfodring'] = ['Lars']
  s['Tisdag']['Lunchfodring'] = ['Agneta']
  s['Onsdag']['Lunchfodring'] = ['Linnea']
  s['Torsdag']['Lunchfodring'] = ['Agneta']
  s['Fredag']['Lunchfodring'] = ['Lars']
  s['Måndag']['Gå med Stella'] = ['Lars']
  s['Tisdag']['Gå med Stella'] = ['Agneta']
  s['Onsdag']['Gå med Stella'] = ['Linnea']
  s['Torsdag']['Gå med Stella'] = ['Agneta']
  s['Fredag']['Gå med Stella'] = ['Lars']
  DAGAR.forEach(d => { s[d]['Kvällsfodring'] = ['Agneta','Linnea'] })
  DAGAR.forEach(d => { s[d]['Insläpp_sommar'] = ['Linnea','Agneta'] })
  return s
}
function isWeekEmpty(week) {
  return DAGAR.every(d => PASS.every(p => !(week[d]?.[p]?.length)))
}
function applyDefaultsToScheds(scheds) {
  const result = { ...scheds }
  Object.keys(result).forEach(k => { if (isWeekEmpty(result[k])) result[k] = defaultSchedule() })
  return result
}
function emptyActWeek(names) {
  const w = {}
  names.forEach(name => { w[name] = {}; DAGAR.concat(['Övrigt']).forEach(d => { w[name][d] = { text:'', ansvarig:'' } }) })
  return w
}
function emptyFoder(names) {
  const f = {}
  names.forEach(name => { f[name] = {}; FODER_MEALS.forEach(m => { f[name][m] = { ho:'', kraft:'', mash:'', ovrigt:'' } }) })
  return f
}
function buildInitialRiderConfig() {
  const cfg = {}
  INITIAL_HORSES.forEach(h => { cfg[h.name] = h.riders.map(name => ({ id: Math.random().toString(36).slice(2), name, from:'', to:'' })) })
  return cfg
}
function buildInitialHorseConfig() {
  return INITIAL_HORSES.map(h => ({ id: Math.random().toString(36).slice(2), name: h.name, from:'', to:'' }))
}
function getActiveRiders(riderConfig, horseName, dateStr) {
  return (riderConfig[horseName] || []).filter(r => (!r.from || dateStr >= r.from) && (!r.to || dateStr <= r.to)).map(r => r.name)
}
function isHorseVisibleForMonth(horse, year, month) {
  // month is 0-indexed
  const monthStart = year + '-' + String(month+1).padStart(2,'0') + '-01'
  const lastDay = new Date(year, month+1, 0).getDate()
  const monthEnd = year + '-' + String(month+1).padStart(2,'0') + '-' + String(lastDay).padStart(2,'0')
  if (horse.from && horse.from > monthEnd) return false
  if (horse.to && horse.to < monthStart) return false
  return true
}
function isHorseVisibleForDate(horse, dateStr) {
  // Visible if the horse's range overlaps with the month of dateStr
  const [y, m] = dateStr.split('-').map(Number)
  return isHorseVisibleForMonth(horse, y, m - 1)
}
function getVisibleHorseNames(horseConfig, year, month) {
  return horseConfig.filter(h => isHorseVisibleForMonth(h, year, month)).map(h => h.name)
}
function getVisibleHorseNamesForDate(horseConfig, dateStr) {
  return horseConfig.filter(h => isHorseVisibleForDate(h, dateStr)).map(h => h.name)
}
function fmtKg(v) { return Number.isInteger(v) ? v + ' kg' : v + ' kg' }

function exportCSV(rows, filename) {
  const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g,'""') + '"').join(',')).join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click()
}

const MOCKNING_HORSES = ['Celma', 'Selma']
const EXPORT_PRICES = { 'Stallströ': 145, 'Stallpellets': 119, 'Hö': 7.5, 'Halm': 5.95, 'Mockning': 350 }

function fmtSv(n, decimals = 2) {
  if (n == null || isNaN(n)) return ''
  const fixed = (Math.round(n * 100) / 100).toFixed(decimals).replace(/\.?0+$/, '')
  const [int, dec] = fixed.split('.')
  const intSpaced = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return dec ? intSpaced + ',' + dec : intSpaced
}

function exportSemicolonCSV(rows, filename) {
  const csv = rows.map(r => r.map(c => c == null ? '' : String(c)).join(';')).join('\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click()
}

const inp = { width:'100%', padding:'11px 13px', borderRadius:8, border:'1.5px solid '+C.parchment, fontSize:'1rem', fontFamily:'Georgia,serif', color:C.bark, background:C.cream, outline:'none' }

function SectionTitle({ icon, title, sub }) {
  return (
    <div style={{ marginBottom:16 }}>
      <h2 style={{ fontFamily:'Georgia,serif', fontSize:'1.2rem', color:C.bark, display:'flex', alignItems:'center', gap:8, margin:0 }}>{icon} {title}</h2>
      {sub && <p style={{ color:C.muted, fontSize:'0.74rem', margin:'3px 0 0 28px' }}>{sub}</p>}
    </div>
  )
}
function WeekNav({ info, isNow, onPrev, onNext }) {
  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', background:'#fff', borderRadius:10, padding:'10px 14px', border:'1.5px solid '+C.parchment, marginBottom:14 }}>
      <button onClick={onPrev} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>‹</button>
      <div style={{ textAlign:'center' }}>
        <div style={{ fontWeight:'bold', fontSize:'0.95rem', color:C.bark, fontFamily:'Georgia,serif' }}>
          {info.num}{isNow && <span style={{ marginLeft:8, background:C.moss, color:'#fff', borderRadius:4, padding:'1px 7px', fontSize:'0.6rem', verticalAlign:'middle' }}>NU</span>}
        </div>
        <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:2 }}>{info.dates}</div>
      </div>
      <button onClick={onNext} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>›</button>
    </div>
  )
}
function MonthNavigator({ month, setMonth }) {
  function go(delta) {
    setMonth(prev => {
      let m = prev.month + delta, y = prev.year
      if (m < 0) { m = 11; y-- } else if (m > 11) { m = 0; y++ }
      return { year: y, month: m }
    })
  }
  const isCurrentMonth = month.year === new Date().getFullYear() && month.month === new Date().getMonth()
  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:12, marginBottom:14 }}>
      <button onClick={() => go(-1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:38, height:38, cursor:'pointer', fontSize:'1.1rem', fontFamily:'Georgia,serif', color:C.bark }}>◀</button>
      <span style={{ fontWeight:'bold', color:C.bark, fontSize:'1rem', fontFamily:'Georgia,serif', minWidth:140, textAlign:'center' }}>{MONTHS_SV[month.month]} {month.year}</span>
      <button onClick={() => go(1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:38, height:38, cursor:'pointer', fontSize:'1.1rem', fontFamily:'Georgia,serif', color:C.bark }}>▶</button>
      {!isCurrentMonth && <button onClick={() => setMonth({ year: new Date().getFullYear(), month: new Date().getMonth() })} style={{ padding:'6px 12px', borderRadius:8, border:'1.5px solid '+C.moss, background:'#e8f5e8', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.forest, fontWeight:'bold' }}>Idag</button>}
    </div>
  )
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom:14 }}>
      <label style={{ display:'block', fontSize:'0.72rem', color:C.earth, marginBottom:5, fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.05em' }}>{label}</label>
      {children}
    </div>
  )
}
function SaveBadge({ status }) {
  if (status === 'saving') return <span style={{ fontSize:'0.65rem', color:'rgba(200,169,110,0.6)', marginLeft:8 }}>💾 Sparar...</span>
  if (status === 'saved') return <span style={{ fontSize:'0.65rem', color:'#a7d1a0', marginLeft:8, fontWeight:'bold' }}>✓ Sparat</span>
  if (status === 'error') return <span style={{ fontSize:'0.65rem', color:'#ffb3ab', marginLeft:8, fontWeight:'bold' }}>⚠ Kunde inte spara</span>
  return null
}
function NotisCard({ userId }) {
  const [state, setState] = useState('loading') // loading|unsupported|denied|off|on
  const [busy, setBusy] = useState(false)
  useEffect(() => { getPushState().then(setState).catch(() => setState('off')) }, [])
  async function toggle() {
    setBusy(true)
    try {
      if (state === 'on') { await disablePush(); setState('off') }
      else { await enablePush(userId); setState('on') }
    } catch (e) {
      const s = await getPushState().catch(() => 'off')
      if (s === 'on') setState('on')
      else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') setState('denied')
      else setState('off')
    }
    setBusy(false)
  }
  const iosNeedsInstall = state === 'unsupported' && isIOS() && !isStandalone()
  return (
    <div style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.parchment, padding:'16px 20px', marginBottom:16 }}>
      <h4 style={{ color:C.forest, fontSize:'0.95rem', margin:'0 0 6px', display:'flex', alignItems:'center', gap:8 }}>🔔 Notiser</h4>
      {state === 'loading' && <p style={{ color:C.muted, fontSize:'0.82rem', margin:0 }}>Laddar…</p>}
      {state === 'unsupported' && (
        <p style={{ color:C.muted, fontSize:'0.82rem', margin:0, lineHeight:1.5 }}>
          {iosNeedsInstall
            ? 'För att få notiser på iPhone: lägg först till appen på hemskärmen (dela-knappen → "Lägg till på hemskärmen") och öppna den därifrån.'
            : 'Din webbläsare stöder tyvärr inte notiser.'}
        </p>
      )}
      {state === 'denied' && (
        <p style={{ color:C.muted, fontSize:'0.82rem', margin:0, lineHeight:1.5 }}>
          Notiser är blockerade. Tillåt notiser för appen i telefonens/webbläsarens inställningar och försök igen.
        </p>
      )}
      {(state === 'off' || state === 'on') && (
        <>
          <p style={{ color:C.muted, fontSize:'0.82rem', margin:'0 0 12px', lineHeight:1.5 }}>
            {state === 'on' ? 'Notiser är på för den här enheten. ✓' : 'Få ett pling på den här enheten när något händer i appen.'}
          </p>
          <button onClick={toggle} disabled={busy} style={{ padding:'10px 18px', borderRadius:9, border:'none', cursor: busy ? 'default' : 'pointer', fontFamily:'Georgia,serif', fontSize:'0.88rem', fontWeight:'bold',
            background: state === 'on' ? C.parchment : `linear-gradient(135deg, ${C.forest}, ${C.moss})`,
            color: state === 'on' ? C.bark : C.straw, opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Ett ögonblick…' : state === 'on' ? 'Stäng av notiser' : '🔔 Aktivera notiser'}
          </button>
        </>
      )}
    </div>
  )
}
function NotisReminderBanner({ userId }) {
  const [state, setState] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('notisBannerHidden') === '1' } catch { return false } })
  useEffect(() => { getPushState().then(setState).catch(() => setState('off')) }, [])
  if (hidden || state === 'loading' || state === 'on') return null
  const iosNeedsInstall = state === 'unsupported' && isIOS() && !isStandalone()
  if (state === 'unsupported' && !iosNeedsInstall) return null
  async function enable() {
    setBusy(true)
    try { await enablePush(userId); setState('on') }
    catch (e) {
      const s = await getPushState().catch(() => 'off')
      if (s === 'on') setState('on')
      else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') setState('denied')
      else setState('off')
    }
    setBusy(false)
  }
  function later() { try { sessionStorage.setItem('notisBannerHidden', '1') } catch {} setHidden(true) }
  return (
    <div style={{ background:`linear-gradient(135deg, ${C.forest}, ${C.moss})`, color:C.straw, borderRadius:12, padding:'14px 16px', marginBottom:16, display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
      <span style={{ fontSize:'1.4rem' }}>🔔</span>
      <div style={{ flex:'1 1 220px', minWidth:0 }}>
        <div style={{ fontWeight:'bold', fontSize:'0.9rem', marginBottom:2 }}>Slå på notiser</div>
        <div style={{ fontSize:'0.8rem', color:'rgba(247,242,232,0.9)', lineHeight:1.45 }}>
          {state === 'denied'
            ? 'Notiser är blockerade. Tillåt notiser för appen i telefonens/webbläsarens inställningar, så får du påminnelsen om dagboken kl 22.'
            : iosNeedsInstall
            ? 'Lägg först till appen på hemskärmen (dela-knappen → "Lägg till på hemskärmen") och öppna den därifrån – sen kan du slå på notiser.'
            : 'Så att du får påminnelsen om dagboken kl 22 och andra notiser om dina hästar.'}
        </div>
      </div>
      {state === 'off' && (
        <button onClick={enable} disabled={busy} style={{ padding:'9px 16px', borderRadius:9, border:'none', background:C.straw, color:C.forest, fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.85rem', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1, whiteSpace:'nowrap' }}>
          {busy ? 'Ett ögonblick…' : 'Aktivera'}
        </button>
      )}
      <button onClick={later} style={{ padding:'6px 10px', borderRadius:8, border:'1px solid rgba(247,242,232,0.4)', background:'transparent', color:'rgba(247,242,232,0.85)', fontFamily:'Georgia,serif', fontSize:'0.78rem', cursor:'pointer', whiteSpace:'nowrap' }}>Senare</button>
    </div>
  )
}
function LastbilTab({ allLastbil, saveLastbil, userId, myName, isMobile }) {
  const [offset, setOffset] = useState(0)
  const [addDay, setAddDay] = useState(null)
  const [editId, setEditId] = useState(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [who, setWho] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const base = new Date(TODAY_DATE + 'T12:00:00')
  const dow = (base.getDay() + 6) % 7
  const monday = new Date(base); monday.setDate(base.getDate() - dow + offset * 7)
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d })

  function startAdd(ds) { setAddDay(ds); setEditId(null); setFrom(''); setTo(''); setWho(''); setNote(''); setErr('') }
  function startEdit(ds, b) { setAddDay(ds); setEditId(b.id); setFrom(b.from); setTo(b.to); setWho(b.who); setNote(b.note || ''); setErr('') }
  function cancelForm() { setAddDay(null); setEditId(null); setErr('') }
  function overlaps(ds, f, t, exceptId) {
    return (allLastbil[ds] || []).some(b => b.id !== exceptId && f < b.to && b.from < t)
  }
  async function save(ds) {
    setErr('')
    if (!from || !to) { setErr('Ange både från- och till-tid.'); return }
    if (to <= from) { setErr('Till-tiden måste vara efter från-tiden.'); return }
    if (!who.trim()) { setErr('Fyll i vem som bokar.'); return }
    if (!note.trim()) { setErr('Skriv vad lastbilen ska användas till (ärende).'); return }
    if (overlaps(ds, from, to, editId)) { setErr('Den tiden krockar med en befintlig bokning.'); return }
    setBusy(true)
    let list
    if (editId) {
      list = (allLastbil[ds] || []).map(b => b.id === editId ? { ...b, from, to, who: who.trim(), note: note.trim() } : b)
    } else {
      const booking = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), from, to, who: who.trim(), note: note.trim(), userId }
      list = [...(allLastbil[ds] || []), booking]
    }
    list = list.slice().sort((a, b) => a.from.localeCompare(b.from))
    try { await saveLastbil({ ...allLastbil, [ds]: list }); setAddDay(null); setEditId(null) }
    catch (e) { setErr('Kunde inte spara: ' + (e?.message || e)) }
    setBusy(false)
  }
  async function remove(ds, id) {
    const list = (allLastbil[ds] || []).filter(b => b.id !== id)
    const next = { ...allLastbil }
    if (list.length) next[ds] = list; else delete next[ds]
    await saveLastbil(next)
  }

  const inp = { fontFamily: 'Georgia,serif', fontSize: '0.88rem', padding: '7px 9px', borderRadius: 7, border: '1px solid ' + C.sage, background: '#fff', color: C.bark }
  const nameBtn = (active) => ({ padding: '6px 12px', borderRadius: 7, border: '1.5px solid ' + (active ? C.moss : C.parchment), background: active ? '#e8f5e8' : '#fff', color: active ? C.forest : C.bark, fontFamily: 'Georgia,serif', fontSize: '0.82rem', fontWeight: active ? 'bold' : 'normal', cursor: 'pointer' })

  return (
    <div>
      <SectionTitle icon="🚚" title="Lastbil – bokning" sub="Boka tider så den inte dubbelbokas" />
      <WeekNav info={weekLabel(monday)} isNow={offset === 0} onPrev={() => setOffset(o => o - 1)} onNext={() => setOffset(o => o + 1)} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
        {days.map((d, i) => {
          const ds = localDateStr(d)
          const list = (allLastbil[ds] || []).slice().sort((a, b) => a.from.localeCompare(b.from))
          const isToday = ds === TODAY_DATE
          const adding = addDay === ds
          return (
            <div key={ds} style={{ background: '#fff', border: '1.5px solid ' + (isToday ? C.moss : C.parchment), borderRadius: 12, padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: (list.length || adding) ? 10 : 0 }}>
                <div style={{ fontFamily: 'Georgia,serif', fontWeight: 'bold', color: C.bark, fontSize: '0.95rem' }}>
                  {isToday && <span style={{ color: C.moss }}>• </span>}{DAGAR[i]} <span style={{ color: C.muted, fontWeight: 'normal', fontSize: '0.8rem' }}>{d.getDate()} {MONTHS_SHORT[d.getMonth()]}</span>
                </div>
                {!adding && <button onClick={() => startAdd(ds)} style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: `linear-gradient(135deg, ${C.forest}, ${C.moss})`, color: C.straw, fontFamily: 'Georgia,serif', fontSize: '0.8rem', fontWeight: 'bold', cursor: 'pointer' }}>+ Boka tid</button>}
              </div>
              {list.length === 0 && !adding && <div style={{ color: C.muted, fontSize: '0.8rem', fontStyle: 'italic' }}>Inga bokningar</div>}
              {list.map(b => (
                (adding && editId === b.id) ? null : (
                <div key={b.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: C.cream, borderRadius: 8, padding: '8px 11px', marginBottom: 6 }}>
                  <div style={{ fontSize: '0.86rem', color: C.bark }}>
                    <b>{b.from}–{b.to}</b> &nbsp;{b.who}{b.note ? <span style={{ color: C.muted }}> · {b.note}</span> : null}
                  </div>
                  <div style={{ display: 'flex', gap: 4, flex: '0 0 auto' }}>
                    <button onClick={() => startEdit(ds, b)} title="Ändra" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '0.95rem' }}>✏️</button>
                    <button onClick={() => remove(ds, b.id)} title="Ta bort" style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '0.95rem' }}>🗑️</button>
                  </div>
                </div>
                )
              ))}
              {adding && (
                <div style={{ marginTop: 8, background: C.parchment, borderRadius: 9, padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <label style={{ fontSize: '0.82rem', color: C.bark, display: 'flex', alignItems: 'center', gap: 6 }}>Från <input type="time" step="300" value={from} onChange={e => setFrom(e.target.value)} style={inp} /></label>
                    <label style={{ fontSize: '0.82rem', color: C.bark, display: 'flex', alignItems: 'center', gap: 6 }}>Till <input type="time" step="300" value={to} onChange={e => setTo(e.target.value)} style={inp} /></label>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.82rem', color: C.bark }}>Vem:</span>
                    {['Jennifer', 'Linnea'].map(n => <button key={n} onClick={() => setWho(n)} style={nameBtn(who === n)}>{n}</button>)}
                    <input placeholder="eller skriv namn" value={['Jennifer', 'Linnea'].includes(who) ? '' : who} onChange={e => setWho(e.target.value)} style={{ ...inp, flex: '1 1 120px', minWidth: 90 }} />
                  </div>
                  <input placeholder="Ärende – vad ska lastbilen användas till?" value={note} onChange={e => setNote(e.target.value)} style={{ ...inp, width: '100%' }} />
                  {err && <div style={{ color: '#b23b2e', fontSize: '0.8rem', fontWeight: 'bold' }}>{err}</div>}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => save(ds)} disabled={busy} style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: `linear-gradient(135deg, ${C.forest}, ${C.moss})`, color: C.straw, fontFamily: 'Georgia,serif', fontSize: '0.85rem', fontWeight: 'bold', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Sparar…' : (editId ? 'Spara' : 'Boka')}</button>
                    <button onClick={cancelForm} style={{ padding: '9px 16px', borderRadius: 8, border: '1px solid ' + C.sage, background: '#fff', color: C.bark, fontFamily: 'Georgia,serif', fontSize: '0.85rem', cursor: 'pointer' }}>Avbryt</button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
function RiderPicker({ horseName, selected, onChange, riderConfig, readOnly }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const riders = getActiveRiders(riderConfig, horseName, TODAY_DATE)
  const sel = Array.isArray(selected) ? selected : (selected ? [selected] : [])
  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])
  return (
    <div ref={ref} style={{ position:'relative', borderTop:'1px dashed '+C.parchment, marginTop:2 }}>
      <button onClick={() => !readOnly && setOpen(o => !o)} style={{ width:'100%', background:'transparent', border:'none', padding:'3px 4px', textAlign:'left', cursor: readOnly ? 'default' : 'pointer', fontFamily:'Georgia,serif', fontSize:'0.65rem', color: sel.length ? C.earth : C.muted, fontStyle:'italic', outline:'none', display:'flex', flexWrap:'wrap', gap:2, minHeight:20 }}>
        {sel.length === 0 ? 'vem?' : sel.map(r => <span key={r} style={{ background:C.earth, color:'#fff', borderRadius:3, padding:'1px 5px', fontSize:'0.6rem', fontStyle:'normal', fontWeight:'bold' }}>{r}</span>)}
      </button>
      {open && (
        <div style={{ position:'fixed', zIndex:9999, background:'#fff', border:'1.5px solid '+C.straw, borderRadius:10, padding:'10px', boxShadow:'0 8px 24px rgba(0,0,0,0.18)', minWidth:160, maxHeight:260, overflowY:'auto',
          top: ref.current ? ref.current.getBoundingClientRect().bottom + 4 : 0,
          left: ref.current ? Math.min(ref.current.getBoundingClientRect().left, window.innerWidth - 180) : 0
        }}>
          {riders.length === 0 && <div style={{ fontSize:'0.78rem', color:C.muted, padding:'4px' }}>Inga aktiva ryttare</div>}
          {riders.map(r => (
            <label key={r} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 4px', cursor:'pointer', borderRadius:6, fontSize:'0.88rem', color:C.bark, background: sel.includes(r) ? '#f0f7ee' : 'transparent' }}>
              <input type="checkbox" checked={sel.includes(r)} onChange={() => onChange(sel.includes(r) ? sel.filter(x => x !== r) : [...sel, r])} style={{ accentColor:C.moss, width:17, height:17 }} />{r}
            </label>
          ))}
          <button onClick={() => setOpen(false)} style={{ marginTop:6, width:'100%', padding:'6px', borderRadius:6, border:'1px solid '+C.parchment, background:C.parchment, fontSize:'0.75rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Stäng</button>
        </div>
      )}
    </div>
  )
}

function HorseDropdown({ label, horses, selected, onChange }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  const all = selected.length === 0
  const toggle = (h) => onChange(selected.includes(h) ? selected.filter(x => x !== h) : [...selected, h])
  return (
    <div ref={ref} style={{ position:'relative', display:'inline-block' }}>
      <button onClick={() => setOpen(o => !o)} style={{ padding:'8px 14px', borderRadius:8, border:'1.5px solid '+C.straw, background:'#fff', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.85rem', color:C.bark, display:'inline-flex', alignItems:'center', gap:8, fontWeight:'bold' }}>
        🐴 {label || 'Filtrera hästar'}: {all ? 'Alla' : selected.length + ' valda'} <span style={{ fontSize:'0.7rem' }}>▾</span>
      </button>
      {open && (
        <div style={{ position:'absolute', top:'calc(100% + 4px)', left:0, zIndex:200, background:'#fff', border:'1.5px solid '+C.straw, borderRadius:10, padding:10, boxShadow:'0 8px 24px rgba(0,0,0,0.18)', minWidth:200, maxHeight:340, overflowY:'auto' }}>
          <div style={{ display:'flex', gap:6, marginBottom:8, borderBottom:'1px solid '+C.parchment, paddingBottom:8 }}>
            <button onClick={() => onChange(horses.slice())} style={{ flex:1, padding:'5px 8px', borderRadius:6, border:'1px solid '+C.parchment, background:C.parchment, fontSize:'0.7rem', cursor:'pointer', color:C.bark, fontFamily:'Georgia,serif' }}>Markera alla</button>
            <button onClick={() => onChange([])} style={{ flex:1, padding:'5px 8px', borderRadius:6, border:'1px solid '+C.parchment, background:'#fff', fontSize:'0.7rem', cursor:'pointer', color:C.bark, fontFamily:'Georgia,serif' }}>Rensa</button>
          </div>
          {horses.map(h => (
            <label key={h} style={{ display:'flex', alignItems:'center', gap:10, padding:'6px 6px', cursor:'pointer', borderRadius:6, fontSize:'0.85rem', color:C.bark, background: selected.includes(h) ? '#f0f7ee' : 'transparent' }}>
              <input type="checkbox" checked={selected.includes(h)} onChange={() => toggle(h)} style={{ accentColor:C.moss, width:16, height:16 }} />{h}
            </label>
          ))}
          <button onClick={() => setOpen(false)} style={{ marginTop:8, width:'100%', padding:'7px', borderRadius:6, border:'1px solid '+C.parchment, background:C.parchment, fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Stäng</button>
        </div>
      )}
    </div>
  )
}

export default function StableApp({ session, role, onSignOut }) {
  const isAdmin = role === 'admin'
  const isRyttare = role === 'medryttare'
  const isMobile = useIsMobile()
  const userId = session.user.id
  const userEmail = session.user.email
  const [tab, setTab] = useState('schema')
  const [menuOpen, setMenuOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState('idle') // 'idle' | 'saving' | 'saved' | 'error'
  const savedTimerRef = useRef(null)
  const [loadError, setLoadError] = useState(false)
  const [loadingData, setLoadingData] = useState(true)
  const myName = userEmail ? userEmail.split('@')[0] : ''

  const [horseNames, setHorseNames] = useState(INITIAL_HORSES.map(h => h.name))
  const [horseConfig, setHorseConfig] = useState(buildInitialHorseConfig())
  const [riderConfig, setRiderConfig] = useState(buildInitialRiderConfig())
  const [foderState, setFoderState] = useState(() => emptyFoder(INITIAL_HORSES.map(h => h.name)))

  const thisMonday = getMonday(stockholmNowDate())
  const thisWeekKey = weekKey(thisMonday)
  const [schedMonday, setSchedMonday] = useState(thisMonday)
  const [schemaSeason, setSchemaSeason] = useState('vinter')
  const [allScheds, setAllScheds] = useState({ [thisWeekKey]: defaultSchedule() })
  const [openCell, setOpenCell] = useState(null)
  const todayIdx = DAGAR.indexOf(TODAY)
  const [schedDayIdx, setSchedDayIdx] = useState(todayIdx >= 0 ? todayIdx : 0)
  const schedKey = weekKey(schedMonday)
  const sched = allScheds[schedKey] || defaultSchedule()
  const isThisWeek = schedKey === thisWeekKey
  const schemaSeasonCfg = SCHEMA_SEASONS[schemaSeason] || SCHEMA_SEASONS.vinter
  const schemaPass = schemaSeasonCfg.pass
  const schemaPassIcons = schemaSeasonCfg.icons
  const schemaAdminOnly = schemaSeasonCfg.adminOnly
  const schemaTimePass = schemaSeasonCfg.timePass
  const schemaTimeKey = schemaSeasonCfg.timeKey
  const schemaLabels = schemaSeasonCfg.labels || {}

  const [actOffset, setActOffset] = useState(0)
  const actMonday = (() => { const d = new Date(thisMonday); d.setDate(d.getDate() + actOffset*7); return d })()
  const actKey = weekKey(actMonday)
  const [allActs, setAllActs] = useState({ [actKey]: emptyActWeek(INITIAL_HORSES.map(h => h.name)) })
  const actGrid = allActs[actKey] || emptyActWeek(horseNames)

  const now = stockholmNowDate()
  const [paddockMonth, setPaddockMonth] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [allPaddock, setAllPaddock] = useState({})
  const [allLastbil, setAllLastbil] = useState({})
  const curMK = monthKey(paddockMonth.year, paddockMonth.month)
  const paddockGrid = allPaddock[curMK] || {}

  // ---- Inbetningshagar ----
  const [inbetningEnabled, setInbetningEnabled] = useState(false)
  const [inbetningMonth, setInbetningMonth] = useState({ year: now.getFullYear(), month: now.getMonth() })
  const [allInbetning, setAllInbetning] = useState({}) // { 'YYYY-MM': { 'YYYY-MM-DD': { '<hage>|<slot>': { name, userId, groupId } } } }
  const inbMK = monthKey(inbetningMonth.year, inbetningMonth.month)
  const inbetningGrid = allInbetning[inbMK] || {}
  // ---- Hagar (1-16) ----
  const [hagarEnabled, setHagarEnabled] = useState(false)
  const [hagarAssignments, setHagarAssignments] = useState({}) // { '1': ['HästA','HästB'], ... }
  const [inbSelection, setInbSelection] = useState(new Set()) // 'date|hage|slot'
  const inbDragging = useRef(false)
  const inbDragMode = useRef('add')
  const inbDragStart = useRef(null)
  const inbVisited = useRef(new Set())
  const [inbBookModal, setInbBookModal] = useState(false)
  const [inbBookName, setInbBookName] = useState('')

  const [stroLog, setStroLog] = useState([])
  const [sForm, setSForm] = useState({ stroAmount:0, pelletsAmount:0, horse:'' })
  const [sOk, setSOk] = useState(false)
  const [editId, setEditId] = useState(null)
  const [editData, setEditData] = useState(null)
  const [stroMonth, setStroMonth] = useState({ year: now.getFullYear(), month: now.getMonth() })

  const [hoLog, setHoLog] = useState([])
  const [hoForm, setHoForm] = useState({ item:'Hö', amount:1.0, date: TODAY_DATE, horse:'' })
  const [hoOk, setHoOk] = useState(false)
  const [hoEditId, setHoEditId] = useState(null)
  const [hoEditData, setHoEditData] = useState(null)
  const [hoMonth, setHoMonth] = useState({ year: now.getFullYear(), month: now.getMonth() })
  // Bulk-loggning av hö: valda datum (YYYY-MM-DD) som ska få samma mängd
  const [bulkHoDates, setBulkHoDates] = useState([])
  const [bulkHoMsg, setBulkHoMsg] = useState('')
  const [userHorses, setUserHorses] = useState(null)
  const [stroFilterHorses, setStroFilterHorses] = useState([])
  const [hoFilterHorses, setHoFilterHorses] = useState([])
  const [foderFilterHorses, setFoderFilterHorses] = useState([])
  const [actFilterHorses, setActFilterHorses] = useState([])
  const [pubHorses, setPubHorses] = useState([])
  const [pubBusy, setPubBusy] = useState(false)
  const [pubMsg, setPubMsg] = useState('')
  const [hagarFilterHorses, setHagarFilterHorses] = useState([])

  const [dagbokEntries, setDagbokEntries] = useState([])
  const [dagbokHorse, setDagbokHorse] = useState('')
  const [dagbokOffset, setDagbokOffset] = useState(0)
  const dagbokMonday = (() => { const d = new Date(thisMonday); d.setDate(d.getDate() + dagbokOffset * 7); return d })()
  const dagbokWeekKey = weekKey(dagbokMonday)
  const isDagbokThisWeek = dagbokWeekKey === thisWeekKey
  const [dagbokDayIdx, setDagbokDayIdx] = useState(todayIdx >= 0 ? todayIdx : 0)
  const [dagbokEditDay, setDagbokEditDay] = useState(null)

  const [selection, setSelection] = useState(new Set())
  const isDragging = useRef(false)
  const dragMode = useRef('add')
  const dragStart = useRef(null)
  const visitedDrag = useRef(new Set())
  const [bookModal, setBookModal] = useState(false)
  const [bookName, setBookName] = useState('')
  const [bookType, setBookType] = useState('grön')

  const loadedStroMonths = useRef(new Set())
  const loadedHoMonths = useRef(new Set())
  const loadedDagbokWeeks = useRef(new Set())
  const logsAllLoaded = useRef(false)
  useEffect(() => { loadAllData() }, [])
  useEffect(() => {
    if (tab === 'stro') loadStroMonth(stroMonth)
    if (tab === 'ho') loadHoMonth(hoMonth)
    if (tab === 'export') loadAllLogs()
    if (tab === 'dagbok') loadDagbokWeek(dagbokMonday)
  }, [tab, stroMonth.year, stroMonth.month, hoMonth.year, hoMonth.month, dagbokOffset])

  async function loadAllData() {
    setLoadingData(true)
    setLoadError(false)
    try {
    const [appDataRes, userHorsesRes] = await Promise.all([
      supabase.from('app_data').select('key, value'),
      isAdmin ? Promise.resolve({ data: null }) : supabase.from('user_horses').select('horse').eq('user_id', userId),
    ])
    const { data } = appDataRes
    if (data) data.forEach(row => {
      if (row.key === 'horseNames') setHorseNames(row.value)
      if (row.key === 'horseConfig') setHorseConfig(row.value)
      if (row.key === 'riderConfig') setRiderConfig(row.value)
      if (row.key === 'foderState') setFoderState(row.value)
      if (row.key === 'allScheds') setAllScheds(applyDefaultsToScheds(row.value))
      if (row.key === 'schemaSeason') setSchemaSeason(SCHEMA_SEASONS[row.value] ? row.value : 'vinter')
      if (row.key === 'allActs') setAllActs(row.value)
      if (row.key === 'allPaddock') setAllPaddock(row.value)
      if (row.key === 'allLastbil') setAllLastbil(row.value || {})
      if (row.key === 'allInbetning') setAllInbetning(row.value || {})
      if (row.key === 'inbetningEnabled') setInbetningEnabled(!!row.value)
      if (row.key === 'hagarAssignments') setHagarAssignments(row.value || {})
      if (row.key === 'hagarEnabled') setHagarEnabled(!!row.value)
    })
    if (!isAdmin) {
      const uh = userHorsesRes.data
      if (uh && uh.length > 0) setUserHorses(uh.map(r => r.horse).sort())
      else setUserHorses(null)
    }
    } catch (e) {
      setLoadError(true)
    } finally {
      setLoadingData(false)
    }
  }

  function currentHorseFilter() {
    if (isAdmin) return null
    const mh = userHorses || []
    return mh.length > 0 ? mh : ['']
  }
  function logRow(r) { return { id:r.id, name:r.name, item:r.item, amount:r.amount, date:r.date, user_id:r.user_id, horse:r.horse||'' } }
  async function loadStroMonth(m) {
    if (logsAllLoaded.current) return
    const key = m.year + '-' + String(m.month + 1).padStart(2, '0')
    if (loadedStroMonths.current.has(key)) return
    loadedStroMonths.current.add(key)
    try {
      const lo = localDateStr(new Date(m.year, m.month, 1))
      const hi = localDateStr(new Date(m.year, m.month + 1, 1))
      const filt = currentHorseFilter()
      const rows = await fetchAllRows((from, to) => {
        let q = supabase.from('stro_log').select('*').gte('date', lo).lt('date', hi)
        if (!isAdmin) q = q.in('horse', filt)
        return q.order('created_at', { ascending: false }).range(from, to)
      })
      if (rows) setStroLog(prev => mergeById(prev, rows.map(logRow)))
    } catch (e) { loadedStroMonths.current.delete(key) }
  }
  async function loadHoMonth(m) {
    if (logsAllLoaded.current) return
    const key = m.year + '-' + String(m.month + 1).padStart(2, '0')
    if (loadedHoMonths.current.has(key)) return
    loadedHoMonths.current.add(key)
    try {
      const lo = localDateStr(new Date(m.year, m.month, 1))
      const hi = localDateStr(new Date(m.year, m.month + 1, 1))
      const filt = currentHorseFilter()
      const rows = await fetchAllRows((from, to) => {
        let q = supabase.from('ho_log').select('*').gte('date', lo).lt('date', hi)
        if (!isAdmin) q = q.in('horse', filt)
        return q.order('date', { ascending: false }).range(from, to)
      })
      if (rows) setHoLog(prev => mergeById(prev, rows.map(logRow)))
    } catch (e) { loadedHoMonths.current.delete(key) }
  }
  async function loadAllLogs() {
    if (logsAllLoaded.current) return
    logsAllLoaded.current = true
    try {
      const filt = currentHorseFilter()
      const [s, h] = await Promise.all([
        fetchAllRows((from, to) => (isAdmin
          ? supabase.from('stro_log').select('*').order('created_at', { ascending: false })
          : supabase.from('stro_log').select('*').in('horse', filt).order('created_at', { ascending: false })
        ).range(from, to)),
        fetchAllRows((from, to) => (isAdmin
          ? supabase.from('ho_log').select('*').order('date', { ascending: false })
          : supabase.from('ho_log').select('*').in('horse', filt).order('date', { ascending: false })
        ).range(from, to)),
      ])
      if (s) setStroLog(prev => mergeById(prev, s.map(logRow)))
      if (h) setHoLog(prev => mergeById(prev, h.map(logRow)))
    } catch (e) { logsAllLoaded.current = false }
  }
  async function loadDagbokWeek(monday) {
    const wk = weekKey(monday)
    if (loadedDagbokWeeks.current.has(wk)) return
    loadedDagbokWeeks.current.add(wk)
    try {
      const start = localDateStr(monday)
      const endD = new Date(monday); endD.setDate(monday.getDate() + 6)
      const end = localDateStr(endD)
      const rows = await fetchAllRows((from, to) => supabase.from('dagbok').select('*').gte('date', start).lte('date', end).order('date', { ascending: false }).range(from, to))
      if (rows) setDagbokEntries(prev => mergeById(prev, rows))
    } catch (e) { loadedDagbokWeeks.current.delete(wk) }
  }

  async function saveKey(key, value) {
    if (savedTimerRef.current) { clearTimeout(savedTimerRef.current); savedTimerRef.current = null }
    setSaveStatus('saving')
    // Växande period-blobbar: spara bara ett rullande fönster så raden hålls
    // liten (mindre Disk IO). Minnet behåller det som redan laddats.
    const cfg = TRIM_KEYS[key]
    const toSave = cfg ? trimPeriods(value, cfg[0], cfg[1]) : value
    try {
      const { error } = await supabase.from('app_data').upsert({ key, value: toSave }, { onConflict: 'key' })
      if (error) throw error
      setSaveStatus('saved')
      savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 2000)
    } catch (e) {
      setSaveStatus('error')
      savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 6000)
    }
  }

  function goSchedWeek(d) {
    setSchedMonday(prev => {
      const next = new Date(prev); next.setDate(prev.getDate() + d*7)
      const k = weekKey(next)
      if (!allScheds[k]) setAllScheds(s => ({ ...s, [k]: defaultSchedule() }))
      return next
    })
  }
  async function togglePerson(dag, pass, person) {
    const week = allScheds[schedKey] || emptySchedule()
    const cur = week[dag]?.[pass] || []
    const next = cur.includes(person) ? cur.filter(x => x !== person) : [...cur, person]
    const ns = { ...allScheds, [schedKey]: { ...week, [dag]: { ...week[dag], [pass]: next } } }
    setAllScheds(ns); await saveKey('allScheds', ns)
  }
  async function updateInslappTid(dag, tid, timeKey = 'Insläpp_tid') {
    const week = allScheds[schedKey] || emptySchedule()
    const ns = { ...allScheds, [schedKey]: { ...week, [dag]: { ...week[dag], [timeKey]: tid } } }
    setAllScheds(ns); await saveKey('allScheds', ns)
  }
  async function setSchemaSeasonSave(s) {
    setSchemaSeason(s); await saveKey('schemaSeason', s)
  }

  function goActWeek(d) {
    setActOffset(o => {
      const next = o + d; const nm = new Date(thisMonday); nm.setDate(nm.getDate() + next*7)
      const k = weekKey(nm)
      if (!allActs[k]) setAllActs(s => ({ ...s, [k]: emptyActWeek(horseNames) }))
      return next
    })
  }
  async function updateAct(horse, dag, field, val) {
    const week = allActs[actKey] || emptyActWeek(horseNames)
    const row = week[horse] || {}; const cell = row[dag] || { text:'', ansvarig:'' }
    const ns = { ...allActs, [actKey]: { ...week, [horse]: { ...row, [dag]: { ...cell, [field]: val } } } }
    setAllActs(ns); await saveKey('allActs', ns)
  }
  async function publiceraAktivitet() {
    if (pubHorses.length === 0) return
    setPubBusy(true); setPubMsg('')
    try {
      const { data, error } = await supabase.functions.invoke('publicera-aktivitet', { body: { horses: pubHorses } })
      if (error) throw error
      if (data && data.error) throw new Error(data.error)
      const n = data?.sent ?? 0
      setPubMsg(`✓ Skickat (${n} ${n === 1 ? 'notis' : 'notiser'})`)
      setTimeout(() => setPubMsg(''), 6000)
    } catch (e) {
      setPubMsg('Kunde inte publicera: ' + (e?.message || e))
      setTimeout(() => setPubMsg(''), 8000)
    }
    setPubBusy(false)
  }

  async function updateFoder(horse, meal, col, val) {
    const h = foderState[horse] || {}; const m = h[meal] || { ho:'', kraft:'', mash:'', ovrigt:'' }
    const nf = { ...foderState, [horse]: { ...h, [meal]: { ...m, [col]: val } } }
    setFoderState(nf); await saveKey('foderState', nf)
  }

  function goMonth(delta) {
    setPaddockMonth(prev => {
      let m = prev.month + delta, y = prev.year
      if (m > 11) { m = 0; y++ } else if (m < 0) { m = 11; y-- }
      return { year: y, month: m }
    })
  }
  async function setPaddockSlot(dateStr, slot, value) {
    const month = { ...(allPaddock[curMK] || {}) }
    const day = { ...(month[dateStr] || {}) }
    if (value === null) delete day[slot]; else day[slot] = value
    month[dateStr] = day
    const np = { ...allPaddock, [curMK]: month }
    setAllPaddock(np); await saveKey('allPaddock', np)
  }
  const cellKey = (ds, slot) => ds + '|' + slot
  function toggleCell(dk, slot) {
    const k = cellKey(dk, slot)
    setSelection(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  }
  function onCellMouseDown(e, dk, slot) {
    e.preventDefault(); const k = cellKey(dk, slot)
    isDragging.current = true; visitedDrag.current = new Set([k])
    dragStart.current = { dk, slot }
    dragMode.current = selection.has(k) ? 'remove' : 'add'
    setSelection(prev => { const n = new Set(prev); dragMode.current === 'remove' ? n.delete(k) : n.add(k); return n })
  }
  function onCellMouseEnter(dk, slot) {
    if (!isDragging.current) return
    const start = dragStart.current
    if (start && dk !== start.dk) return
    const k = cellKey(dk, slot)
    if (visitedDrag.current.has(k)) return; visitedDrag.current.add(k)
    setSelection(prev => { const n = new Set(prev); dragMode.current === 'remove' ? n.delete(k) : n.add(k); return n })
  }
  function onDragEnd() { isDragging.current = false; visitedDrag.current = new Set(); dragStart.current = null }
  function canBookDate(ds) {
    if (isAdmin) return true
    const parts = ds.split('-'); const d = new Date(+parts[0], +parts[1]-1, +parts[2])
    d.setDate(d.getDate()-1); d.setHours(18,0,0,0)
    return stockholmNowDate() < d
  }
  function selectionHasUnbookable() { for (const k of selection) if (!canBookDate(k.split('|')[0])) return true; return false }
  function openBookModal() {
    if (!selection.size) return
    if (selectionHasUnbookable()) { alert('Bokningar måste göras senast dagen innan kl 18:00.'); return }
    setBookModal(true)
  }
  function clearSelection() { setSelection(new Set()); setBookModal(false) }
  async function saveMultiBooking() {
    if (!bookName.trim()) return
    const updates = {}
    for (const k of selection) {
      const [ds, ...sp] = k.split('|'); const slot = sp.join('|')
      if (canBookDate(ds)) {
        if (!updates[ds]) updates[ds] = {}
        updates[ds][slot] = { name: bookName.trim(), type: bookType, userId }
      }
    }
    const month = { ...(allPaddock[curMK] || {}) }
    Object.entries(updates).forEach(([ds, slots]) => { month[ds] = { ...(month[ds] || {}), ...slots } })
    const np = { ...allPaddock, [curMK]: month }
    setAllPaddock(np); await saveKey('allPaddock', np); clearSelection()
  }
  async function deleteMultiBooking() {
    const month = { ...(allPaddock[curMK] || {}) }
    for (const k of selection) {
      const [ds, ...sp] = k.split('|'); const slot = sp.join('|')
      const day = { ...(month[ds] || {}) }; delete day[slot]; month[ds] = day
    }
    const np = { ...allPaddock, [curMK]: month }
    setAllPaddock(np); await saveKey('allPaddock', np); clearSelection()
  }

  async function saveLastbil(next) { setAllLastbil(next); await saveKey('allLastbil', next) }

  // ---- Inbetningshagar ----
  function goInbMonth(delta) {
    setInbetningMonth(prev => {
      let m = prev.month + delta, y = prev.year
      if (m > 11) { m = 0; y++ } else if (m < 0) { m = 11; y-- }
      return { year: y, month: m }
    })
  }
  const inbCellKey = (ds, hage, slot) => ds + '|' + hage + '|' + slot
  function inbToggleCell(dk, hage, slot) {
    const k = inbCellKey(dk, hage, slot)
    setInbSelection(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  }
  function onInbMouseDown(e, dk, hage, slot) {
    e.preventDefault(); const k = inbCellKey(dk, hage, slot)
    inbDragging.current = true; inbVisited.current = new Set([k])
    inbDragStart.current = { dk, hage }
    inbDragMode.current = inbSelection.has(k) ? 'remove' : 'add'
    setInbSelection(prev => { const n = new Set(prev); inbDragMode.current === 'remove' ? n.delete(k) : n.add(k); return n })
  }
  function onInbMouseEnter(dk, hage, slot) {
    if (!inbDragging.current) return
    const start = inbDragStart.current
    if (start && (dk !== start.dk || String(hage) !== String(start.hage))) return
    const k = inbCellKey(dk, hage, slot)
    if (inbVisited.current.has(k)) return; inbVisited.current.add(k)
    setInbSelection(prev => { const n = new Set(prev); inbDragMode.current === 'remove' ? n.delete(k) : n.add(k); return n })
  }
  function onInbDragEnd() { inbDragging.current = false; inbVisited.current = new Set(); inbDragStart.current = null }
  function inbCanBookDate(ds) {
    if (isAdmin) return true
    const parts = ds.split('-'); const d = new Date(+parts[0], +parts[1]-1, +parts[2])
    d.setDate(d.getDate()-1); d.setHours(18,0,0,0)
    return stockholmNowDate() < d
  }
  function inbSelectionHasUnbookable() { for (const k of inbSelection) if (!inbCanBookDate(k.split('|')[0])) return true; return false }
  function inbClearSelection() { setInbSelection(new Set()); setInbBookModal(false) }
  function openInbBookModal() {
    if (!inbSelection.size) return
    if (inbSelectionHasUnbookable()) { alert('Bokningar måste göras senast dagen innan kl 18:00.'); return }
    setInbBookModal(true)
  }
  async function saveInbBooking() {
    if (!inbBookName.trim()) return
    const byKey = {}
    for (const k of inbSelection) {
      const [ds, hage, slot] = k.split('|')
      if (!inbCanBookDate(ds)) continue
      const idx = INBETNING_SLOTS.indexOf(slot)
      const gk = ds + '|' + hage
      if (!byKey[gk]) byKey[gk] = []
      byKey[gk].push(idx)
    }
    const month = { ...(allInbetning[inbMK] || {}) }
    Object.entries(byKey).forEach(([gk, idxs]) => {
      const [ds, hage] = gk.split('|')
      idxs.sort((a,b) => a-b)
      const day = { ...(month[ds] || {}) }
      let runStart = 0
      for (let i = 0; i <= idxs.length; i++) {
        if (i === idxs.length || idxs[i] !== idxs[i-1] + 1) {
          const groupId = Math.random().toString(36).slice(2, 10)
          for (let j = runStart; j < i; j++) {
            const slot = INBETNING_SLOTS[idxs[j]]
            day[hage + '|' + slot] = { name: inbBookName.trim(), userId, groupId }
          }
          runStart = i
        }
      }
      month[ds] = day
    })
    const np = { ...allInbetning, [inbMK]: month }
    setAllInbetning(np); await saveKey('allInbetning', np); inbClearSelection(); setInbBookName('')
  }
  async function deleteInbBooking() {
    const month = { ...(allInbetning[inbMK] || {}) }
    for (const k of inbSelection) {
      const [ds, hage, slot] = k.split('|')
      const day = { ...(month[ds] || {}) }; delete day[hage + '|' + slot]; month[ds] = day
    }
    const np = { ...allInbetning, [inbMK]: month }
    setAllInbetning(np); await saveKey('allInbetning', np); inbClearSelection()
  }
  async function setInbetningEnabledSave(v) {
    setInbetningEnabled(v); await saveKey('inbetningEnabled', v)
  }
  async function setHagarEnabledSave(v) {
    setHagarEnabled(v); await saveKey('hagarEnabled', v)
  }
  async function toggleHagarHorse(hage, horse) {
    const key = String(hage)
    const current = hagarAssignments[key] || []
    const next = current.includes(horse) ? current.filter(h => h !== horse) : [...current, horse]
    const updated = { ...hagarAssignments, [key]: next }
    setHagarAssignments(updated); await saveKey('hagarAssignments', updated)
  }
  async function setHagarHorses(hage, horses) {
    const key = String(hage)
    const updated = { ...hagarAssignments, [key]: horses }
    setHagarAssignments(updated); await saveKey('hagarAssignments', updated)
  }

  async function submitStro() {
    if (!sForm.horse) return
    if (sForm.stroAmount === 0 && sForm.pelletsAmount === 0) return
    const name = myName
    const date = sForm.date || TODAY_DATE
    const inserts = []
    if (sForm.stroAmount > 0) inserts.push({ name, item:'Stallströ', amount:sForm.stroAmount, date, user_id:userId, horse:sForm.horse })
    if (sForm.pelletsAmount > 0) inserts.push({ name, item:'Stallpellets', amount:sForm.pelletsAmount, date, user_id:userId, horse:sForm.horse })
    const { data } = await supabase.from('stro_log').insert(inserts).select()
    if (data) setStroLog(p => [...data.map(r => ({ id:r.id, name:r.name, item:r.item, amount:r.amount, date:r.date, user_id:r.user_id, horse:r.horse||'' })), ...p])
    setSOk(true); setSForm({ stroAmount:0, pelletsAmount:0, horse:'' }); setTimeout(() => setSOk(false), 3000)
  }
  async function saveStroEdit() {
    await supabase.from('stro_log').update({ name:editData.name, item:editData.item, amount:editData.amount, horse:editData.horse||'' }).eq('id', editId)
    setStroLog(p => p.map(l => l.id === editId ? { ...l, ...editData } : l)); setEditId(null); setEditData(null)
  }
  async function deleteStro(id) {
    const { error } = await supabase.from('stro_log').delete().eq('id', id)
    if (error) { alert('Kunde inte ta bort: ' + error.message); return }
    setStroLog(p => p.filter(l => l.id !== id))
  }

  async function submitHo() {
    if (!hoForm.amount || !hoForm.horse) return
    const name = myName
    const { data, error } = await supabase.from('ho_log').insert({ name, item:hoForm.item, amount:hoForm.amount, date:hoForm.date, user_id:userId, horse:hoForm.horse }).select().single()
    if (error) { alert('Kunde inte spara hö-loggen för ' + hoForm.date + ': ' + error.message); return }
    if (data) setHoLog(p => [{ id:data.id, name:data.name, item:data.item, amount:data.amount, date:data.date, user_id:data.user_id, horse:data.horse||'' }, ...p].sort((a,b) => b.date.localeCompare(a.date)))
    setHoOk(true); setHoForm(f => ({ ...f, amount:1.0, date:TODAY_DATE, horse:'' })); setTimeout(() => setHoOk(false), 3000)
  }
  async function saveHoEdit() {
    const { error } = await supabase.from('ho_log').update({ item:hoEditData.item, amount:hoEditData.amount, date:hoEditData.date, horse:hoEditData.horse||'' }).eq('id', hoEditId)
    if (error) { alert('Kunde inte spara ändringen: ' + error.message); return }
    setHoLog(p => p.map(l => l.id === hoEditId ? { ...l, ...hoEditData } : l)); setHoEditId(null); setHoEditData(null)
  }
  async function deleteHo(id) {
    const { error } = await supabase.from('ho_log').delete().eq('id', id)
    if (error) { alert('Kunde inte ta bort: ' + error.message); return }
    setHoLog(p => p.filter(l => l.id !== id))
  }

  // ---- Bulk-loggning av hö/halm ----
  // Admin väljer häst + mängd + item, kryssar i flera datum och loggar alla samtidigt.
  function toggleBulkDate(dateStr) {
    setBulkHoDates(prev => prev.includes(dateStr) ? prev.filter(d => d !== dateStr) : [...prev, dateStr])
  }
  function setBulkDates(dates) { setBulkHoDates(dates) }
  async function submitHoBulk() {
    if (!isAdmin) return
    if (!hoForm.horse) { setBulkHoMsg('Välj en häst först.'); setTimeout(() => setBulkHoMsg(''), 4000); return }
    if (!hoForm.amount || hoForm.amount <= 0) { setBulkHoMsg('Ange en mängd större än 0.'); setTimeout(() => setBulkHoMsg(''), 4000); return }
    if (bulkHoDates.length === 0) { setBulkHoMsg('Välj minst ett datum.'); setTimeout(() => setBulkHoMsg(''), 4000); return }
    const name = myName
    const rows = bulkHoDates.map(date => ({ name, item: hoForm.item, amount: hoForm.amount, date, user_id: userId, horse: hoForm.horse }))
    const { data, error } = await supabase.from('ho_log').insert(rows).select()
    if (error) { setBulkHoMsg('Fel: ' + error.message); setTimeout(() => setBulkHoMsg(''), 5000); return }
    if (data) setHoLog(p => [...data.map(d => ({ id:d.id, name:d.name, item:d.item, amount:d.amount, date:d.date, user_id:d.user_id, horse:d.horse||'' })), ...p].sort((a,b) => b.date.localeCompare(a.date)))
    const savedCount = data ? data.length : 0
    if (savedCount < rows.length) {
      setBulkHoMsg('⚠ Endast ' + savedCount + ' av ' + rows.length + ' loggar kunde läsas tillbaka från databasen. Övriga (' + (rows.length - savedCount) + ') sparades inte – det tyder på en behörighets- eller datumregel i databasen (t.ex. för datum före ett visst datum). Kontakta den som hanterar Supabase.')
      setBulkHoDates([])
      setTimeout(() => setBulkHoMsg(''), 10000)
      return
    }
    setBulkHoMsg('✓ ' + savedCount + ' loggar tillagda för ' + hoForm.horse + ' (' + hoForm.amount + ' kg ' + hoForm.item + '). De kan ändras eller tas bort i historiken nedan.')
    setBulkHoDates([])
    setTimeout(() => setBulkHoMsg(''), 6000)
  }

  async function saveHorseNames(names) { setHorseNames(names); await saveKey('horseNames', names) }
  async function saveHorseConfig(cfg) { 
    setHorseConfig(cfg)
    setHorseNames(cfg.map(h => h.name))
    await saveKey('horseConfig', cfg)
    await saveKey('horseNames', cfg.map(h => h.name))
  }
  async function saveRiderConfig(cfg) { setRiderConfig(cfg); await saveKey('riderConfig', cfg) }

  // Get horses visible for current month (default/fallback)
  const now2 = stockholmNowDate()
  const visibleHorseNames = getVisibleHorseNames(horseConfig, now2.getFullYear(), now2.getMonth()).sort((a,b) => a.localeCompare(b, 'sv'))
  // Per-tab visible horses based on each tab's selected month/week
  const visibleHorsesStro = getVisibleHorseNames(horseConfig, stroMonth.year, stroMonth.month).sort((a,b) => a.localeCompare(b, 'sv'))
  const visibleHorsesHo = getVisibleHorseNames(horseConfig, hoMonth.year, hoMonth.month).sort((a,b) => a.localeCompare(b, 'sv'))
  const visibleHorsesAct = (() => {
    // Activity tab uses week view - check visibility for the week's Monday date
    const mondayStr = localDateStr(actMonday)
    const [y, m] = mondayStr.split('-').map(Number)
    return getVisibleHorseNames(horseConfig, y, m - 1).sort((a,b) => a.localeCompare(b, 'sv'))
  })()

  async function saveDagbokEntry(horse, date, ryttare, vad, kandes, ovrigt) {
    const existing = dagbokEntries.find(e => e.horse === horse && e.date === date)
    if (existing) {
      await supabase.from('dagbok').update({ ryttare, vad, kandes, ovrigt, user_id: userId, name: myName }).eq('id', existing.id)
      setDagbokEntries(p => p.map(e => e.id === existing.id ? { ...e, ryttare, vad, kandes, ovrigt, user_id: userId, name: myName } : e))
    } else {
      const name = myName
      const { data } = await supabase.from('dagbok').insert({ horse, date, ryttare, vad, kandes, ovrigt, user_id: userId, name }).select().single()
      if (data) setDagbokEntries(p => [data, ...p].sort((a,b) => b.date.localeCompare(a.date)))
    }
  }
  async function deleteDagbokEntry(id) {
    const { error } = await supabase.from('dagbok').delete().eq('id', id)
    if (error) { alert('Kunde inte ta bort: ' + error.message); return }
    setDagbokEntries(p => p.filter(e => e.id !== id))
    setDagbokEditDay(null)
  }

  const foderHorses = (userHorses ? visibleHorseNames.filter(n => userHorses.includes(n)) : visibleHorseNames).slice().sort((a,b) => a.localeCompare(b, 'sv'))
  const foderLabel = foderHorses.length === 1 ? 'Foderstat' : 'Foderstater'
  const TABS = [
    { id:'schema',    label:'Schema',      icon:'📅' },
    { id:'aktivitet', label:'Aktiviteter', icon:'🐎' },
    { id:'dagbok',    label:'Dagbok',      icon:'📓' },
    { id:'paddock',   label:'Paddock',     icon:'🏟️' },
    { id:'lastbil',   label:'Lastbil',     icon:'🚚', adminOnly: true },
    { id:'inbetning', label:'Inbetningshagar', icon:'🌲', requireInbetning: true },
    { id:'hagar',     label:'Hagar',       icon:'🐴', requireHagar: true },
    { id:'foder',     label:foderLabel,    icon:'🍽️' },
    { id:'stro',      label:'Strö',        icon:'📦' },
    { id:'ho',        label:'Hö',          icon:'🌾' },
    { id:'info',      label:'Info',        icon:'ℹ️', notAdmin: true },
    { id:'settings',  label:'Inställning', icon:'⚙️', adminOnly: true },
    { id:'export',    label:'Export',      icon:'📊', adminOnly: true },
  ].filter(t => (!t.adminOnly || isAdmin) && (!t.notInackordering || isAdmin || isRyttare) && (!t.notAdmin || !isAdmin) && (!t.requireInbetning || inbetningEnabled) && (!t.requireHagar || hagarEnabled))


  if (loadingData) return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(135deg, #2d4a2d, #4a6741)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:24 }}>
      <img src={hoglandaLogo} alt="Höglanda Hästgård" style={{ width:300, maxWidth:'80%', height:'auto' }} />
      <p style={{ color:'rgba(200,169,110,0.72)', fontFamily:'Georgia,serif', fontSize:'1rem', margin:'2px 0 0' }}>Stallapp</p>
      <p style={{ color:'rgba(200,169,110,0.5)', fontFamily:'Georgia,serif', fontSize:'0.8rem', margin:'26px 0 0' }}>Laddar…</p>
    </div>
  )

  if (loadError) return (
    <div style={{ minHeight:'100vh', background:C.cream, display:'flex', alignItems:'center', justifyContent:'center', padding:24 }}>
      <div style={{ textAlign:'center', maxWidth:340 }}>
        <div style={{ fontSize:'2.5rem', marginBottom:12 }}>📡</div>
        <div style={{ color:C.bark, fontFamily:'Georgia,serif', fontSize:'1.05rem', fontWeight:'bold', marginBottom:6 }}>Kunde inte ladda</div>
        <div style={{ color:C.muted, fontFamily:'Georgia,serif', fontSize:'0.9rem', marginBottom:18, lineHeight:1.5 }}>Kontrollera din internetanslutning och försök igen.</div>
        <button onClick={() => loadAllData()} style={{ padding:'11px 22px', borderRadius:10, border:'none', background:`linear-gradient(135deg, ${C.forest}, ${C.moss})`, color:C.straw, fontFamily:'Georgia,serif', fontSize:'0.95rem', fontWeight:'bold', cursor:'pointer' }}>Försök igen</button>
      </div>
    </div>
  )

  return (
    <div style={{ minHeight:'100vh', background:C.cream, fontFamily:'Georgia,serif', paddingBottom: isMobile ? 72 : 0 }}>

      <header style={{ background:'linear-gradient(135deg,'+C.forest+','+C.moss+')', boxShadow:'0 4px 20px rgba(0,0,0,0.2)', position:'sticky', top:0, zIndex:20, paddingTop:'env(safe-area-inset-top)', paddingLeft:'env(safe-area-inset-left)', paddingRight:'env(safe-area-inset-right)' }}>
        <div style={{ padding: isMobile ? '10px 14px 8px' : '14px 20px 10px', borderBottom:'2px solid rgba(200,169,110,0.4)', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            {isMobile && (
              <button onClick={() => setMenuOpen(!menuOpen)} style={{ background:'rgba(255,255,255,0.1)', border:'1px solid rgba(200,169,110,0.3)', borderRadius:7, padding:'7px 10px', color:C.straw, cursor:'pointer', fontSize:'1.2rem', lineHeight:1 }}>☰</button>
            )}
            <div>
              <h1 style={{ color:C.straw, fontSize: isMobile ? '1rem' : '1.3rem', fontWeight:'bold', margin:0 }}>Höglanda Hästgård</h1>
              <p style={{ color:'rgba(200,169,110,0.65)', fontSize:'0.6rem', margin:0, textTransform:'uppercase', letterSpacing:'0.04em' }}>
                {isAdmin ? '👑 Admin' : isRyttare ? '🏇 Medryttare' : '🐴 Inackordering'}{!isMobile && ' · ' + userEmail}<SaveBadge status={saveStatus} />
              </p>
            </div>
          </div>
          <button onClick={onSignOut} style={{ background:'rgba(255,255,255,0.1)', border:'1px solid rgba(200,169,110,0.3)', borderRadius:7, padding: isMobile ? '7px 11px' : '5px 14px', color:C.straw, cursor:'pointer', fontSize: isMobile ? '0.78rem' : '0.75rem', fontFamily:'Georgia,serif' }}>
            Logga ut
          </button>
        </div>
        {!isMobile && (
          <nav style={{ display:'flex', overflowX:'auto', padding:'0 16px' }}>
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)} style={{ background:'none', border:'none', cursor:'pointer', padding:'10px 14px', color: tab===t.id ? C.straw : 'rgba(200,169,110,0.5)', borderBottom: tab===t.id ? '3px solid '+C.straw : '3px solid transparent', fontSize:'0.78rem', fontFamily:'Georgia,serif', whiteSpace:'nowrap', display:'flex', alignItems:'center', gap:5, fontWeight: tab===t.id ? 'bold' : 'normal' }}>
                {t.icon} {t.label}
              </button>
            ))}
          </nav>
        )}
        {isMobile && menuOpen && (
          <>
            <div onClick={() => setMenuOpen(false)} style={{ position:'fixed', inset:0, zIndex:40 }} />
            <div style={{ position:'relative', zIndex:50, background:C.forest, borderBottom:'2px solid rgba(200,169,110,0.3)', padding:'6px 0' }}>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:0 }}>
                {TABS.map(t => (
                  <button key={t.id} onClick={() => { setTab(t.id); setMenuOpen(false) }} style={{ display:'flex', alignItems:'center', gap:8, width:'100%', background: tab===t.id ? 'rgba(200,169,110,0.15)' : 'none', border:'none', cursor:'pointer', padding:'12px 16px', color: tab===t.id ? C.straw : 'rgba(200,169,110,0.7)', fontSize:'0.88rem', fontFamily:'Georgia,serif', fontWeight: tab===t.id ? 'bold' : 'normal', textAlign:'left', borderTop:'1px solid rgba(200,169,110,0.08)', WebkitTapHighlightColor:'transparent' }}>
                    <span style={{ fontSize:'1.1rem' }}>{t.icon}</span> {t.label}
                    {tab===t.id && <span style={{ marginLeft:'auto', width:6, height:6, borderRadius:'50%', background:C.straw, flexShrink:0 }} />}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </header>

      <main style={{ maxWidth:1200, margin:'0 auto', padding: isMobile ? '14px 12px' : '24px 16px' }}>
        {!isAdmin && <NotisReminderBanner userId={userId} />}

        {tab === 'schema' && (
          <div>
            <SectionTitle icon="📅" title="Veckoschema" sub={isAdmin ? 'Klicka en cell för att välja ansvariga' : 'Skrivskyddat'} />
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14, flexWrap:'wrap' }}>
              <span style={{ fontSize:'0.8rem', color:C.muted, fontWeight:'bold' }}>Säsong:</span>
              <div style={{ display:'inline-flex', background:C.parchment, borderRadius:9, padding:3, gap:3 }}>
                {Object.keys(SCHEMA_SEASONS).map(key => {
                  const active = schemaSeason === key
                  return (
                    <button key={key} onClick={() => { if (isAdmin) setSchemaSeasonSave(key) }} disabled={!isAdmin}
                      style={{ padding:'6px 16px', borderRadius:7, border:'none', cursor: isAdmin ? 'pointer' : 'default',
                        background: active ? C.forest : 'transparent', color: active ? C.straw : C.bark,
                        fontFamily:'Georgia,serif', fontWeight: active ? 'bold' : 'normal', fontSize:'0.8rem', opacity: (!isAdmin && !active) ? 0.5 : 1 }}>
                      {SCHEMA_SEASONS[key].label}
                    </button>
                  )
                })}
              </div>
            </div>
            {schemaSeason === 'höst' && isAdmin && (
              <div style={{ background:C.parchment, border:`1px solid ${C.straw}`, borderRadius:9, padding:'10px 13px', marginBottom:14, fontSize:'0.8rem', color:C.bark, lineHeight:1.55 }}>
                💡 <b>Lägga in kväll</b> tom + <b>Kvällsfodring</b> ifylld = hästarna går in <b>tidigt</b> (t.ex. regn/dåligt väder).<br />
                <b>Kvällsfodring</b> tom + <b>Lägga in kväll</b> ifylld = hästarna går in <b>sent</b>.
              </div>
            )}
            <WeekNav info={weekLabel(schedMonday)} isNow={isThisWeek} onPrev={() => goSchedWeek(-1)} onNext={() => goSchedWeek(1)} />
            {isMobile ? (
              <div>
                <div style={{ display:'flex', gap:5, marginBottom:12, overflowX:'auto', paddingBottom:2 }}>
                  {DAGAR.map((d, i) => {
                    const isSel = i === schedDayIdx
                    const isToday = isThisWeek && d === TODAY
                    return (
                      <button key={d} onClick={() => setSchedDayIdx(i)} style={{ flex:'0 0 auto', padding:'7px 12px', borderRadius:20, border:'none', background: isSel ? C.forest : isToday ? '#e8f5e8' : C.parchment, color: isSel ? C.straw : isToday ? C.moss : C.bark, fontFamily:'Georgia,serif', fontWeight: isSel || isToday ? 'bold' : 'normal', fontSize:'0.8rem', cursor:'pointer' }}>
                        {DAGAR_SHORT[i]}{isToday ? ' •' : ''}
                      </button>
                    )
                  })}
                </div>
                <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
                  {schemaPass.map((pass, pi) => {
                    if (!isAdmin && schemaAdminOnly.includes(pass)) return null
                    const dag = DAGAR[schedDayIdx]
                    const val = sched[dag]?.[pass] || []
                    const ck = dag+'|'+pass; const isOpen = openCell === ck
                    return (
                      <div key={pass} style={{ background:'#fff', borderRadius:10, border:'1.5px solid '+(val.length ? C.straw : C.parchment), position:'relative' }}>
                        <button onClick={() => isAdmin && setOpenCell(isOpen ? null : ck)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'13px 15px', background:'transparent', border:'none', cursor: isAdmin ? 'pointer' : 'default', fontFamily:'Georgia,serif', outline:'none' }}>
                          <span style={{ fontSize:'0.9rem', fontWeight:'bold', color:C.bark }}>{schemaPassIcons[pi]} {schemaLabels[pass] || pass}</span>
                          <div style={{ display:'flex', gap:4, flexWrap:'wrap', justifyContent:'flex-end', maxWidth:'55%' }}>
                            {val.length === 0
                              ? <span style={{ fontSize:'0.78rem', color:C.muted, fontStyle:'italic' }}>—</span>
                              : val.map(p => <span key={p} style={{ background:C.moss, color:'#fff', borderRadius:5, padding:'3px 9px', fontSize:'0.75rem', fontWeight:'bold' }}>{p}</span>)
                            }
                          </div>
                        </button>
                        {pass === schemaTimePass && (
                          <div style={{ padding:'0 15px 10px', display:'flex', gap:6, alignItems:'center' }}>
                            <input type="time" value={sched[dag]?.[schemaTimeKey] || ''} onChange={e => updateInslappTid(dag, e.target.value, schemaTimeKey)} style={{ fontFamily:'Georgia,serif', fontSize:'0.8rem', padding:'4px 8px', borderRadius:6, border:'1px solid '+C.parchment, background:C.cream, color:C.bark, flex:1 }} disabled={!isAdmin} />
                            {isAdmin && sched[dag]?.[schemaTimeKey] ? <button onClick={() => updateInslappTid(dag, '', schemaTimeKey)} title="Nollställ tid" style={{ flex:'0 0 auto', border:'1px solid '+C.parchment, background:'#fff', color:C.muted, borderRadius:6, padding:'4px 10px', fontSize:'0.8rem', cursor:'pointer' }}>✕</button> : null}
                          </div>
                        )}
                        {isOpen && isAdmin && (
                          <div style={{ position:'absolute', top:'calc(100% + 4px)', right:0, zIndex:50, background:'#fff', border:'1.5px solid '+C.straw, borderRadius:10, padding:'10px', boxShadow:'0 8px 24px rgba(0,0,0,0.18)', minWidth:170 }}>
                            {PERSONER.map(p => (
                              <label key={p} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 6px', cursor:'pointer', borderRadius:6, fontSize:'0.92rem', color:C.bark, background: val.includes(p) ? '#f0f7ee' : 'transparent' }}>
                                <input type="checkbox" checked={val.includes(p)} onChange={() => togglePerson(dag, pass, p)} style={{ accentColor:C.moss, width:18, height:18 }} />{p}
                              </label>
                            ))}
                            <button onClick={() => setOpenCell(null)} style={{ marginTop:8, width:'100%', padding:'8px', borderRadius:7, border:'1px solid '+C.parchment, background:C.parchment, fontSize:'0.8rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Stäng</button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', minWidth:900, borderCollapse:'separate', borderSpacing:3, tableLayout:'fixed' }}>
                  <colgroup>
                    <col style={{ width:150 }} />
                    {DAGAR.map(d => <col key={d} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th />
                      {DAGAR.map(d => {
                        const highlight = isThisWeek && d === TODAY
                        return <th key={d} style={{ textAlign:'center', fontSize:'0.68rem', fontWeight:'bold', color: highlight ? C.moss : C.muted, textTransform:'uppercase', letterSpacing:'0.05em', padding:'3px 0', borderBottom: highlight ? '2px solid '+C.moss : '2px solid transparent' }}>{highlight?'• ':''}{d.slice(0,3)}</th>
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const visiblePasses = schemaPass.filter(p => isAdmin || !schemaAdminOnly.includes(p));
                      return visiblePasses.map((pass, vi) => {
                        const pi = schemaPass.indexOf(pass);
                        const isBottomRow = vi >= visiblePasses.length - 4;
                        return (
                          <tr key={pass}>
                            <td style={{ fontSize:'0.75rem', fontWeight:'bold', color:C.bark, paddingRight:6, whiteSpace:'nowrap' }}>{schemaPassIcons[pi]} {schemaLabels[pass] || pass}</td>
                            {DAGAR.map(dag => {
                              const val = sched[dag]?.[pass] || [];
                              const highlight = isThisWeek && dag === TODAY;
                              const ck = dag+'|'+pass; const isOpen = openCell===ck;
                              return (
                                <td key={dag} style={{ position:'relative', padding:0 }}>
                                  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:2, width:'100%' }}>
                                    <button onClick={() => isAdmin && setOpenCell(isOpen ? null : ck)} style={{ width:'100%', minHeight:32, padding:'3px', borderRadius:6, fontFamily:'Georgia,serif', border:'1.5px solid '+(highlight ? C.moss : val.length ? C.straw : C.parchment), background: highlight ? '#f0f7ee' : val.length ? '#fffaf0' : '#fff', cursor: isAdmin ? 'pointer' : 'default', outline:'none', display:'flex', flexWrap:'wrap', gap:2, alignItems:'center', justifyContent:'center' }}>
                                      {val.length === 0 ? <span style={{ fontSize:'0.6rem', color:C.muted }}>—</span> : val.map(p => <span key={p} style={{ background:C.moss, color:'#fff', borderRadius:3, padding:'1px 5px', fontSize:'0.58rem', fontWeight:'bold' }}>{p}</span>)}
                                    </button>
                                    {pass === schemaTimePass && <>
                                      <input type="time" value={sched[dag]?.[schemaTimeKey] || ''} onClick={e => e.stopPropagation()} onChange={e => updateInslappTid(dag, e.target.value, schemaTimeKey)} style={{ fontFamily:'Georgia,serif', fontSize:'0.6rem', padding:'1px 3px', borderRadius:4, border:'1px solid '+C.parchment, background:C.cream, color:C.bark, width:'100%', textAlign:'center' }} disabled={!isAdmin} />
                                      {isAdmin && sched[dag]?.[schemaTimeKey] ? <button onClick={e => { e.stopPropagation(); updateInslappTid(dag, '', schemaTimeKey) }} title="Nollställ tid" style={{ border:'none', background:'transparent', color:C.muted, fontSize:'0.55rem', cursor:'pointer', padding:0, lineHeight:1 }}>✕ nollställ</button> : null}
                                    </>}
                                  </div>
                                  {isOpen && isAdmin && (
                                    <div style={{ position:'absolute', [isBottomRow ? 'bottom' : 'top']:'calc(100% + 3px)', left:0, zIndex:50, background:'#fff', border:'1.5px solid '+C.straw, borderRadius:8, padding:'7px', boxShadow:'0 4px 16px rgba(0,0,0,0.15)', minWidth:105 }}>
                                      {PERSONER.map(p => (
                                        <label key={p} style={{ display:'flex', alignItems:'center', gap:6, padding:'4px', cursor:'pointer', borderRadius:4, fontSize:'0.75rem', color:C.bark, background: val.includes(p) ? '#f0f7ee' : 'transparent' }}>
                                          <input type="checkbox" checked={val.includes(p)} onChange={() => togglePerson(dag, pass, p)} style={{ accentColor:C.moss, width:13, height:13 }} />{p}
                                        </label>
                                      ))}
                                      <button onClick={() => setOpenCell(null)} style={{ marginTop:5, width:'100%', padding:'3px', borderRadius:4, border:'1px solid '+C.parchment, background:C.parchment, fontSize:'0.68rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Stäng</button>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'stro' && (
          <div>
            <SectionTitle icon="📦" title="Logga Strö/Pellets" sub={isAdmin ? 'Admin ser alla loggar' : 'Du ser bara dina egna loggar'} />
            <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.parchment, marginBottom:16 }}>
              <h3 style={{ color:C.bark, marginBottom:16, fontSize:'1rem' }}>Logga förbrukning</h3>
              <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:14 }}>
                <Field label="Häst">
                  <select value={sForm.horse} onChange={e => setSForm(f => ({ ...f, horse: e.target.value }))} style={{ ...inp, width:'100%' }}>
                    <option value="">Välj häst...</option>
                    {(userHorses || visibleHorsesStro).map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </Field>
                <Field label="Datum">
                  <input type="date" value={sForm.date || TODAY_DATE} onChange={e => setSForm(f => ({ ...f, date: e.target.value }))} style={inp} />
                </Field>
                <Field label="🌿 Stallströ (balar)">
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <button onClick={() => setSForm(f => ({ ...f, stroAmount: Math.max(0, f.stroAmount-1) }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer' }}>−</button>
                    <span style={{ fontSize:'1.5rem', fontWeight:'bold', color: sForm.stroAmount > 0 ? C.bark : C.muted, minWidth:32, textAlign:'center' }}>{sForm.stroAmount}</span>
                    <button onClick={() => setSForm(f => ({ ...f, stroAmount: f.stroAmount+1 }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer' }}>+</button>
                  </div>
                </Field>
                <Field label="⚪ Stallpellets (säckar)">
                  <div style={{ display:'flex', alignItems:'center', gap:12 }}>
                    <button onClick={() => setSForm(f => ({ ...f, pelletsAmount: Math.max(0, f.pelletsAmount-1) }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer' }}>−</button>
                    <span style={{ fontSize:'1.5rem', fontWeight:'bold', color: sForm.pelletsAmount > 0 ? C.bark : C.muted, minWidth:32, textAlign:'center' }}>{sForm.pelletsAmount}</span>
                    <button onClick={() => setSForm(f => ({ ...f, pelletsAmount: f.pelletsAmount+1 }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer' }}>+</button>
                  </div>
                </Field>
              </div>
              {sOk && <div style={{ background:'#e8f5e8', border:'1.5px solid '+C.moss, borderRadius:8, padding:'10px 14px', marginBottom:12, marginTop:12, fontSize:'0.9rem', color:C.forest }}>✓ Loggat!</div>}
              <button onClick={submitStro} disabled={sForm.stroAmount===0 && sForm.pelletsAmount===0} style={{ width:'100%', padding:'14px', borderRadius:9, border:'none', background: (sForm.stroAmount > 0 || sForm.pelletsAmount > 0) ? C.gold : C.parchment, color:C.bark, fontFamily:'Georgia,serif', fontSize:'1rem', fontWeight:'bold', cursor: (sForm.stroAmount > 0 || sForm.pelletsAmount > 0) ? 'pointer' : 'default', marginTop:12, opacity: (sForm.stroAmount > 0 || sForm.pelletsAmount > 0) ? 1 : 0.5 }}>Spara logg</button>
            </div>
            {isAdmin && (
              <div style={{ background:'#fff', borderRadius:12, padding:'14px 18px', border:'1.5px solid '+C.parchment, marginBottom:16 }}>
                <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:8, fontWeight:'bold', textTransform:'uppercase' }}>Filtrera på häst</div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                  <button onClick={() => setStroFilterHorses([])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(stroFilterHorses.length===0 ? C.moss : C.parchment), background: stroFilterHorses.length===0 ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: stroFilterHorses.length===0 ? C.forest : C.bark, fontWeight: stroFilterHorses.length===0 ? 'bold' : 'normal' }}>Alla</button>
                  {visibleHorsesStro.map(h => {
                    const active = stroFilterHorses.includes(h)
                    return <button key={h} onClick={() => setStroFilterHorses(prev => active ? prev.filter(x=>x!==h) : [...prev, h])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(active ? C.moss : C.parchment), background: active ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: active ? C.forest : C.bark, fontWeight: active ? 'bold' : 'normal' }}>🐴 {h}</button>
                  })}
                </div>
              </div>
            )}
            <MonthNavigator month={stroMonth} setMonth={setStroMonth} />
            {(() => {
              const monthPrefix = stroMonth.year + '-' + String(stroMonth.month + 1).padStart(2, '0')
              const monthFiltered = stroLog.filter(l => l.date && l.date.startsWith(monthPrefix))
              const filtered = stroFilterHorses.length > 0 ? monthFiltered.filter(l => stroFilterHorses.includes(l.horse)) : monthFiltered
              const stroTotal = filtered.filter(l => l.item === 'Stallströ').reduce((s, l) => s + l.amount, 0)
              const pelletsTotal = filtered.filter(l => l.item === 'Stallpellets').reduce((s, l) => s + l.amount, 0)
              return (
                <>
                  <div style={{ display:'flex', gap:12, marginBottom:14, flexWrap:'wrap' }}>
                    <div style={{ background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, display:'flex', alignItems:'center', gap:8 }}>
                      <span style={{ fontSize:'0.78rem', color:C.muted }}>🌿 Stallströ:</span>
                      <span style={{ fontWeight:'bold', color:C.bark, fontSize:'1rem' }}>{stroTotal} bal{stroTotal !== 1 ? 'ar' : ''}</span>
                    </div>
                    <div style={{ background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, display:'flex', alignItems:'center', gap:8 }}>
                      <span style={{ fontSize:'0.78rem', color:C.muted }}>⚪ Stallpellets:</span>
                      <span style={{ fontWeight:'bold', color:C.bark, fontSize:'1rem' }}>{pelletsTotal} säck{pelletsTotal !== 1 ? 'ar' : ''}</span>
                    </div>
                  </div>
                  <h3 style={{ color:C.bark, marginBottom:12, fontSize:'1rem' }}>Logghistorik {!isAdmin && <span style={{ fontSize:'0.72rem', color:C.muted, fontWeight:'normal' }}>(bara dina)</span>}{isAdmin && stroFilterHorses.length > 0 && <span style={{ fontSize:'0.72rem', color:C.moss, fontWeight:'normal' }}> ({stroFilterHorses.join(', ')})</span>}</h3>
                  <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                    {filtered.map(l => (
                      <div key={l.id} style={{ background: editId===l.id ? '#fffaf0' : '#fff', border:'1.5px solid '+(editId===l.id ? C.gold : C.parchment), borderRadius:10, padding:'13px 14px' }}>
                        {editId===l.id ? (
                          <div>
                            <div style={{ display:'flex', gap:8, marginBottom:10, flexWrap:'wrap' }}>
                              <input value={editData.name} onChange={e => setEditData(d => ({ ...d, name: e.target.value }))} style={{ ...inp, flex:1, minWidth:80 }} />
                              <select value={editData.item} onChange={e => setEditData(d => ({ ...d, item: e.target.value }))} style={{ ...inp, flex:1, minWidth:110 }}>
                                <option>Stallströ</option><option>Stallpellets</option>
                              </select>
                              <select value={editData.horse||''} onChange={e => setEditData(d => ({ ...d, horse: e.target.value }))} style={{ ...inp, flex:1, minWidth:100 }}>
                                <option value="">Välj häst...</option>
                                {(userHorses || visibleHorseNames).map(h => <option key={h} value={h}>{h}</option>)}
                              </select>
                              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                                <button onClick={() => setEditData(d => ({ ...d, amount: Math.max(1,d.amount-1) }))} style={{ background:C.parchment, border:'none', borderRadius:7, width:38, height:38, cursor:'pointer', fontSize:'1rem' }}>−</button>
                                <span style={{ fontWeight:'bold', color:C.bark, minWidth:24, textAlign:'center', fontSize:'1rem' }}>{editData.amount}</span>
                                <button onClick={() => setEditData(d => ({ ...d, amount: d.amount+1 }))} style={{ background:C.parchment, border:'none', borderRadius:7, width:38, height:38, cursor:'pointer', fontSize:'1rem' }}>+</button>
                              </div>
                            </div>
                            <div style={{ display:'flex', gap:8 }}>
                              <button onClick={saveStroEdit} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:C.moss, color:'#fff', cursor:'pointer', fontSize:'0.9rem', fontFamily:'Georgia,serif', fontWeight:'bold' }}>Spara</button>
                              <button onClick={() => setEditId(null)} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid '+C.parchment, background:'#fff', cursor:'pointer', fontSize:'0.9rem', fontFamily:'Georgia,serif' }}>Avbryt</button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                            <div>
                              <span style={{ fontWeight:'bold', fontSize:'0.95rem', color:C.bark }}>{l.horse ? '🐴 '+l.horse : l.name}</span>
                              <span style={{ color:C.muted, fontSize:'0.75rem' }}> · {l.item}{l.horse ? ' · '+l.name : ''}</span>
                              <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:2 }}>{l.date}</div>
                            </div>
                            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                              <span style={{ fontSize:'0.95rem', fontWeight:'bold', color:C.earth }}>{l.amount} {l.item==='Stallströ' ? (l.amount>1?'balar':'bal') : (l.amount>1?'säckar':'säck')}</span>
                              <button onClick={() => { setEditId(l.id); setEditData({ name:l.name, item:l.item, amount:l.amount, horse:l.horse||'' }) }} style={{ background:C.parchment, border:'none', borderRadius:7, width:36, height:36, cursor:'pointer', fontSize:'0.9rem' }}>✏️</button>
                              {isAdmin && <button onClick={() => deleteStro(l.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:36, height:36, cursor:'pointer', fontSize:'0.9rem' }}>🗑️</button>}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                    {filtered.length === 0 && <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem' }}>Inga loggar{stroFilterHorses.length > 0 ? ' för vald häst' : ' ännu'}.</p>}
                  </div>
                </>
              )
            })()}
          </div>
        )}

        {tab === 'ho' && (
          <HoTab isAdmin={isAdmin} isMobile={isMobile} hoLog={hoLog} hoForm={hoForm} setHoForm={setHoForm} hoOk={hoOk}
            hoEditId={hoEditId} setHoEditId={setHoEditId} hoEditData={hoEditData} setHoEditData={setHoEditData}
            submitHo={submitHo} saveHoEdit={saveHoEdit} deleteHo={deleteHo} allowedHorses={userHorses}
            filterHorses={hoFilterHorses} setFilterHorses={setHoFilterHorses}
            hoMonth={hoMonth} setHoMonth={setHoMonth} visibleHorseNames={visibleHorsesHo}
            bulkHoDates={bulkHoDates} setBulkHoDates={setBulkDates} toggleBulkDate={toggleBulkDate}
            submitHoBulk={submitHoBulk} bulkHoMsg={bulkHoMsg} />
        )}

        {tab === 'foder' && (
          <div>
            <SectionTitle icon="🍽️" title={foderLabel} sub={isAdmin ? 'Fyll i foderstat per häst' : 'Du ser din hästs foderstat'} />
            {isAdmin && (
              <div style={{ background:'#fff', borderRadius:12, padding:'14px 18px', border:'1.5px solid '+C.parchment, marginBottom:16 }}>
                <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:8, fontWeight:'bold', textTransform:'uppercase' }}>Filtrera på häst</div>
                <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                  <button onClick={() => setFoderFilterHorses([])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(foderFilterHorses.length===0 ? C.moss : C.parchment), background: foderFilterHorses.length===0 ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: foderFilterHorses.length===0 ? C.forest : C.bark, fontWeight: foderFilterHorses.length===0 ? 'bold' : 'normal' }}>Alla</button>
                  {visibleHorseNames.map(h => {
                    const active = foderFilterHorses.includes(h)
                    return <button key={h} onClick={() => setFoderFilterHorses(prev => active ? prev.filter(x=>x!==h) : [...prev, h])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(active ? C.moss : C.parchment), background: active ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: active ? C.forest : C.bark, fontWeight: active ? 'bold' : 'normal' }}>🐴 {h}</button>
                  })}
                </div>
              </div>
            )}
            <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
              {(foderFilterHorses.length > 0 ? foderHorses.filter(n => foderFilterHorses.includes(n)) : foderHorses).map(name => {
                const hf = foderState[name] || {}
                const canEdit = isAdmin || (userHorses && userHorses.includes(name))
                return (
                  <div key={name} style={{ background:'#fff', borderRadius:12, overflow:'hidden', border:'1.5px solid '+C.parchment }}>
                    <div style={{ background:'#3d1f10', padding:'10px 16px' }}>
                      <span style={{ fontFamily:'Georgia,serif', fontWeight:'bold', color:'#fff', fontSize:'1rem', textTransform:'uppercase', letterSpacing:'0.06em' }}>{name}</span>
                    </div>
                    {isMobile ? (
                      <div style={{ padding:'10px 0 12px' }}>
                        <div style={{ display:'flex', justifyContent:'center', gap:6, marginBottom:8 }} id={'dots-'+name}>
                          {FODER_MEALS.map((meal, mi) => (
                            <div key={meal} style={{ width:6, height:6, borderRadius:'50%', background: mi===0 ? C.moss : C.parchment, transition:'background 0.2s' }} />
                          ))}
                        </div>
                        <div
                          style={{ display:'flex', overflowX:'auto', scrollSnapType:'x mandatory', WebkitOverflowScrolling:'touch', scrollbarWidth:'none', msOverflowStyle:'none' }}
                          onScroll={e => {
                            const el = e.target
                            const idx = Math.round(el.scrollLeft / el.clientWidth)
                            const dotsEl = document.getElementById('dots-'+name)
                            if (dotsEl) {
                              const dots = dotsEl.children
                              for (let i=0; i<dots.length; i++) dots[i].style.background = i===idx ? '#4a6741' : '#ede6d3'
                            }
                          }}
                        >
                          {FODER_MEALS.map((meal, mi) => {
                            const row = hf[meal] || { ho:'', kraft:'', mash:'', ovrigt:'' }
                            return (
                              <div key={meal} style={{ flex:'0 0 100%', scrollSnapAlign:'start', padding:'0 12px 4px' }}>
                                <div style={{ background:C.parchment, padding:'7px 12px', borderRadius:'8px 8px 0 0', fontSize:'0.8rem', fontWeight:'bold', color:C.bark, textTransform:'uppercase', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                                  <span>{meal}</span>
                                  <span style={{ fontSize:'0.65rem', color:C.muted, fontWeight:'normal' }}>{mi+1}/{FODER_MEALS.length}</span>
                                </div>
                                <div style={{ border:'1.5px solid '+C.parchment, borderTop:'none', borderRadius:'0 0 8px 8px', padding:'10px 12px', display:'flex', flexDirection:'column', gap:10, background:'#fff' }}>
                                  {FODER_COLS.map((col, ci) => (
                                    <div key={col}>
                                      <div style={{ fontSize:'0.65rem', color:C.earth, marginBottom:4, textTransform:'uppercase', fontWeight:'bold', letterSpacing:'0.04em' }}>{FODER_COL_LABELS[ci]}</div>
                                      <textarea value={row[col]} onChange={e => canEdit && updateFoder(name, meal, col, e.target.value)} readOnly={!canEdit} placeholder="—" rows={2} style={{ ...inp, padding:'9px 11px', fontSize:'0.92rem', resize:'none', lineHeight:1.5, wordBreak:'break-word', overflowWrap:'break-word', minHeight:44 }} />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <table style={{ width:'100%', borderCollapse:'collapse' }}>
                        <thead>
                          <tr style={{ background:C.parchment }}>
                            <th style={{ padding:'8px 14px', textAlign:'left', fontSize:'0.7rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.06em', color:C.bark, width:110 }}>Mål</th>
                            {FODER_COL_LABELS.map(l => <th key={l} style={{ padding:'8px 10px', textAlign:'left', fontSize:'0.7rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.06em', color:C.bark, borderLeft:'1px solid '+C.cream }}>{l}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {FODER_MEALS.map((meal, mi) => {
                            const row = hf[meal] || { ho:'', kraft:'', mash:'', ovrigt:'' }
                            return (
                              <tr key={meal} style={{ background: mi%2===0 ? '#fff' : C.cream, borderBottom:'1px solid '+C.parchment }}>
                                <td style={{ padding:'8px 14px' }}><span style={{ fontSize:'0.82rem', fontWeight:'bold', color:C.bark }}>{meal}</span></td>
                                {FODER_COLS.map(col => (
                                  <td key={col} style={{ padding:'4px 6px', borderLeft:'1px solid '+C.parchment }}>
                                    <textarea value={row[col]} onChange={e => canEdit && updateFoder(name, meal, col, e.target.value)} readOnly={!canEdit} placeholder="—" rows={2} style={{ width:'100%', padding:'3px 5px', fontSize:'0.75rem', border:'none', background:'transparent', resize:'none', fontFamily:'Georgia,serif', color:C.bark, outline:'none', lineHeight:1.5, minWidth:80 }} />
                                  </td>
                                ))}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'aktivitet' && (
          <div>
            <SectionTitle icon="🐎" title="Hästaktivitet" sub={isAdmin ? 'Veckans aktiviteter per häst' : userHorses ? 'Du kan redigera dina egna hästar' : 'Skrivskyddat'} />
            <WeekNav info={weekLabel(actMonday)} isNow={actOffset===0} onPrev={() => goActWeek(-1)} onNext={() => goActWeek(1)} />
            {isAdmin && (
              <div style={{ background:'#fff', borderRadius:12, padding:'14px 18px', border:'1.5px solid '+C.parchment, marginBottom:16 }}>
                <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:8, fontWeight:'bold', textTransform:'uppercase' }}>Filtrera på häst</div>
                <HorseDropdown label="Hästar" horses={[...ACTIVITY_HORSE_ORDER.filter(h => visibleHorsesAct.includes(h)), ...visibleHorsesAct.filter(h => !ACTIVITY_HORSE_ORDER.includes(h))]} selected={actFilterHorses} onChange={setActFilterHorses} />
              </div>
            )}
            {isAdmin && (
              <div style={{ background:'#fff', borderRadius:12, padding:'14px 18px', border:'1.5px solid '+C.straw, marginBottom:16 }}>
                <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:8, fontWeight:'bold', textTransform:'uppercase' }}>📣 Publicera & notisera</div>
                <HorseDropdown label="Välj hästar att notisera" horses={[...ACTIVITY_HORSE_ORDER.filter(h => visibleHorsesAct.includes(h)), ...visibleHorsesAct.filter(h => !ACTIVITY_HORSE_ORDER.includes(h))]} selected={pubHorses} onChange={setPubHorses} />
                <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:10, flexWrap:'wrap' }}>
                  <button onClick={publiceraAktivitet} disabled={pubBusy || pubHorses.length === 0} style={{ padding:'9px 20px', borderRadius:8, border:'none', background: pubHorses.length === 0 ? C.muted : `linear-gradient(135deg, ${C.forest}, ${C.moss})`, color:C.straw, fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.9rem', cursor: (pubBusy || pubHorses.length === 0) ? 'default' : 'pointer', opacity: pubBusy ? 0.6 : 1 }}>{pubBusy ? 'Publicerar…' : 'Publicera'}</button>
                  {pubMsg && <span style={{ fontSize:'0.82rem', fontWeight:'bold', color: pubMsg.startsWith('✓') ? C.moss : '#b23b2e' }}>{pubMsg}</span>}
                </div>
                <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:6 }}>Skickar en push till medryttarna för de valda hästarna om att veckans aktiviteter är publicerade.</div>
              </div>
            )}
            {(() => {
              const orderedHorses = ACTIVITY_HORSE_ORDER.filter(h => visibleHorsesAct.includes(h))
              const extraHorses = visibleHorsesAct.filter(h => !ACTIVITY_HORSE_ORDER.includes(h))
              const baseHorses = [...orderedHorses, ...extraHorses]
              const topHorses = (ACTIVITY_TOP_BY_EMAIL[(userEmail || '').toLowerCase()] || []).filter(h => baseHorses.includes(h))
              const allActivityHorses = [...topHorses, ...baseHorses.filter(h => !topHorses.includes(h))]
              const displayHorses = !isAdmin && userHorses ? allActivityHorses.filter(h => userHorses.includes(h)) : actFilterHorses.length > 0 ? allActivityHorses.filter(h => actFilterHorses.includes(h)) : allActivityHorses
              return isMobile ? (
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  {displayHorses.map((name, hi) => (
                    <div key={hi} style={{ background:'#fff', borderRadius:12, overflow:'hidden', border:'1.5px solid '+C.parchment }}>
                      <div style={{ background:'#3d1f10', padding:'9px 14px' }}>
                        <span style={{ fontFamily:'Georgia,serif', fontWeight:'bold', color:'#fff', fontSize:'1rem' }}>{name}</span>
                      </div>
                      <div style={{ padding:'10px', display:'flex', flexDirection:'column', gap:6 }}>
                        {DAGAR.map(dag => {
                          const cell = actGrid[name]?.[dag] || { text:'', ansvarig:'' }
                          const isToday = actOffset===0 && dag===TODAY
                          return (
                            <div key={dag} style={{ border:'1px solid '+(isToday ? C.moss : C.parchment), borderRadius:8, overflow:'hidden', background: isToday ? '#f5fbf5' : '#fafafa' }}>
                              <div style={{ padding:'4px 10px', background: isToday ? '#e8f5e8' : C.parchment, fontSize:'0.72rem', fontWeight:'bold', color: isToday ? C.moss : C.bark, textTransform:'uppercase' }}>
                                {dag}{isToday ? ' •' : ''}
                              </div>
                              <div style={{ padding:'6px 8px' }}>
                                <textarea value={cell.text} onChange={e => (isAdmin || (userHorses && userHorses.includes(name))) && updateAct(name, dag, 'text', e.target.value)} readOnly={!isAdmin && !(userHorses && userHorses.includes(name))} placeholder="—" rows={2} style={{ width:'100%', padding:'2px 4px', fontSize:'0.85rem', border:'none', background:'transparent', resize:'none', fontFamily:'Georgia,serif', color:C.bark, outline:'none', lineHeight:1.4 }} />
                                <RiderPicker horseName={name} selected={cell.ansvarig||[]} onChange={val => updateAct(name, dag, 'ansvarig', val)} riderConfig={riderConfig} readOnly={!isAdmin && !(userHorses && userHorses.includes(name))} />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse', minWidth:700 }}>
                    <thead>
                      <tr style={{ background:'#3d1f10' }}>
                        <th style={{ padding:'9px 12px', textAlign:'left', color:'#fff', fontSize:'0.7rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.06em', width:85 }}>Häst</th>
                        {DAGAR.map(d => {
                          const highlight = actOffset===0 && d===TODAY
                          return <th key={d} style={{ padding:'9px 6px', textAlign:'center', fontSize:'0.68rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.04em', color: highlight ? C.gold : '#fff', borderLeft:'1px solid rgba(255,255,255,0.12)' }}>{d.slice(0,3)}{highlight?' •':''}</th>
                        })}
                        <th style={{ padding:'9px 6px', textAlign:'center', color:'#fff', fontSize:'0.68rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.04em', borderLeft:'1px solid rgba(255,255,255,0.12)' }}>Övrigt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayHorses.map((name, hi) => (
                        <tr key={hi} style={{ background: hi%2===0 ? '#fff' : C.cream }}>
                          <td style={{ padding:'5px 8px', borderBottom:'1px solid '+C.parchment, verticalAlign:'top', paddingTop:9 }}>
                            <span style={{ fontFamily:'Georgia,serif', fontWeight:'bold', color:C.bark, fontSize:'0.82rem' }}>{name}</span>
                          </td>
                          {DAGAR.concat(['Övrigt']).map(dag => {
                            const cell = actGrid[name]?.[dag] || { text:'', ansvarig:'' }
                            const highlight = actOffset===0 && dag===TODAY
                            return (
                              <td key={dag} style={{ padding:'3px', borderBottom:'1px solid '+C.parchment, borderLeft:'1px solid '+C.parchment, background: highlight ? 'rgba(74,103,65,0.04)' : 'transparent', verticalAlign:'top', minWidth:85 }}>
                                <textarea value={cell.text} onChange={e => (isAdmin || (userHorses && userHorses.includes(name))) && updateAct(name, dag, 'text', e.target.value)} readOnly={!isAdmin && !(userHorses && userHorses.includes(name))} placeholder="—" rows={2} style={{ width:'100%', padding:'3px 4px', fontSize:'0.67rem', border:'none', background:'transparent', resize:'none', fontFamily:'Georgia,serif', color:C.bark, outline:'none', lineHeight:1.4 }} />
                                {dag !== 'Övrigt' && <RiderPicker horseName={name} selected={cell.ansvarig||[]} onChange={val => updateAct(name, dag, 'ansvarig', val)} riderConfig={riderConfig} readOnly={!isAdmin && !(userHorses && userHorses.includes(name))} />}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            })()}
          </div>
        )}

        {tab === 'dagbok' && (() => {
          const dagbokHorseList = (userHorses || visibleHorseNames.slice().sort((a,b) => a.localeCompare(b,'sv')))
          if (!dagbokHorse && dagbokHorseList.length > 0 && dagbokHorseList[0]) {
            setTimeout(() => setDagbokHorse(dagbokHorseList[0]), 0)
          }
          const weekDates = DAGAR.map((_, i) => {
            const d = new Date(dagbokMonday); d.setDate(dagbokMonday.getDate() + i); return localDateStr(d)
          })
          const entriesForHorse = dagbokEntries.filter(e => e.horse === dagbokHorse)
          const entryByDate = {}
          entriesForHorse.forEach(e => { entryByDate[e.date] = e })
          return (
            <div>
              <SectionTitle icon="📓" title="Dagbok" sub="En anteckning per häst och dag – alla kopplade ser samma dagbok" />
              <div style={{ display:'flex', gap:6, marginBottom:14, overflowX:'auto', paddingBottom:4 }}>
                {dagbokHorseList.map(h => (
                  <button key={h} onClick={() => { setDagbokHorse(h); setDagbokEditDay(null) }}
                    style={{ padding:'7px 14px', borderRadius:20, border: dagbokHorse===h ? '2px solid '+C.moss : '1.5px solid '+C.parchment,
                      background: dagbokHorse===h ? C.moss : '#fff', color: dagbokHorse===h ? '#fff' : C.bark,
                      fontFamily:'Georgia,serif', fontSize:'0.82rem', cursor:'pointer', whiteSpace:'nowrap', fontWeight: dagbokHorse===h ? 'bold' : 'normal' }}>
                    🐴 {h}
                  </button>
                ))}
              </div>
              {dagbokHorse && (
                <>
                  <WeekNav info={weekLabel(dagbokMonday)} isNow={isDagbokThisWeek} onPrev={() => { setDagbokOffset(o => o-1); setDagbokEditDay(null) }} onNext={() => { setDagbokOffset(o => o+1); setDagbokEditDay(null) }} />
                  {isMobile ? (
                    /* ── MOBILE: vertikal lista nedåt ── */
                    <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                      {DAGAR.map((dag, i) => {
                        const dateStr = weekDates[i]
                        const entry = entryByDate[dateStr]
                        const isToday = isDagbokThisWeek && dag === TODAY
                        const isEditing = dagbokEditDay === i
                        const dayDate = new Date(dateStr)
                        return (
                          <div key={i} style={{ background: isToday ? '#f0f7ee' : '#fff', borderRadius:10, border: isToday ? '2px solid '+C.moss : '1.5px solid '+C.parchment, padding:14 }}>
                            <div style={{ fontWeight:'bold', fontSize:'0.85rem', color: isToday ? C.moss : C.bark, fontFamily:'Georgia,serif', marginBottom:6 }}>
                              {DAGAR_SHORT[i]} {dayDate.getDate()}/{dayDate.getMonth()+1}{isToday ? ' •' : ''}
                            </div>
                            {isEditing ? (
                              <DagbokForm key={dagbokHorse+'|'+dateStr}
                                initRyttare={entry?.ryttare||''} initVad={entry?.vad||''} initKandes={entry?.kandes||''} initOvrigt={entry?.ovrigt||''}
                                onSave={async (ryttare, vad, kandes, ovrigt) => { await saveDagbokEntry(dagbokHorse, dateStr, ryttare, vad, kandes, ovrigt); setDagbokEditDay(null) }}
                                isUpdate={!!entry} onCancel={() => setDagbokEditDay(null)} compact
                                riders={getActiveRiders(riderConfig, dagbokHorse, dateStr)} />
                            ) : entry ? (
                              <div style={{ fontSize:'0.82rem', color:C.bark }}>
                                {entry.ryttare && <div style={{ marginBottom:4 }}><strong>Ryttare:</strong> {entry.ryttare}</div>}
                                {entry.vad && <div style={{ marginBottom:4 }}><strong>Vad:</strong> {entry.vad}</div>}
                                {entry.kandes && <div style={{ marginBottom:4 }}><strong>Kändes:</strong> {entry.kandes}</div>}
                                {entry.ovrigt && <div style={{ marginBottom:4 }}><strong>Övrigt:</strong> {entry.ovrigt}</div>}
                                <div style={{ fontSize:'0.68rem', color:C.muted, marginTop:6, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                                  <span>— {entry.name}</span>
                                  <div style={{ display:'flex', gap:6 }}>
                                    <button onClick={() => setDagbokEditDay(i)} style={{ background:C.parchment, border:'none', borderRadius:6, padding:'4px 10px', fontSize:'0.72rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>✏️ Redigera</button>
                                    <button onClick={() => { if (window.confirm('Ta bort dagboksanteckningen?')) deleteDagbokEntry(entry.id) }} style={{ background:'#f7e0dd', border:'none', borderRadius:6, padding:'4px 10px', fontSize:'0.72rem', cursor:'pointer', fontFamily:'Georgia,serif', color:'#a1443b' }}>🗑️ Ta bort</button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                                <span style={{ color:C.muted, fontStyle:'italic', fontSize:'0.78rem' }}>Inget pass</span>
                                <button onClick={() => setDagbokEditDay(i)} style={{ background:C.gold, border:'none', borderRadius:7, padding:'6px 12px', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark, fontWeight:'bold' }}>➕ Skriv</button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    /* ── DESKTOP: full week grid ── */
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:8 }}>
                      {DAGAR.map((dag, i) => {
                        const dateStr = weekDates[i]
                        const entry = entryByDate[dateStr]
                        const isToday = isDagbokThisWeek && dag === TODAY
                        const isEditing = dagbokEditDay === i
                        const dayDate = new Date(dateStr)
                        return (
                          <div key={i} style={{ background: isToday ? '#f0f7ee' : '#fff', borderRadius:10, border: isToday ? '2px solid '+C.moss : '1.5px solid '+C.parchment, padding:12, minHeight:180, display:'flex', flexDirection:'column' }}>
                            <div style={{ fontWeight:'bold', fontSize:'0.82rem', color:C.bark, fontFamily:'Georgia,serif', marginBottom:4, textAlign:'center' }}>
                              {DAGAR_SHORT[i]} {dayDate.getDate()}/{dayDate.getMonth()+1}
                            </div>
                            {isEditing ? (
                              <DagbokForm key={dagbokHorse+'|'+dateStr}
                                initRyttare={entry?.ryttare||''} initVad={entry?.vad||''} initKandes={entry?.kandes||''} initOvrigt={entry?.ovrigt||''}
                                onSave={async (ryttare, vad, kandes, ovrigt) => { await saveDagbokEntry(dagbokHorse, dateStr, ryttare, vad, kandes, ovrigt); setDagbokEditDay(null) }}
                                isUpdate={!!entry} onCancel={() => setDagbokEditDay(null)} compact
                                riders={getActiveRiders(riderConfig, dagbokHorse, dateStr)} />
                            ) : entry ? (
                              <div style={{ flex:1, fontSize:'0.75rem', color:C.bark }}>
                                {entry.ryttare && <div style={{ marginBottom:4 }}><strong>Ryttare:</strong> {entry.ryttare}</div>}
                                {entry.vad && <div style={{ marginBottom:4 }}><strong>Vad:</strong> {entry.vad}</div>}
                                {entry.kandes && <div style={{ marginBottom:4 }}><strong>Kändes:</strong> {entry.kandes}</div>}
                                {entry.ovrigt && <div style={{ marginBottom:4 }}><strong>Övrigt:</strong> {entry.ovrigt}</div>}
                                <div style={{ fontSize:'0.65rem', color:C.muted, marginTop:6 }}>— {entry.name}</div>
                                <div style={{ display:'flex', gap:6, marginTop:6 }}>
                                  <button onClick={() => setDagbokEditDay(i)} style={{ background:C.parchment, border:'none', borderRadius:6, padding:'4px 10px', fontSize:'0.7rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>✏️ Redigera</button>
                                  <button onClick={() => { if (window.confirm('Ta bort dagboksanteckningen?')) deleteDagbokEntry(entry.id) }} style={{ background:'#f7e0dd', border:'none', borderRadius:6, padding:'4px 10px', fontSize:'0.7rem', cursor:'pointer', fontFamily:'Georgia,serif', color:'#a1443b' }}>🗑️ Ta bort</button>
                                </div>
                              </div>
                            ) : (
                              <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
                                <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.75rem', marginBottom:8 }}>Inget pass</p>
                                <button onClick={() => setDagbokEditDay(i)} style={{ background:C.gold, border:'none', borderRadius:7, padding:'6px 12px', fontSize:'0.75rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark, fontWeight:'bold' }}>➕ Skriv</button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
              {!dagbokHorse && <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem', textAlign:'center', marginTop:20 }}>Välj en häst ovan för att se dagboken.</p>}
            </div>
          )
        })()}

        {tab === 'settings' && isAdmin && (
          <SettingsTab userId={userId} riderConfig={riderConfig} setRiderConfig={saveRiderConfig} horseNames={visibleHorseNames} horseConfig={horseConfig} setHorseConfig={saveHorseConfig} isMobile={isMobile} inbetningEnabled={inbetningEnabled} setInbetningEnabled={setInbetningEnabledSave} hagarEnabled={hagarEnabled} setHagarEnabled={setHagarEnabledSave} />
        )}

        {tab === 'export' && isAdmin && (
          <ExportTab stroLog={stroLog} hoLog={hoLog} isMobile={isMobile} userId={userId} horseConfig={horseConfig} />
        )}

        {tab === 'info' && (
          <div>
            <SectionTitle icon="ℹ️" title="Välkommen till Höglanda-appen!" sub="Här hittar du information om hur du använder appen" />
            <NotisCard userId={userId} />
            <div style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.parchment, padding:20, marginBottom:16 }}>
              <h3 style={{ color:C.bark, fontSize:'1rem', margin:'0 0 8px', display:'flex', alignItems:'center', gap:8 }}>
                {isRyttare ? '🏇 Du är inloggad som Medryttare' : '🐴 Du är inloggad som Inackordering'}
              </h3>
              <p style={{ color:C.muted, fontSize:'0.85rem', margin:0, lineHeight:1.6 }}>
                {isRyttare
                  ? 'Som medryttare kan du se schemat, boka paddock, skriva i dagboken, se foderstater samt logga strö- och höförbrukning för din/dina hästar. Du har även tillgång till att se aktivitetsplaneringen som fylls i av Linnea/Jennifer.'
                  : 'Som inackordering kan du se schemat, boka paddock, skriva i dagboken, redigera foderstaten samt logga strö- och höförbrukning för din/dina hästar.'}
              </p>
            </div>
            {[
              { icon:'📅', title:'Schema', text:'Här ser du veckoschemat med alla pass (utsläpp, fodring m.m.). Du kan se vem som är ansvarig för varje pass varje dag. Schemat är skrivskyddat för dig och Familjen Lidström hanterar ändringar.' },
              ...(isRyttare ? [{ icon:'🐎', title:'Aktiviteter', text:'Planera veckans ridaktiviteter för varje häst. Skriv vad som ska göras (t.ex. "Dressyr", "Hoppning", "Uteritt") och vem som är ansvarig.' }] : []),
              { icon:'📓', title:'Dagbok', text:'Skriv dagboksanteckningar om din/dina hästar – hur de mådde, om du märkt något speciellt, eller bara vad ni gjorde.' },
              { icon:'🏟️', title:'Paddock', text:'Boka paddocken. Ersätter tidigare kalkylblad, tryck på ett eller flera tidsfält för att boka. Grönt = ok att rida bredvid, rött = vill vara ensam i paddocken. Observera att du enbart kan boka paddocken fram till kl 18 dagen innan.' },
              { icon:'🍽️', title:'Foderstater', text:'Se och redigera foderstater för din/dina hästar. Här anges hö, kraftfoder, mash och övrig info för varje måltid (morgon, lunch, middag, kväll).' },
              { icon:'📦', title:'Strö', text:'Logga ströförbrukning för din/dina hästar. Välj häst, typ av strö, mängd och datum. Du kan se historiken och följa förbrukningen månad för månad.' },
              { icon:'🌾', title:'Hö', text:'Logga höförbrukning för din/dina hästar. Ange mängd i kg och datum. Historiken visar förbrukningen och du kan följa den per månad.' },
            ].map((item, i) => (
              <div key={i} style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.parchment, padding:'16px 20px', marginBottom:10 }}>
                <h4 style={{ color:C.forest, fontSize:'0.92rem', margin:'0 0 6px', display:'flex', alignItems:'center', gap:8 }}>
                  {item.icon} {item.title}
                </h4>
                <p style={{ color:C.muted, fontSize:'0.82rem', margin:0, lineHeight:1.6 }}>{item.text}</p>
              </div>
            ))}
            <div style={{ background:'linear-gradient(135deg, #e8f5e8, #f0f7e8)', borderRadius:12, border:'1.5px solid '+C.sage, padding:20, marginTop:8 }}>
              <h3 style={{ color:C.forest, fontSize:'1rem', margin:'0 0 10px', display:'flex', alignItems:'center', gap:8 }}>💡 Tips</h3>
              <ul style={{ color:C.bark, fontSize:'0.84rem', margin:0, paddingLeft:20, lineHeight:1.8 }}>
                <li>All data sparas automatiskt om det inte finns någon spara/logga knapp.</li>
                <li>Du ser bara information som rör din/dina egna hästar.</li>
                <li>Har du frågor eller problem? Kontakta Jennifer eller Linnea!</li>
                <li>Appen fungerar på både mobil och dator.</li>
              </ul>
            </div>
          </div>
        )}

        {tab === 'lastbil' && <LastbilTab allLastbil={allLastbil} saveLastbil={saveLastbil} userId={userId} myName={myName} isMobile={isMobile} />}
        {tab === 'paddock' && (
          <div>
            <SectionTitle icon="🏟️" title="Paddockbokning" sub={isMobile ? 'Tryck för att markera tidsfält' : 'Klicka och dra – grön = ok att rida bredvid, röd = ensam'} />
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, marginBottom:12 }}>
              <button onClick={() => goMonth(-1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>‹</button>
              <div style={{ textAlign:'center' }}>
                <div style={{ fontWeight:'bold', fontSize:'1rem', color:C.bark, fontFamily:'Georgia,serif' }}>{MONTHS_SV[paddockMonth.month]} {paddockMonth.year}</div>
                {paddockMonth.year===now.getFullYear() && paddockMonth.month===now.getMonth() && <div style={{ fontSize:'0.68rem', color:C.moss, fontWeight:'bold' }}>Aktuell månad</div>}
              </div>
              <button onClick={() => goMonth(1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>›</button>
            </div>
            {selection.size > 0 && (
              <div style={{ display:'flex', alignItems:'center', gap:8, background:C.bark, borderRadius:10, padding:'10px 14px', marginBottom:12, flexWrap:'wrap' }}>
                <span style={{ color:C.straw, fontSize:'0.85rem', fontWeight:'bold' }}>{selection.size} valda</span>
                <button onClick={openBookModal} style={{ background: selectionHasUnbookable() ? C.muted : C.moss, color:'#fff', border:'none', borderRadius:7, padding:'8px 14px', cursor:'pointer', fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.85rem' }}>✏️ Boka</button>
                <button onClick={deleteMultiBooking} style={{ background:'#c62828', color:'#fff', border:'none', borderRadius:7, padding:'8px 14px', cursor:'pointer', fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.85rem' }}>🗑️ Ta bort</button>
                <button onClick={clearSelection} style={{ background:'transparent', color:C.straw, border:'1px solid rgba(200,169,110,0.4)', borderRadius:7, padding:'8px 12px', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.85rem', marginLeft:'auto' }}>✕</button>
              </div>
            )}
            <div style={{ overflowX:'auto', borderRadius:10, border:'1.5px solid '+C.parchment, maxHeight: isMobile ? '60vh' : '70vh', overflowY:'auto' }}
              onMouseLeave={onDragEnd} onMouseUp={onDragEnd}
              onMouseDown={e => { if (isMobile) return; const td = e.target.closest('td[data-dk]'); if (!td) return; onCellMouseDown(e, td.dataset.dk, td.dataset.slot) }}
              onMouseOver={e => { if (isMobile || !isDragging.current) return; const td = e.target.closest('td[data-dk]'); if (!td) return; onCellMouseEnter(td.dataset.dk, td.dataset.slot) }}
              onClick={e => { if (!isMobile) return; const td = e.target.closest('td[data-dk]'); if (!td) return; toggleCell(td.dataset.dk, td.dataset.slot) }}
            >
              <table style={{ borderCollapse:'collapse', minWidth: 80 + PADDOCK_SLOTS.length * (isMobile ? 44 : 58) }}>
                <thead>
                  <tr style={{ background:'#3d1f10', position:'sticky', top:0, zIndex:10 }}>
                    <th style={{ padding:'8px 10px', textAlign:'left', color:'#fff', fontSize:'0.72rem', fontWeight:'bold', textTransform:'uppercase', whiteSpace:'nowrap', position:'sticky', left:0, background:'#3d1f10', zIndex:11, minWidth:isMobile?60:80 }}>Datum</th>
                    {PADDOCK_SLOTS.map(s => <th key={s} style={{ padding:'5px 2px', textAlign:'center', color:'#fff', fontSize: isMobile ? '0.55rem' : '0.68rem', fontWeight:'bold', borderLeft:'1px solid rgba(255,255,255,0.12)', whiteSpace:'nowrap', minWidth: isMobile ? 44 : 58, lineHeight:1.2 }}><div>{s.split('-')[0]}</div><div style={{ fontSize: isMobile ? '0.5rem' : '0.6rem', fontWeight:'bold' }}>{s.split('-')[1]}</div></th>)}
                  </tr>
                </thead>
                <tbody>
                  {getDaysInMonth(paddockMonth.year, paddockMonth.month).map((day, di) => {
                    const dk = dateKey(day); const isToday = dk === TODAY_DATE; const daySlots = paddockGrid[dk] || {}
                    return (
                      <tr key={dk} style={{ background: isToday ? 'rgba(74,103,65,0.07)' : di%2===0 ? '#fff' : C.cream }}>
                        <td style={{ padding: isMobile ? '4px 6px' : '5px 8px', fontSize: isMobile ? '0.6rem' : '0.72rem', fontWeight: isToday ? 'bold' : 'normal', color: isToday ? C.moss : C.bark, whiteSpace:'nowrap', borderBottom:'1px solid '+C.parchment, position:'sticky', left:0, background: isToday ? '#f0f7ee' : di%2===0 ? '#fff' : C.cream, zIndex:5, borderRight:'1.5px solid '+C.parchment }}>
                          {day.getDate() + ' ' + MONTHS_SHORT[day.getMonth()]}{!isMobile && ' ' + ['Sön','Mån','Tis','Ons','Tor','Fre','Lör'][day.getDay()]}{isToday ? ' ●' : ''}
                        </td>
                        {PADDOCK_SLOTS.map(slot => {
                          const booking = daySlots[slot]; const ck = cellKey(dk, slot); const isSel = selection.has(ck)
                          return (
                            <td key={slot} data-dk={dk} data-slot={slot}
                              style={{ padding:'2px', borderLeft:'1px solid '+C.parchment, borderBottom:'1px solid '+C.parchment, cursor:'pointer', minWidth: isMobile ? 36 : 48, height: isMobile ? 28 : 30, userSelect:'none', outline: isSel ? '2px solid #1976d2' : 'none', outlineOffset:'-2px', opacity: !canBookDate(dk) && !booking ? 0.4 : 1 }}>
                              {booking ? (
                                <div style={{ background: isSel ? (booking.type==='grön' ? '#81c784' : '#e57373') : (booking.type==='grön' ? '#c8e6c9' : '#ffcdd2'), borderRadius:3, height:'100%', display:'flex', alignItems:'center', justifyContent:'center', padding:'0 1px', pointerEvents:'none' }}>
                                  <span style={{ fontSize: isMobile ? '0.45rem' : '0.58rem', fontWeight:'bold', color: booking.type==='grön' ? '#2d6a2d' : '#c62828', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth: isMobile ? 32 : 44, pointerEvents:'none' }}>{booking.name}</span>
                                </div>
                              ) : (
                                <div style={{ background: isSel ? 'rgba(25,118,210,0.15)' : 'transparent', borderRadius:3, height:'100%', pointerEvents:'none' }} />
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {bookModal && (
              <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:100, display:'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent:'center', padding: isMobile ? 0 : 20 }} onClick={() => setBookModal(false)}>
                <div style={{ background:C.cream, borderRadius: isMobile ? '18px 18px 0 0' : 14, padding: isMobile ? '24px 20px 32px' : 24, maxWidth:380, width:'100%', boxShadow:'0 -8px 40px rgba(0,0,0,0.25)', border:'1.5px solid '+C.straw }} onClick={e => e.stopPropagation()}>
                  <h3 style={{ color:C.bark, fontFamily:'Georgia,serif', marginBottom:4, fontSize:'1.1rem' }}>Boka {selection.size} tidsfält</h3>
                  <p style={{ fontSize:'0.78rem', color:C.muted, marginBottom:18 }}>Välj namn och typ.</p>
                  <Field label="Namn"><input value={bookName} onChange={e => setBookName(e.target.value)} placeholder="Ditt namn..." style={inp} autoFocus /></Field>
                  <Field label="Typ">
                    <div style={{ display:'flex', gap:10 }}>
                      {['grön','röd'].map(t => (
                        <label key={t} style={{ flex:1, padding:'13px 10px', borderRadius:9, cursor:'pointer', border:'2px solid '+(bookType===t ? (t==='grön' ? '#4a7c41' : '#c62828') : C.parchment), background: bookType===t ? (t==='grön' ? '#e8f5e8' : '#fce8e8') : '#fff', display:'flex', alignItems:'center', justifyContent:'center', gap:6, fontSize:'0.88rem', fontWeight:'bold', color: t==='grön' ? '#2d6a2d' : '#c62828' }}>
                          <input type="radio" checked={bookType===t} onChange={() => setBookType(t)} style={{ display:'none' }} />
                          {t==='grön' ? '🟢 Ok bredvid' : '🔴 Ensam'}
                        </label>
                      ))}
                    </div>
                  </Field>
                  <div style={{ display:'flex', gap:10, marginTop:10 }}>
                    <button onClick={saveMultiBooking} style={{ flex:2, padding:'14px', borderRadius:9, border:'none', background:C.moss, color:'#fff', fontFamily:'Georgia,serif', fontWeight:'bold', cursor:'pointer', fontSize:'1rem' }}>Spara</button>
                    <button onClick={() => setBookModal(false)} style={{ flex:1, padding:'14px', borderRadius:9, border:'1px solid '+C.parchment, background:'#fff', fontFamily:'Georgia,serif', cursor:'pointer', fontSize:'1rem', color:C.bark }}>Avbryt</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'hagar' && hagarEnabled && (
          <div>
            <SectionTitle icon="🐴" title="Hagar" sub={isAdmin ? 'Välj en eller flera hästar per hage i dropdownen' : 'Översikt över hästar i respektive hage. Hagnummer för varje hage är placerad där ingången till hagen finns.'} />
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:20, background:'#fff', borderRadius:12, border:'1.5px solid '+C.straw, padding: isMobile ? 14 : 22 }}>
              <div>
                <img src={hagarSkiss} alt="Skiss över hagar 1-16" style={{ width:'100%', height:'auto', display:'block', background:'#fafaf5', borderRadius:8, border:'1px solid '+C.parchment }} />
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                {Array.from({ length: 16 }, (_, i) => i + 1).map(hage => {
                  const key = String(hage)
                  const assigned = hagarAssignments[key] || []
                  const myHorsesHere = userHorses ? assigned.filter(h => userHorses.includes(h)) : []
                  const highlight = !isAdmin && myHorsesHere.length > 0
                  return (
                    <div key={hage} style={{ border:'2px solid '+(highlight ? C.moss : C.parchment), borderRadius:8, padding:10, background: highlight ? '#eaf3e4' : C.cream, display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, flexWrap:'wrap', boxShadow: highlight ? '0 2px 8px rgba(74,103,65,0.25)' : 'none' }}>
                      <div style={{ fontWeight:'bold', color:C.bark, fontFamily:'Georgia,serif', minWidth:70, display:'flex', alignItems:'center', gap:6 }}>
                        Hage {hage}{highlight && <span title="Din häst står här" style={{ fontSize:'0.7rem', background:C.moss, color:'#fff', padding:'2px 7px', borderRadius:10, fontWeight:'bold' }}>★ Din</span>}
                      </div>
                      {isAdmin ? (
                        <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap', flex:1, justifyContent:'flex-end' }}>
                          <div style={{ fontSize:'0.82rem', color: assigned.length ? C.bark : C.muted, flex:1, textAlign:'right' }}>
                            {assigned.join(', ') || '— inga hästar —'}
                          </div>
                          <HorseDropdown label="Välj" horses={visibleHorseNames} selected={assigned} onChange={(hs) => setHagarHorses(hage, hs)} />
                        </div>
                      ) : (
                        <div style={{ fontSize:'0.85rem', color: assigned.length ? C.bark : C.muted, flex:1, textAlign:'right', fontWeight: highlight ? 'bold' : 'normal' }}>
                          {assigned.join(', ') || '— inga hästar —'}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'inbetning' && inbetningEnabled && (
          <div>
            <SectionTitle icon="🌲" title="Inbetningshagar" sub={isMobile ? 'Tryck för att markera tidsfält' : 'Klicka och dra i samma rad – sammanhängande tider visas som ett block'} />

            {/* Beskrivning + skiss */}
            <div style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.parchment, padding:16, marginBottom:14 }}>
              <p style={{ color:C.bark, fontSize:'0.85rem', margin:'0 0 10px', lineHeight:1.55 }}>
                Det finns fyra inbetningshagar i rad. <strong>Inbetningshage 1</strong> ligger närmast skogen och <strong>Inbetningshage 4</strong> närmast paddocken. Boka i 30-minuters intervall mellan kl 7:00 och 20:00. Bokningar markeras röda och flera tider i rad slås automatiskt ihop till ett block.
              </p>
              <p style={{ color:C.bark, fontSize:'0.85rem', margin:'0 0 10px', lineHeight:1.55 }}>
                Hör gärna av dig till <strong>Jennifer</strong>, <strong>Linnea</strong> eller <strong>Agneta</strong> för råd kring inbetningstakt för just din häst.
              </p>
              <img src={inbetningshagarSkiss} alt="Skiss över inbetningshagar, grushagar och huset" style={{ width:'100%', maxWidth:520, height:'auto', display:'block', margin:'0 auto', background:'#fafaf5', borderRadius:8, border:'1px solid '+C.parchment }} />
            </div>

            {/* Månadsväljare */}
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, marginBottom:12 }}>
              <button onClick={() => goInbMonth(-1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>‹</button>
              <div style={{ textAlign:'center' }}>
                <div style={{ fontWeight:'bold', fontSize:'1rem', color:C.bark, fontFamily:'Georgia,serif' }}>{MONTHS_SV[inbetningMonth.month]} {inbetningMonth.year}</div>
                {inbetningMonth.year===now.getFullYear() && inbetningMonth.month===now.getMonth() && <div style={{ fontSize:'0.68rem', color:C.moss, fontWeight:'bold' }}>Aktuell månad</div>}
              </div>
              <button onClick={() => goInbMonth(1)} style={{ background:C.parchment, border:'none', borderRadius:8, width:40, height:40, fontSize:'1.2rem', cursor:'pointer', color:C.bark }}>›</button>
            </div>

            {inbSelection.size > 0 && (
              <div style={{ display:'flex', alignItems:'center', gap:8, background:C.bark, borderRadius:10, padding:'10px 14px', marginBottom:12, flexWrap:'wrap' }}>
                <span style={{ color:C.straw, fontSize:'0.85rem', fontWeight:'bold' }}>{inbSelection.size} valda</span>
                <button onClick={openInbBookModal} style={{ background: inbSelectionHasUnbookable() ? C.muted : C.moss, color:'#fff', border:'none', borderRadius:7, padding:'8px 14px', cursor:'pointer', fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.85rem' }}>✏️ Boka</button>
                <button onClick={deleteInbBooking} style={{ background:'#c62828', color:'#fff', border:'none', borderRadius:7, padding:'8px 14px', cursor:'pointer', fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'0.85rem' }}>🗑️ Ta bort</button>
                <button onClick={inbClearSelection} style={{ background:'transparent', color:C.straw, border:'1px solid rgba(200,169,110,0.4)', borderRadius:7, padding:'8px 12px', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.85rem', marginLeft:'auto' }}>✕</button>
              </div>
            )}

            {/* En tabell per hage */}
            {INBETNING_HAGAR.map(hage => (
              <div key={hage} style={{ marginBottom:18 }}>
                <h3 style={{ color:C.bark, fontFamily:'Georgia,serif', fontSize:'0.95rem', margin:'0 0 6px', display:'flex', alignItems:'center', gap:8 }}>
                  🌲 Inbetningshage {hage} <span style={{ fontSize:'0.7rem', color:C.muted, fontWeight:'normal' }}>{hage === 1 ? '(närmast skogen)' : hage === 4 ? '(närmast paddocken)' : ''}</span>
                </h3>
                <div style={{ overflowX:'auto', borderRadius:10, border:'1.5px solid '+C.parchment, maxHeight: isMobile ? '50vh' : '60vh', overflowY:'auto' }}
                  onMouseLeave={onInbDragEnd} onMouseUp={onInbDragEnd}
                  onMouseDown={e => { if (isMobile) return; const td = e.target.closest('td[data-dk]'); if (!td) return; onInbMouseDown(e, td.dataset.dk, td.dataset.hage, td.dataset.slot) }}
                  onMouseOver={e => { if (isMobile || !inbDragging.current) return; const td = e.target.closest('td[data-dk]'); if (!td) return; onInbMouseEnter(td.dataset.dk, td.dataset.hage, td.dataset.slot) }}
                  onClick={e => { if (!isMobile) return; const td = e.target.closest('td[data-dk]'); if (!td) return; inbToggleCell(td.dataset.dk, td.dataset.hage, td.dataset.slot) }}
                >
                  <table style={{ borderCollapse:'collapse', minWidth: 80 + INBETNING_SLOTS.length * (isMobile ? 44 : 58) }}>
                    <thead>
                      <tr style={{ background:'#3d1f10', position:'sticky', top:0, zIndex:10 }}>
                        <th style={{ padding:'8px 10px', textAlign:'left', color:'#fff', fontSize:'0.72rem', fontWeight:'bold', textTransform:'uppercase', whiteSpace:'nowrap', position:'sticky', left:0, background:'#3d1f10', zIndex:11, minWidth:isMobile?60:80 }}>Datum</th>
                        {INBETNING_SLOTS.map(s => <th key={s} style={{ padding:'5px 2px', textAlign:'center', color:'#fff', fontSize: isMobile ? '0.55rem' : '0.68rem', fontWeight:'bold', borderLeft:'1px solid rgba(255,255,255,0.12)', whiteSpace:'nowrap', minWidth: isMobile ? 44 : 58, lineHeight:1.2 }}><div>{s.split('-')[0]}</div><div style={{ fontSize: isMobile ? '0.5rem' : '0.6rem', fontWeight:'bold' }}>{s.split('-')[1]}</div></th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {getDaysInMonth(inbetningMonth.year, inbetningMonth.month).map((day, di) => {
                        const dk = dateKey(day); const isToday = dk === TODAY_DATE; const daySlots = inbetningGrid[dk] || {}
                        return (
                          <tr key={dk} style={{ background: isToday ? 'rgba(74,103,65,0.07)' : di%2===0 ? '#fff' : C.cream }}>
                            <td style={{ padding: isMobile ? '4px 6px' : '5px 8px', fontSize: isMobile ? '0.6rem' : '0.72rem', fontWeight: isToday ? 'bold' : 'normal', color: isToday ? C.moss : C.bark, whiteSpace:'nowrap', borderBottom:'1px solid '+C.parchment, position:'sticky', left:0, background: isToday ? '#f0f7ee' : di%2===0 ? '#fff' : C.cream, zIndex:5, borderRight:'1.5px solid '+C.parchment }}>
                              {day.getDate() + ' ' + MONTHS_SHORT[day.getMonth()]}{!isMobile && ' ' + ['Sön','Mån','Tis','Ons','Tor','Fre','Lör'][day.getDay()]}{isToday ? ' ●' : ''}
                            </td>
                            {INBETNING_SLOTS.map((slot, si2) => {
                              const booking = daySlots[hage + '|' + slot]
                              const ck = inbCellKey(dk, hage, slot); const isSel = inbSelection.has(ck)
                              // Visual merge: borders depend on neighbour with same groupId
                              let leftSame = false, rightSame = false
                              if (booking) {
                                const prev = si2 > 0 ? daySlots[hage + '|' + INBETNING_SLOTS[si2-1]] : null
                                const next = si2 < INBETNING_SLOTS.length-1 ? daySlots[hage + '|' + INBETNING_SLOTS[si2+1]] : null
                                leftSame = !!(prev && prev.groupId && prev.groupId === booking.groupId)
                                rightSame = !!(next && next.groupId && next.groupId === booking.groupId)
                              }
                              return (
                                <td key={slot} data-dk={dk} data-hage={hage} data-slot={slot}
                                  style={{ padding: booking ? 0 : '2px', borderLeft:'1px solid '+C.parchment, borderBottom:'1px solid '+C.parchment, cursor:'pointer', minWidth: isMobile ? 36 : 48, height: isMobile ? 28 : 30, userSelect:'none', outline: isSel ? '2px solid #1976d2' : 'none', outlineOffset:'-2px', opacity: !inbCanBookDate(dk) && !booking ? 0.4 : 1 }}>
                                  {booking ? (
                                    <div style={{
                                      background: isSel ? '#e57373' : '#ffcdd2',
                                      borderTopLeftRadius: leftSame ? 0 : 3,
                                      borderBottomLeftRadius: leftSame ? 0 : 3,
                                      borderTopRightRadius: rightSame ? 0 : 3,
                                      borderBottomRightRadius: rightSame ? 0 : 3,
                                      borderLeft: leftSame ? 'none' : '1px solid #c62828',
                                      borderRight: rightSame ? 'none' : '1px solid #c62828',
                                      borderTop:'1px solid #c62828', borderBottom:'1px solid #c62828',
                                      marginLeft: leftSame ? 0 : 2, marginRight: rightSame ? 0 : 2,
                                      height:'100%', display:'flex', alignItems:'center', justifyContent: leftSame ? 'flex-start' : 'center',
                                      padding:'0 2px', pointerEvents:'none', overflow:'hidden'
                                    }}>
                                      {!leftSame && <span style={{ fontSize: isMobile ? '0.5rem' : '0.62rem', fontWeight:'bold', color:'#c62828', whiteSpace:'nowrap', pointerEvents:'none' }}>{booking.name}</span>}
                                    </div>
                                  ) : (
                                    <div style={{ background: isSel ? 'rgba(25,118,210,0.15)' : 'transparent', borderRadius:3, height:'100%', pointerEvents:'none' }} />
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {inbBookModal && (
              <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:100, display:'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent:'center', padding: isMobile ? 0 : 20 }} onClick={() => setInbBookModal(false)}>
                <div style={{ background:C.cream, borderRadius: isMobile ? '18px 18px 0 0' : 14, padding: isMobile ? '24px 20px 32px' : 24, maxWidth:380, width:'100%', boxShadow:'0 -8px 40px rgba(0,0,0,0.25)', border:'1.5px solid '+C.straw }} onClick={e => e.stopPropagation()}>
                  <h3 style={{ color:C.bark, fontFamily:'Georgia,serif', marginBottom:4, fontSize:'1.1rem' }}>Boka {inbSelection.size} tidsfält</h3>
                  <p style={{ fontSize:'0.78rem', color:C.muted, marginBottom:18 }}>Sammanhängande tider i samma hage slås ihop till ett block.</p>
                  <Field label="Namn"><input value={inbBookName} onChange={e => setInbBookName(e.target.value)} placeholder="Ditt namn..." style={inp} autoFocus /></Field>
                  <div style={{ display:'flex', gap:10, marginTop:10 }}>
                    <button onClick={saveInbBooking} style={{ flex:2, padding:'14px', borderRadius:9, border:'none', background:C.moss, color:'#fff', fontFamily:'Georgia,serif', fontWeight:'bold', cursor:'pointer', fontSize:'1rem' }}>Spara</button>
                    <button onClick={() => setInbBookModal(false)} style={{ flex:1, padding:'14px', borderRadius:9, border:'1px solid '+C.parchment, background:'#fff', fontFamily:'Georgia,serif', cursor:'pointer', fontSize:'1rem', color:C.bark }}>Avbryt</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {!isMobile && (
        <footer style={{ textAlign:'center', padding:'20px', color:C.muted, fontSize:'0.72rem', borderTop:'1px solid '+C.parchment, marginTop:20 }}>
          🌿 Höglanda Hästgård · Stallapp
        </footer>
      )}
    </div>
  )
}

const HORSES_SORTED = ['Calle','Celma','Charina','Hippo','Joker','Lova','Maggan','Mini','Selma','Skye','Spot','Spotty','Storm']

function HoTab({ isAdmin, isMobile, hoLog, hoForm, setHoForm, hoOk, hoEditId, setHoEditId, hoEditData, setHoEditData, submitHo, saveHoEdit, deleteHo, allowedHorses, filterHorses, setFilterHorses, hoMonth, setHoMonth, visibleHorseNames, bulkHoDates, setBulkHoDates, toggleBulkDate, submitHoBulk, bulkHoMsg }) {
  const horseList = allowedHorses || visibleHorseNames || HORSES_SORTED
  const monthPrefix = hoMonth.year + '-' + String(hoMonth.month + 1).padStart(2, '0')
  const monthFiltered = hoLog.filter(l => l.date && l.date.startsWith(monthPrefix))
  const filtered = isAdmin && filterHorses.length > 0 ? monthFiltered.filter(l => filterHorses.includes(l.horse)) : monthFiltered
  const hoTotal = r2(filtered.filter(l => l.item === 'Hö').reduce((s, l) => s + l.amount, 0))
  const halmTotal = r2(filtered.filter(l => l.item === 'Halm').reduce((s, l) => s + l.amount, 0))
  return (
    <div>
      <SectionTitle icon="🌾" title="Hö & Halm" sub={isAdmin ? 'Admin ser alla loggar' : 'Du ser bara dina egna loggar'} />
      <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.parchment, marginBottom:16 }}>
        <h3 style={{ color:C.bark, marginBottom:16, fontSize:'1rem' }}>Logga förbrukning</h3>
        <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:14 }}>
          <Field label="Typ">
            <div style={{ display:'flex', gap:8 }}>
              {['Hö','Halm'].map(item => (
                <label key={item} style={{ flex:1, padding:'12px 10px', borderRadius:9, cursor:'pointer', border:'2px solid '+(hoForm.item===item ? C.gold : C.parchment), background: hoForm.item===item ? '#fdf6d8' : '#fff', display:'flex', alignItems:'center', justifyContent:'center', gap:6, fontSize:'0.95rem', fontWeight:'bold', color:C.bark }}>
                  <input type="radio" checked={hoForm.item===item} onChange={() => setHoForm(f => ({ ...f, item }))} style={{ display:'none' }} />
                  {item==='Hö' ? '🌾' : '🌿'} {item}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Häst">
            <select value={hoForm.horse} onChange={e => setHoForm(f => ({ ...f, horse: e.target.value }))} style={{ ...inp, width:'100%' }}>
              <option value="">Välj häst...</option>
              {horseList.map(h => <option key={h} value={h}>{h}</option>)}
            </select>
          </Field>
          <Field label="Datum">
            <input type="date" value={hoForm.date} onChange={e => setHoForm(f => ({ ...f, date: e.target.value }))} style={inp} />
          </Field>
          <Field label="Antal kg">
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <button onClick={() => setHoForm(f => ({ ...f, amount: Math.max(0.25, Math.round((f.amount - 0.25)*100)/100) }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer', flexShrink:0 }}>−</button>
              <input
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                max="50"
                value={hoForm.amount}
                onChange={e => {
                  const v = e.target.value
                  setHoForm(f => ({ ...f, amount: v === '' ? '' : parseFloat(v) }))
                }}
                onBlur={e => {
                  const v = parseFloat(e.target.value)
                  setHoForm(f => ({ ...f, amount: isNaN(v) || v < 0 ? 0 : v }))
                }}
                style={{ flex:1, padding:'11px 10px', borderRadius:8, border:'1.5px solid '+C.parchment, fontSize:'1.1rem', fontFamily:'Georgia,serif', color:C.bark, background:C.cream, outline:'none', textAlign:'center', fontWeight:'bold', width:'100%' }}
              />
              <span style={{ fontSize:'0.95rem', color:C.muted, fontFamily:'Georgia,serif' }}>kg</span>
              <button onClick={() => setHoForm(f => ({ ...f, amount: Math.min(30, Math.round((f.amount + 0.25)*100)/100) }))} style={{ width:46, height:46, borderRadius:9, border:'1.5px solid '+C.parchment, background:C.parchment, fontSize:'1.4rem', cursor:'pointer', flexShrink:0 }}>+</button>
            </div>
          </Field>
        </div>
        {hoOk && <div style={{ background:'#e8f5e8', border:'1.5px solid '+C.moss, borderRadius:8, padding:'10px 14px', marginBottom:12, marginTop:12, fontSize:'0.9rem', color:C.forest }}>✓ Loggat!</div>}
        <button onClick={submitHo} style={{ width:'100%', padding:'14px', borderRadius:9, border:'none', background:C.gold, color:C.bark, fontFamily:'Georgia,serif', fontSize:'1rem', fontWeight:'bold', cursor:'pointer', marginTop:12 }}>Spara</button>
      </div>
      {isAdmin && (
        <div style={{ background:'#fff', borderRadius:12, padding:'14px 18px', border:'1.5px solid '+C.parchment, marginBottom:16 }}>
          <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:8, fontWeight:'bold', textTransform:'uppercase' }}>Filtrera på häst</div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
            <button onClick={() => setFilterHorses([])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(filterHorses.length===0 ? C.moss : C.parchment), background: filterHorses.length===0 ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: filterHorses.length===0 ? C.forest : C.bark, fontWeight: filterHorses.length===0 ? 'bold' : 'normal' }}>Alla</button>
            {(visibleHorseNames || HORSES_SORTED).map(h => {
              const active = filterHorses.includes(h)
              return <button key={h} onClick={() => setFilterHorses(prev => active ? prev.filter(x=>x!==h) : [...prev, h])} style={{ padding:'6px 12px', borderRadius:20, border:'1.5px solid '+(active ? C.moss : C.parchment), background: active ? '#e8f5e8' : '#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color: active ? C.forest : C.bark, fontWeight: active ? 'bold' : 'normal' }}>🐴 {h}</button>
            })}
          </div>
        </div>
      )}
      {isAdmin && (() => {
        const lastDay = new Date(hoMonth.year, hoMonth.month + 1, 0).getDate()
        const days = Array.from({ length: lastDay }, (_, i) => {
          const dd = String(i + 1).padStart(2, '0')
          return monthPrefix + '-' + dd
        })
        const allSelected = days.length > 0 && days.every(d => bulkHoDates.includes(d))
        const selectAll = () => setBulkHoDates(allSelected ? [] : days)
        const selectWeekdays = () => {
          const wd = days.filter(d => { const day = new Date(d).getDay(); return day !== 0 && day !== 6 })
          setBulkHoDates(wd)
        }
        const selectWeekends = () => {
          const we = days.filter(d => { const day = new Date(d).getDay(); return day === 0 || day === 6 })
          setBulkHoDates(we)
        }
        return (
          <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 14 : 18, border:'1.5px solid '+C.gold, marginBottom:16 }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:8, marginBottom:10 }}>
              <h3 style={{ color:C.bark, margin:0, fontSize:'1rem' }}>📅 Massregistrering – samma mängd på flera dagar</h3>
              <span style={{ fontSize:'0.72rem', color:C.muted, fontStyle:'italic' }}>Välj häst, mängd och typ ovan, kryssa sedan i datum</span>
            </div>
            <div style={{ fontSize:'0.8rem', color:C.bark, marginBottom:10, lineHeight:1.5 }}>
              {hoForm.horse ? <>🐴 <strong>{hoForm.horse}</strong></> : <em style={{ color:C.muted }}>Ingen häst vald</em>}
              {' · '}
              <strong>{hoForm.amount} kg {hoForm.item}</strong>
              {' · '}
              {bulkHoDates.length > 0
                ? <span style={{ color:C.forest }}><strong>{bulkHoDates.length}</strong> dag(ar) valda</span>
                : <span style={{ color:C.muted }}>Inga datum valda</span>}
            </div>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:10 }}>
              <button onClick={selectAll} style={{ padding:'6px 12px', borderRadius:18, border:'1.5px solid '+C.parchment, background:'#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>{allSelected ? 'Avmarkera alla' : 'Markera hela månaden'}</button>
              <button onClick={selectWeekdays} style={{ padding:'6px 12px', borderRadius:18, border:'1.5px solid '+C.parchment, background:'#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Endast vardagar</button>
              <button onClick={selectWeekends} style={{ padding:'6px 12px', borderRadius:18, border:'1.5px solid '+C.parchment, background:'#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>Endast helger</button>
              <button onClick={() => setBulkHoDates([])} style={{ padding:'6px 12px', borderRadius:18, border:'1.5px solid '+C.parchment, background:'#fff', fontSize:'0.78rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.earth }}>Rensa val</button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(7, 1fr)', gap:4, marginBottom:12 }}>
              {DAGAR_SHORT.map(d => <div key={d} style={{ textAlign:'center', fontSize:'0.65rem', textTransform:'uppercase', color:C.muted, fontWeight:'bold', padding:'2px 0' }}>{d}</div>)}
              {(() => {
                const firstJsDay = new Date(hoMonth.year, hoMonth.month, 1).getDay()
                const leading = (firstJsDay + 6) % 7 // mon=0
                return Array.from({ length: leading }).map((_, i) => <div key={'pad'+i} />)
              })()}
              {days.map(dateStr => {
                const dayNum = parseInt(dateStr.slice(-2), 10)
                const selected = bulkHoDates.includes(dateStr)
                const jsDay = new Date(dateStr).getDay()
                const isWeekend = jsDay === 0 || jsDay === 6
                return (
                  <button key={dateStr} onClick={() => toggleBulkDate(dateStr)}
                    style={{
                      padding:'10px 0', borderRadius:8,
                      border:'1.5px solid '+(selected ? C.moss : C.parchment),
                      background: selected ? C.moss : (isWeekend ? C.cream : '#fff'),
                      color: selected ? '#fff' : C.bark,
                      fontFamily:'Georgia,serif', fontSize:'0.9rem', fontWeight:'bold',
                      cursor:'pointer', transition:'all 0.1s'
                    }}>
                    {dayNum}
                  </button>
                )
              })}
            </div>
            <button onClick={submitHoBulk} disabled={!hoForm.horse || bulkHoDates.length === 0}
              style={{ width:'100%', padding:'14px', borderRadius:9, border:'none',
                background: (!hoForm.horse || bulkHoDates.length === 0) ? C.parchment : C.gold,
                color:C.bark, fontFamily:'Georgia,serif', fontSize:'1rem', fontWeight:'bold',
                cursor: (!hoForm.horse || bulkHoDates.length === 0) ? 'not-allowed' : 'pointer' }}>
              ✓ Logga {hoForm.amount} kg {hoForm.item} på {bulkHoDates.length || 0} dag(ar){hoForm.horse ? ' för '+hoForm.horse : ''}
            </button>
            <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:8, lineHeight:1.5 }}>
              Varje vald dag skapas som en egen logg och kan ändras eller tas bort i historiken nedan.
            </div>
            {bulkHoMsg && (
              <div style={{ marginTop:10, background:'#fdf6d8', border:'1.5px solid '+C.gold, borderRadius:8, padding:'8px 12px', fontSize:'0.85rem', color:C.bark }}>{bulkHoMsg}</div>
            )}
          </div>
        )
      })()}
      <MonthNavigator month={hoMonth} setMonth={setHoMonth} />
      <div style={{ display:'flex', gap:12, marginBottom:14, flexWrap:'wrap' }}>
        <div style={{ background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:'0.78rem', color:C.muted }}>🌾 Hö:</span>
          <span style={{ fontWeight:'bold', color:C.bark, fontSize:'1rem' }}>{r2(hoTotal)} kg</span>
        </div>
        <div style={{ background:'#fff', borderRadius:10, padding:'10px 16px', border:'1.5px solid '+C.parchment, display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontSize:'0.78rem', color:C.muted }}>🌿 Halm:</span>
          <span style={{ fontWeight:'bold', color:C.bark, fontSize:'1rem' }}>{halmTotal} kg</span>
        </div>
      </div>
      <h3 style={{ color:C.bark, marginBottom:12, fontSize:'1rem' }}>Logghistorik {!isAdmin && <span style={{ fontSize:'0.72rem', color:C.muted, fontWeight:'normal' }}>(bara dina)</span>}{isAdmin && filterHorses.length > 0 && <span style={{ fontSize:'0.72rem', color:C.moss, fontWeight:'normal' }}> ({filterHorses.join(', ')})</span>}</h3>
      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
        {filtered.map(l => (
          <div key={l.id} style={{ background: hoEditId===l.id ? '#fffaf0' : '#fff', border:'1.5px solid '+(hoEditId===l.id ? C.gold : C.parchment), borderRadius:10, padding:'13px 14px' }}>
            {hoEditId===l.id ? (
              <div>
                <div style={{ display:'flex', gap:8, marginBottom:10, flexWrap:'wrap', alignItems:'center' }}>
                  <select value={hoEditData.horse||''} onChange={e => setHoEditData(d => ({ ...d, horse: e.target.value }))} style={{ ...inp, flex:1, minWidth:100 }}>
                    <option value="">Välj häst...</option>
                    {horseList.map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                  <select value={hoEditData.item} onChange={e => setHoEditData(d => ({ ...d, item: e.target.value }))} style={{ ...inp, flex:1, minWidth:80 }}>
                    <option>Hö</option><option>Halm</option>
                  </select>
                  <select value={hoEditData.amount} onChange={e => setHoEditData(d => ({ ...d, amount: parseFloat(e.target.value) }))} style={{ ...inp, flex:1, minWidth:80 }}>
                    {HO_AMOUNTS.map(v => <option key={v} value={v}>{v} kg</option>)}
                  </select>
                  <input type="date" value={hoEditData.date} onChange={e => setHoEditData(d => ({ ...d, date: e.target.value }))} style={{ ...inp, flex:1, minWidth:130 }} />
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <button onClick={saveHoEdit} style={{ flex:1, padding:'10px', borderRadius:8, border:'none', background:C.moss, color:'#fff', cursor:'pointer', fontSize:'0.9rem', fontFamily:'Georgia,serif', fontWeight:'bold' }}>Spara</button>
                  <button onClick={() => setHoEditId(null)} style={{ flex:1, padding:'10px', borderRadius:8, border:'1px solid '+C.parchment, background:'#fff', cursor:'pointer', fontSize:'0.9rem', fontFamily:'Georgia,serif' }}>Avbryt</button>
                </div>
              </div>
            ) : (
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                <div>
                  <span style={{ fontWeight:'bold', fontSize:'0.95rem', color:C.bark }}>{l.horse ? '🐴 '+l.horse : l.name}</span>
                  <span style={{ color:C.muted, fontSize:'0.75rem' }}> · {l.item}{l.horse ? ' · '+l.name : ''}</span>
                  <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:2 }}>{l.date}</div>
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                  <span style={{ fontSize:'1rem', fontWeight:'bold', color:C.earth }}>{r2(l.amount)} kg</span>
                  <button onClick={() => { setHoEditId(l.id); setHoEditData({ item:l.item, amount:l.amount, date:l.date, horse:l.horse||'' }) }} style={{ background:C.parchment, border:'none', borderRadius:7, width:36, height:36, cursor:'pointer', fontSize:'0.9rem' }}>✏️</button>
                  {isAdmin && <button onClick={() => deleteHo(l.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:36, height:36, cursor:'pointer', fontSize:'0.9rem' }}>🗑️</button>}
                </div>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem' }}>Inga loggar{filterHorses.length > 0 ? ' för vald häst' : ' ännu'}.</p>}
      </div>
    </div>
  )
}

function DagbokForm({ initRyttare, initVad, initKandes, initOvrigt, onSave, isUpdate, onCancel, compact, riders }) {
  const [ryttare, setRyttare] = useState(initRyttare || '')
  const [vad, setVad] = useState(initVad)
  const [kandes, setKandes] = useState(initKandes)
  const [ovrigt, setOvrigt] = useState(initOvrigt)
  const [saved, setSaved] = useState(false)
  const rows = compact ? 2 : 3
  const fontSize = compact ? '0.78rem' : '1rem'
  async function handleSave() {
    await onSave(ryttare, vad, kandes, ovrigt)
    setSaved(true); setTimeout(() => setSaved(false), 2000)
  }
  return (
    <div>
      <Field label="Vem red?">
        <select value={ryttare} onChange={e => setRyttare(e.target.value)} style={{ ...inp, fontSize }}>
          <option value="">Välj ryttare...</option>
          {(riders || []).map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Vad gjorde du?">
        <textarea value={vad} onChange={e => setVad(e.target.value)} placeholder="Beskriv passet..." rows={rows} style={{ ...inp, resize:'vertical', fontSize }} />
      </Field>
      <Field label="Hur kändes det?">
        <textarea value={kandes} onChange={e => setKandes(e.target.value)} placeholder="Hur gick det, hur kändes hästen..." rows={rows} style={{ ...inp, resize:'vertical', fontSize }} />
      </Field>
      <Field label="Övriga kommentarer">
        <textarea value={ovrigt} onChange={e => setOvrigt(e.target.value)} placeholder="Eventuella noteringar..." rows={compact ? 1 : 2} style={{ ...inp, resize:'vertical', fontSize }} />
      </Field>
      {saved && <div style={{ background:'#e8f5e8', border:'1.5px solid '+C.moss, borderRadius:8, padding: compact ? '6px 10px' : '10px 14px', marginBottom:8, fontSize:'0.82rem', color:C.forest }}>✓ Sparat!</div>}
      <div style={{ display:'flex', gap:8 }}>
        {onCancel && (
          <button onClick={onCancel} style={{ flex:1, padding: compact ? '8px' : '14px', borderRadius:9, border:'1.5px solid '+C.parchment, background:'#fff', color:C.bark, fontFamily:'Georgia,serif', fontSize: compact ? '0.78rem' : '1rem', cursor:'pointer' }}>Avbryt</button>
        )}
        <button onClick={handleSave} style={{ flex:1, padding: compact ? '8px' : '14px', borderRadius:9, border:'none', background:C.gold, color:C.bark, fontFamily:'Georgia,serif', fontSize: compact ? '0.78rem' : '1rem', fontWeight:'bold', cursor:'pointer' }}>
          {isUpdate ? 'Uppdatera' : 'Spara'}
        </button>
      </div>
    </div>
  )
}

function ExportTab({ stroLog, hoLog, isMobile, userId, horseConfig }) {
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date(); d.setDate(1); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0')
  })
  const [toDate, setToDate] = useState(TODAY_DATE)
  const [selectedHorse, setSelectedHorse] = useState('')
  const [activeSection, setActiveSection] = useState('export')
  const [deliveries, setDeliveries] = useState([])
  const [adjustments, setAdjustments] = useState([])
  const [loadingInv, setLoadingInv] = useState(true)
  const [deliveryForm, setDeliveryForm] = useState({ product:'Stallströ', amount:'', date:TODAY_DATE, note:'' })
  const [adjustForm, setAdjustForm] = useState({ product:'Stallströ', amount:'', reason:'', date:TODAY_DATE })
  const [showDeliveryForm, setShowDeliveryForm] = useState(false)
  const [showAdjustForm, setShowAdjustForm] = useState(false)
  const [invMonth, setInvMonth] = useState('all')

  const PRODUCTS = [
    { id:'Stallströ', label:'🌿 Stallströ', unit:'balar' },
    { id:'Stallpellets', label:'⚪ Stallpellets', unit:'säckar' },
    { id:'Hö', label:'🌾 Hö', unit:'kg' },
    { id:'Halm', label:'🟡 Halm', unit:'kg' },
  ]

  useEffect(() => { loadInventory() }, [])
  async function loadInventory() {
    setLoadingInv(true)
    const [{ data: del }, { data: adj }] = await Promise.all([
      supabase.from('inventory_deliveries').select('*').order('date', { ascending: false }),
      supabase.from('inventory_adjustments').select('*').order('date', { ascending: false })
    ])
    if (del) setDeliveries(del)
    if (adj) setAdjustments(adj)
    setLoadingInv(false)
  }

  async function submitDelivery() {
    if (!deliveryForm.amount || +deliveryForm.amount <= 0) return
    const prod = PRODUCTS.find(p => p.id === deliveryForm.product)
    const { data } = await supabase.from('inventory_deliveries').insert({ product: deliveryForm.product, amount: +deliveryForm.amount, unit: prod.unit, date: deliveryForm.date, note: deliveryForm.note || null, user_id: userId }).select().single()
    if (data) { setDeliveries(p => [data, ...p]); setDeliveryForm({ product:'Stallströ', amount:'', date:TODAY_DATE, note:'' }); setShowDeliveryForm(false) }
  }
  async function submitAdjustment() {
    if (!adjustForm.amount || +adjustForm.amount <= 0) return
    const prod = PRODUCTS.find(p => p.id === adjustForm.product)
    const { data } = await supabase.from('inventory_adjustments').insert({ product: adjustForm.product, amount: +adjustForm.amount, unit: prod.unit, reason: adjustForm.reason || null, date: adjustForm.date, user_id: userId }).select().single()
    if (data) { setAdjustments(p => [data, ...p]); setAdjustForm({ product:'Stallströ', amount:'', reason:'', date:TODAY_DATE }); setShowAdjustForm(false) }
  }
  async function deleteDelivery(id) { await supabase.from('inventory_deliveries').delete().eq('id', id); setDeliveries(p => p.filter(d => d.id !== id)) }
  async function deleteAdjustment(id) { await supabase.from('inventory_adjustments').delete().eq('id', id); setAdjustments(p => p.filter(a => a.id !== id)) }

  function filterInvByMonth(list, dateField='date') {
    if (invMonth === 'all') return list
    return list.filter(item => item[dateField] && item[dateField].substring(0,7) === invMonth)
  }
  function calcBalance(productId) {
    const totalIn = filterInvByMonth(deliveries).filter(d => d.product === productId).reduce((s, d) => s + +d.amount, 0)
    const usageLogs = productId === 'Hö' || productId === 'Halm' ? hoLog : stroLog
    const totalUsed = filterInvByMonth(usageLogs).filter(l => l.item === productId).reduce((s, l) => s + +l.amount, 0)
    const totalAdjusted = filterInvByMonth(adjustments).filter(a => a.product === productId).reduce((s, a) => s + +a.amount, 0)

    // Beräkna ingående saldo från alla föregående månader
    let openingBalance = 0
    if (invMonth !== 'all') {
      const prevDeliveries = deliveries.filter(d => d.product === productId && d.date && d.date.substring(0,7) < invMonth)
      const prevUsage = usageLogs.filter(l => l.item === productId && l.date && l.date.substring(0,7) < invMonth)
      const prevAdjustments = adjustments.filter(a => a.product === productId && a.date && a.date.substring(0,7) < invMonth)
      const prevIn = prevDeliveries.reduce((s, d) => s + +d.amount, 0)
      const prevUsed = prevUsage.reduce((s, l) => s + +l.amount, 0)
      const prevAdj = prevAdjustments.reduce((s, a) => s + +a.amount, 0)
      openingBalance = prevIn - prevUsed - prevAdj
    }

    return {
      totalIn: r2(totalIn),
      totalUsed: r2(totalUsed),
      totalAdjusted: r2(totalAdjusted),
      openingBalance: r2(openingBalance),
      balance: r2(openingBalance + totalIn - totalUsed - totalAdjusted),
    }
  }

  function filterByDate(log) { return log.filter(l => l.date >= fromDate && l.date <= toDate) }
  const stro = filterByDate(stroLog), ho = filterByDate(hoLog)
  const stroByHorse = {}, hoByHorse = {}
  stro.forEach(l => { const h = l.horse || 'Okänd'; stroByHorse[h] = stroByHorse[h] || {}; stroByHorse[h][l.item] = (stroByHorse[h][l.item] || 0) + l.amount })
  ho.forEach(l => { const h = l.horse || 'Okänd'; hoByHorse[h] = hoByHorse[h] || {}; hoByHorse[h][l.item] = (hoByHorse[h][l.item] || 0) + l.amount })
  Object.values(stroByHorse).forEach(items => Object.keys(items).forEach(k => { items[k] = r2(items[k]) }))
  Object.values(hoByHorse).forEach(items => Object.keys(items).forEach(k => { items[k] = r2(items[k]) }))
  const activeForPeriod = (horseConfig || []).filter(h => (!h.from || h.from <= toDate) && (!h.to || h.to >= fromDate)).map(h => h.name)
  const allHorses = [...new Set([...activeForPeriod, ...Object.keys(stroByHorse), ...Object.keys(hoByHorse)])].sort((a,b) => a.localeCompare(b, 'sv'))
  const horseDetail = selectedHorse ? [
    ...stro.filter(l => (l.horse||'Okänd') === selectedHorse).map(l => ({ date:l.date, name:l.name, item:l.item, amount:l.amount, unit: l.item==='Stallströ' ? 'balar' : 'säckar' })),
    ...ho.filter(l => (l.horse||'Okänd') === selectedHorse).map(l => ({ date:l.date, name:l.name, item:l.item, amount:l.amount, unit:'kg' }))
  ].sort((a,b) => a.date.localeCompare(b.date)) : []

  function exportTotalCSV() {
    const rows = [['Häst','Stallströ (balar)','Stallpellets (säckar)','Hö (kg)','Halm (kg)']]
    allHorses.forEach(horse => rows.push([horse, stroByHorse[horse]?.['Stallströ']||0, stroByHorse[horse]?.['Stallpellets']||0, r2(hoByHorse[horse]?.['Hö']||0), r2(hoByHorse[horse]?.['Halm']||0)]))
    exportCSV(rows, 'total-forbrukning-' + fromDate + '-' + toDate + '.csv')
  }
  function exportHorseDetailCSV(horse) {
    const detail = [
      ...stro.filter(l => (l.horse||'Okänd') === horse).map(l => ({ date:l.date, item:l.item, amount:l.amount, unit: l.item==='Stallströ' ? 'balar' : 'säckar' })),
      ...ho.filter(l => (l.horse||'Okänd') === horse).map(l => ({ date:l.date, item:l.item, amount:l.amount, unit:'kg' }))
    ].sort((a,b) => a.date.localeCompare(b.date))

    const rows = []
    rows.push(['Häst:', horse, '', '', ''])
    rows.push(['Datum', 'Produkt', 'Antal', 'Enhet', ''])
    detail.forEach(l => rows.push([l.date, l.item, fmtSv(l.amount), l.unit, '']))
    rows.push(['', '', '', '', ''])

    const monthIdx = parseInt(fromDate.substring(5,7), 10) - 1
    const monthName = MONTHS_SV[monthIdx] || ''
    rows.push(['Sammanfattning', monthName, '', 'Pris/st', 'Totalt'])
    const firstSummaryRow = rows.length + 1 // 1-indexerad rad för första värdesraden under rubriken (kolumn E)

    const summaryItems = [
      { key:'Stallströ',    label:'Stallströ totalt',    unit:'balar',  source:stroByHorse },
      { key:'Stallpellets', label:'Stallpellets totalt', unit:'säckar', source:stroByHorse },
      { key:'Hö',           label:'Hö totalt',           unit:'kg',     source:hoByHorse },
      { key:'Halm',         label:'Halm totalt',         unit:'kg',     source:hoByHorse },
    ]
    summaryItems.forEach(({ key, label, unit, source }) => {
      const qty = source[horse]?.[key] || 0
      if (!qty) return
      const price = EXPORT_PRICES[key]
      const sum = qty * price
      rows.push([label, fmtSv(qty), unit, fmtSv(price), fmtSv(sum)])
    })

    if (MOCKNING_HORSES.includes(horse)) {
      const qty = 1, price = EXPORT_PRICES['Mockning'], sum = qty * price
      rows.push(['Mockning', qty, '', fmtSv(price), fmtSv(sum)])
    }

    rows.push(['Veterinär', '', '', '', ''])
    rows.push(['Övrigt', '', '', '', ''])
    rows.push(['', '', '', '', ''])
    const lastSummaryRow = rows.length // tomraden precis ovanför Total
    rows.push(['Total:', '', '', '', '=SUM(E' + firstSummaryRow + ':E' + lastSummaryRow + ')'])

    exportSemicolonCSV(rows, horse + '-forbrukning-' + fromDate + '-' + toDate + '.csv')
  }

  const btnStyle = { padding:'13px 20px', borderRadius:9, border:'none', color:'#fff', fontFamily:'Georgia,serif', fontSize:'0.92rem', fontWeight:'bold', cursor:'pointer' }
  const thStyle = { padding:'8px 12px', textAlign:'right', fontSize:'0.72rem', fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.05em', color:C.bark }

  return (
    <div>
      <SectionTitle icon="📊" title="Export & Lager" sub="Förbrukningsexport och lagersaldo" />
      <div style={{ display:'flex', gap:8, marginBottom:16 }}>
        {['export','inventory'].map(id => (
          <button key={id} onClick={() => setActiveSection(id)} style={{ flex:1, padding:'12px 16px', borderRadius:10, border:'2px solid '+(activeSection===id ? C.gold : C.parchment), background: activeSection===id ? '#fdf6d8' : '#fff', fontFamily:'Georgia,serif', fontSize:'0.92rem', fontWeight: activeSection===id ? 'bold' : 'normal', color:C.bark, cursor:'pointer' }}>
            {id === 'export' ? '📋 Förbrukning & Export' : '📦 Lagersaldo'}
          </button>
        ))}
      </div>

      {activeSection === 'export' && (<>
        <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.parchment, marginBottom:16 }}>
          <h3 style={{ color:C.bark, marginBottom:14, fontSize:'1rem' }}>Välj period</h3>
          <div style={{ display:'flex', gap:12, flexWrap:'wrap', alignItems:'flex-end' }}>
            <div style={{ flex:'1 1 140px' }}><div style={{ fontSize:'0.72rem', color:C.earth, marginBottom:5, fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.05em' }}>Från</div><input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} style={inp} /></div>
            <div style={{ flex:'1 1 140px' }}><div style={{ fontSize:'0.72rem', color:C.earth, marginBottom:5, fontWeight:'bold', textTransform:'uppercase', letterSpacing:'0.05em' }}>Till</div><input type="date" value={toDate} onChange={e => setToDate(e.target.value)} style={inp} /></div>
          </div>
        </div>
        <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.parchment, marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14, flexWrap:'wrap', gap:8 }}>
            <h3 style={{ color:C.bark, fontSize:'1rem', margin:0 }}>Totalöversikt per häst ({stro.length + ho.length} poster)</h3>
            <button onClick={exportTotalCSV} disabled={allHorses.length===0} style={{ ...btnStyle, background: allHorses.length > 0 ? C.forest : C.muted, fontSize:'0.82rem', padding:'10px 16px' }}>⬇️ Exportera totalöversikt</button>
          </div>
          {allHorses.length === 0 ? <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem' }}>Inga loggar för vald period.</p> : (
            <div style={{ overflowX:'auto' }}>
              <table style={{ width:'100%', borderCollapse:'collapse', minWidth: isMobile ? 300 : 500 }}>
                <thead><tr style={{ background:C.parchment }}>
                  <th style={{ ...thStyle, textAlign:'left' }}>Häst</th><th style={thStyle}>Stallströ (balar)</th><th style={thStyle}>Stallpellets (säckar)</th><th style={thStyle}>Hö (kg)</th><th style={thStyle}>Halm (kg)</th>
                </tr></thead>
                <tbody>
                  {allHorses.map((horse, i) => (
                    <tr key={horse} style={{ background: i%2===0 ? '#fff' : C.cream, borderBottom:'1px solid '+C.parchment, cursor:'pointer' }} onClick={() => setSelectedHorse(selectedHorse === horse ? '' : horse)}>
                      <td style={{ padding:'10px 12px', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>🐴 {horse} {selectedHorse === horse ? '▾' : '▸'}</td>
                      <td style={{ padding:'10px 12px', textAlign:'right', color:C.earth, fontSize:'0.88rem' }}>{stroByHorse[horse]?.['Stallströ'] || '—'}</td>
                      <td style={{ padding:'10px 12px', textAlign:'right', color:C.earth, fontSize:'0.88rem' }}>{stroByHorse[horse]?.['Stallpellets'] || '—'}</td>
                      <td style={{ padding:'10px 12px', textAlign:'right', color:C.earth, fontSize:'0.88rem' }}>{hoByHorse[horse]?.['Hö'] ? r2(hoByHorse[horse]['Hö']) : '—'}</td>
                      <td style={{ padding:'10px 12px', textAlign:'right', color:C.earth, fontSize:'0.88rem' }}>{hoByHorse[horse]?.['Halm'] ? r2(hoByHorse[horse]['Halm']) : '—'}</td>
                    </tr>
                  ))}
                  <tr style={{ background:C.parchment, borderTop:'2px solid '+C.bark }}>
                    <td style={{ padding:'10px 12px', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>Totalt</td>
                    <td style={{ padding:'10px 12px', textAlign:'right', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>{allHorses.reduce((s,h) => s + (stroByHorse[h]?.['Stallströ']||0), 0) || '—'}</td>
                    <td style={{ padding:'10px 12px', textAlign:'right', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>{allHorses.reduce((s,h) => s + (stroByHorse[h]?.['Stallpellets']||0), 0) || '—'}</td>
                    <td style={{ padding:'10px 12px', textAlign:'right', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>{r2(allHorses.reduce((s,h) => s + (hoByHorse[h]?.['Hö']||0), 0)) || '—'}</td>
                    <td style={{ padding:'10px 12px', textAlign:'right', fontWeight:'bold', color:C.bark, fontSize:'0.88rem' }}>{r2(allHorses.reduce((s,h) => s + (hoByHorse[h]?.['Halm']||0), 0)) || '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
        {selectedHorse && (
          <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.gold, marginBottom:16 }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14, flexWrap:'wrap', gap:8 }}>
              <h3 style={{ color:C.bark, fontSize:'1rem', margin:0 }}>🐴 {selectedHorse} — Detaljerad sammanställning</h3>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                <button onClick={() => exportHorseDetailCSV(selectedHorse)} style={{ ...btnStyle, background:C.moss, fontSize:'0.82rem', padding:'10px 16px' }}>⬇️ Exportera {selectedHorse}</button>
                <button onClick={() => setSelectedHorse('')} style={{ ...btnStyle, background:C.parchment, color:C.bark, fontSize:'0.82rem', padding:'10px 16px' }}>✕ Stäng</button>
              </div>
            </div>
            <div style={{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap' }}>
              {stroByHorse[selectedHorse]?.['Stallströ'] && <div style={{ background:C.cream, borderRadius:8, padding:'8px 14px', border:'1px solid '+C.parchment }}><span style={{ fontSize:'0.72rem', color:C.muted }}>🌿 Stallströ: </span><span style={{ fontWeight:'bold', color:C.bark }}>{stroByHorse[selectedHorse]['Stallströ']} balar</span></div>}
              {stroByHorse[selectedHorse]?.['Stallpellets'] && <div style={{ background:C.cream, borderRadius:8, padding:'8px 14px', border:'1px solid '+C.parchment }}><span style={{ fontSize:'0.72rem', color:C.muted }}>⚪ Stallpellets: </span><span style={{ fontWeight:'bold', color:C.bark }}>{stroByHorse[selectedHorse]['Stallpellets']} säckar</span></div>}
              {hoByHorse[selectedHorse]?.['Hö'] && <div style={{ background:C.cream, borderRadius:8, padding:'8px 14px', border:'1px solid '+C.parchment }}><span style={{ fontSize:'0.72rem', color:C.muted }}>🌾 Hö: </span><span style={{ fontWeight:'bold', color:C.bark }}>{r2(hoByHorse[selectedHorse]['Hö'])} kg</span></div>}
              {hoByHorse[selectedHorse]?.['Halm'] && <div style={{ background:C.cream, borderRadius:8, padding:'8px 14px', border:'1px solid '+C.parchment }}><span style={{ fontSize:'0.72rem', color:C.muted }}>🟡 Halm: </span><span style={{ fontWeight:'bold', color:C.bark }}>{r2(hoByHorse[selectedHorse]['Halm'])} kg</span></div>}
            </div>
            {horseDetail.length === 0 ? <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem' }}>Inga poster under vald period.</p> : (
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse', minWidth: isMobile ? 320 : 500 }}>
                  <thead><tr style={{ background:C.parchment }}>
                    <th style={{ ...thStyle, textAlign:'left' }}>Datum</th><th style={{ ...thStyle, textAlign:'left' }}>Produkt</th><th style={thStyle}>Antal</th><th style={{ ...thStyle, textAlign:'left' }}>Enhet</th><th style={{ ...thStyle, textAlign:'left' }}>Av</th>
                  </tr></thead>
                  <tbody>
                    {horseDetail.map((l, i) => (
                      <tr key={i} style={{ background: i%2===0 ? '#fff' : C.cream, borderBottom:'1px solid '+C.parchment }}>
                        <td style={{ padding:'8px 12px', fontSize:'0.85rem', color:C.bark }}>{l.date}</td>
                        <td style={{ padding:'8px 12px', fontSize:'0.85rem', color:C.bark }}>{l.item}</td>
                        <td style={{ padding:'8px 12px', textAlign:'right', fontWeight:'bold', fontSize:'0.88rem', color:C.bark }}>{r2(l.amount)}</td>
                        <td style={{ padding:'8px 12px', fontSize:'0.85rem', color:C.muted }}>{l.unit}</td>
                        <td style={{ padding:'8px 12px', fontSize:'0.85rem', color:C.muted }}>{l.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </>)}

      {activeSection === 'inventory' && (<>
        <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 12 : 16, border:'1.5px solid '+C.parchment, marginBottom:16, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <button onClick={() => {
            if (invMonth === 'all') { const d = new Date(); setInvMonth(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'00')); return }
            const [y,m] = invMonth.split('-').map(Number); const d = new Date(y, m-2, 1)
            setInvMonth(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0'))
          }} style={{ width:40, height:40, borderRadius:10, border:'1.5px solid '+C.parchment, background:C.cream, cursor:'pointer', fontSize:'1.1rem', display:'flex', alignItems:'center', justifyContent:'center', color:C.bark }}>‹</button>
          <div style={{ textAlign:'center', cursor:'pointer' }} onClick={() => setInvMonth('all')}>
            <div style={{ fontFamily:'Georgia,serif', fontWeight:'bold', fontSize:'1.1rem', color:C.bark }}>
              {invMonth === 'all' ? 'Totalt (alla perioder)' : MONTHS_SV[parseInt(invMonth.split('-')[1])-1] + ' ' + invMonth.split('-')[0]}
            </div>
            <div style={{ fontSize:'0.75rem', color: invMonth === 'all' ? C.moss : C.muted }}>
              {invMonth === 'all' ? 'Klicka pilarna för månadsvy' : (() => { const now = new Date(); const cur = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0'); return invMonth === cur ? 'Aktuell månad' : 'Klicka för att visa totalt' })()}
            </div>
          </div>
          <button onClick={() => {
            if (invMonth === 'all') { const d = new Date(); setInvMonth(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0')); return }
            const [y,m] = invMonth.split('-').map(Number); const d = new Date(y, m, 1)
            setInvMonth(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0'))
          }} style={{ width:40, height:40, borderRadius:10, border:'1.5px solid '+C.parchment, background:C.cream, cursor:'pointer', fontSize:'1.1rem', display:'flex', alignItems:'center', justifyContent:'center', color:C.bark }}>›</button>
        </div>
        <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap:12, marginBottom:16 }}>
          {PRODUCTS.map(prod => {
            const bal = calcBalance(prod.id)
            const isLow = bal.balance <= 0
            const r = (n) => Math.round((Number(n) || 0) * 100) / 100
            return (
              <div key={prod.id} style={{ background:'#fff', borderRadius:12, padding:16, border:'1.5px solid '+(isLow ? '#e57373' : C.parchment), position:'relative', minWidth:0, overflow:'hidden' }}>
                {isLow && <div style={{ position:'absolute', top:8, right:8, background:'#c62828', color:'#fff', borderRadius:4, padding:'2px 6px', fontSize:'0.6rem', fontWeight:'bold' }}>⚠ Lågt</div>}
                <div style={{ fontSize:'0.78rem', color:C.muted, marginBottom:4 }}>{prod.label}</div>
                <div style={{ fontSize: isMobile ? '1.4rem' : '1.8rem', fontWeight:'bold', color: isLow ? '#c62828' : C.bark, marginBottom:8, wordBreak:'break-all' }}>{r(bal.balance)}<span style={{ fontSize:'0.7rem', fontWeight:'normal', color:C.muted }}> {prod.unit}</span></div>
                <div style={{ fontSize:'0.7rem', color:C.muted, lineHeight:1.6 }}>
                  {invMonth !== 'all' && <div>📋 Ingående: <strong style={{ color:C.bark }}>{r(bal.openingBalance)}</strong></div>}
                  <div>📦 Inlevererat: <strong style={{ color:C.moss }}>{r(bal.totalIn)}</strong></div>
                  <div>📉 Förbrukat: <strong style={{ color:C.earth }}>{r(bal.totalUsed)}</strong></div>
                  {bal.totalAdjusted > 0 && <div>❌ Svinn: <strong style={{ color:'#c62828' }}>{r(bal.totalAdjusted)}</strong></div>}
                </div>
              </div>
            )
          })}
        </div>
        <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' }}>
          <button onClick={() => { setShowDeliveryForm(!showDeliveryForm); setShowAdjustForm(false) }} style={{ ...btnStyle, background: showDeliveryForm ? C.bark : C.moss, fontSize:'0.88rem', padding:'12px 18px' }}>{showDeliveryForm ? '✕ Stäng' : '📦 Ny leverans'}</button>
          <button onClick={() => { setShowAdjustForm(!showAdjustForm); setShowDeliveryForm(false) }} style={{ ...btnStyle, background: showAdjustForm ? C.bark : '#c62828', fontSize:'0.88rem', padding:'12px 18px' }}>{showAdjustForm ? '✕ Stäng' : '❌ Logga svinn/saknat'}</button>
        </div>
        {showDeliveryForm && (
          <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.moss, marginBottom:16 }}>
            <h3 style={{ color:C.bark, marginBottom:14, fontSize:'1rem' }}>📦 Registrera ny leverans</h3>
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:14 }}>
              <Field label="Produkt">
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  {PRODUCTS.map(p => (<button key={p.id} onClick={() => setDeliveryForm(f => ({ ...f, product: p.id }))} style={{ padding:'10px 14px', borderRadius:8, border:'2px solid '+(deliveryForm.product===p.id ? C.gold : C.parchment), background: deliveryForm.product===p.id ? '#fdf6d8' : '#fff', fontSize:'0.82rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>{p.label}</button>))}
                </div>
              </Field>
              <Field label={'Antal (' + (PRODUCTS.find(p => p.id===deliveryForm.product)?.unit || '') + ')'}>
                <input type="number" min="0" step="0.25" value={deliveryForm.amount} onChange={e => setDeliveryForm(f => ({ ...f, amount: e.target.value }))} placeholder="0" style={{ ...inp, width:'100%' }} />
              </Field>
              <Field label="Datum"><input type="date" value={deliveryForm.date} onChange={e => setDeliveryForm(f => ({ ...f, date: e.target.value }))} style={{ ...inp, width:'100%' }} /></Field>
              <Field label="Notering (valfritt)"><input value={deliveryForm.note} onChange={e => setDeliveryForm(f => ({ ...f, note: e.target.value }))} placeholder="T.ex. leverantör, ordernr..." style={{ ...inp, width:'100%' }} /></Field>
            </div>
            <button onClick={submitDelivery} style={{ width:'100%', padding:'14px', borderRadius:9, border:'none', background:C.moss, color:'#fff', fontFamily:'Georgia,serif', fontSize:'1rem', fontWeight:'bold', cursor:'pointer', marginTop:12 }}>✓ Registrera leverans</button>
          </div>
        )}
        {showAdjustForm && (
          <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid #c62828', marginBottom:16 }}>
            <h3 style={{ color:C.bark, marginBottom:14, fontSize:'1rem' }}>❌ Logga svinn / saknat lager</h3>
            <div style={{ display:'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap:14 }}>
              <Field label="Produkt">
                <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  {PRODUCTS.map(p => (<button key={p.id} onClick={() => setAdjustForm(f => ({ ...f, product: p.id }))} style={{ padding:'10px 14px', borderRadius:8, border:'2px solid '+(adjustForm.product===p.id ? '#c62828' : C.parchment), background: adjustForm.product===p.id ? '#fce8e8' : '#fff', fontSize:'0.82rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.bark }}>{p.label}</button>))}
                </div>
              </Field>
              <Field label={'Antal (' + (PRODUCTS.find(p => p.id===adjustForm.product)?.unit || '') + ')'}>
                <input type="number" min="0" step="0.25" value={adjustForm.amount} onChange={e => setAdjustForm(f => ({ ...f, amount: e.target.value }))} placeholder="0" style={{ ...inp, width:'100%' }} />
              </Field>
              <Field label="Datum"><input type="date" value={adjustForm.date} onChange={e => setAdjustForm(f => ({ ...f, date: e.target.value }))} style={{ ...inp, width:'100%' }} /></Field>
              <Field label="Anledning (valfritt)"><input value={adjustForm.reason} onChange={e => setAdjustForm(f => ({ ...f, reason: e.target.value }))} placeholder="T.ex. skadade balar, felräkning..." style={{ ...inp, width:'100%' }} /></Field>
            </div>
            <button onClick={submitAdjustment} style={{ width:'100%', padding:'14px', borderRadius:9, border:'none', background:'#c62828', color:'#fff', fontFamily:'Georgia,serif', fontSize:'1rem', fontWeight:'bold', cursor:'pointer', marginTop:12 }}>✓ Logga svinn</button>
          </div>
        )}
        <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid '+C.parchment, marginBottom:16 }}>
          <h3 style={{ color:C.bark, marginBottom:14, fontSize:'1rem' }}>Leveranshistorik</h3>
          {loadingInv ? <p style={{ color:C.muted }}>Laddar...</p> : deliveries.length === 0 ? <p style={{ color:C.muted, fontStyle:'italic', fontSize:'0.85rem' }}>Inga leveranser registrerade.</p> : (
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {deliveries.map(d => {
                const prod = PRODUCTS.find(p => p.id === d.product)
                return (
                  <div key={d.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 12px', background:C.cream, borderRadius:8, border:'1px solid '+C.parchment }}>
                    <div>
                      <span style={{ fontWeight:'bold', color:C.bark, fontSize:'0.9rem' }}>{prod?.label || d.product}</span>
                      <span style={{ color:C.earth, fontSize:'0.85rem' }}> — {d.amount} {d.unit}</span>
                      {d.note && <span style={{ color:C.muted, fontSize:'0.75rem' }}> · {d.note}</span>}
                      <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:2 }}>{d.date}</div>
                    </div>
                    <button onClick={() => deleteDelivery(d.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:34, height:34, cursor:'pointer', fontSize:'0.85rem' }}>🗑️</button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {adjustments.length > 0 && (
          <div style={{ background:'#fff', borderRadius:12, padding: isMobile ? 16 : 22, border:'1.5px solid #e57373', marginBottom:16 }}>
            <h3 style={{ color:C.bark, marginBottom:14, fontSize:'1rem' }}>Svinn / Saknat</h3>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {adjustments.map(a => {
                const prod = PRODUCTS.find(p => p.id === a.product)
                return (
                  <div key={a.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'10px 12px', background:'#fff8f8', borderRadius:8, border:'1px solid #e57373' }}>
                    <div>
                      <span style={{ fontWeight:'bold', color:'#c62828', fontSize:'0.9rem' }}>{prod?.label || a.product}</span>
                      <span style={{ color:C.earth, fontSize:'0.85rem' }}> — {a.amount} {a.unit}</span>
                      {a.reason && <span style={{ color:C.muted, fontSize:'0.75rem' }}> · {a.reason}</span>}
                      <div style={{ fontSize:'0.72rem', color:C.muted, marginTop:2 }}>{a.date}</div>
                    </div>
                    <button onClick={() => deleteAdjustment(a.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:34, height:34, cursor:'pointer', fontSize:'0.85rem' }}>🗑️</button>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </>)}
      <p style={{ color:C.muted, fontSize:'0.75rem', marginTop:10 }}>CSV öppnas direkt i Excel/Numbers. UTF-8 med BOM.</p>
    </div>
  )
}

function SettingsTab({ userId, riderConfig, setRiderConfig, horseNames, horseConfig, setHorseConfig, isMobile, inbetningEnabled, setInbetningEnabled, hagarEnabled, setHagarEnabled }) {
  const [newName, setNewName] = useState({})
  const [newFrom, setNewFrom] = useState({})
  const [newTo, setNewTo] = useState({})
  const [newHorseName, setNewHorseName] = useState('')
  const [newHorseFrom, setNewHorseFrom] = useState('')
  const [newHorseTo, setNewHorseTo] = useState('')
  const [showEndedHorses, setShowEndedHorses] = useState(false)
  const today = TODAY_DATE

  function horseStatusLabel(h) {
    // Month-level: check if current month is within range
    const now = stockholmNowDate()
    const monthStart = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-01'
    const lastDay = new Date(now.getFullYear(), now.getMonth()+1, 0).getDate()
    const monthEnd = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(lastDay).padStart(2,'0')
    if (h.from && h.from > monthEnd) return { text:'Ej börjat', color:'#c49a2a', bg:'#fdf6d8' }
    if (h.to && h.to < monthStart) return { text:'Avslutad', color:'#d9534f', bg:'#fce8e8' }
    return { text:'Aktiv', color:'#4a6741', bg:'#e8f5e8' }
  }

  function statusLabel(r) {
    if (r.to && r.to < today) return { text:'Avslutad', color:'#d9534f', bg:'#fce8e8' }
    if (r.from && r.from > today) return { text:'Ej börjat', color:'#c49a2a', bg:'#fdf6d8' }
    return { text:'Aktiv', color:'#4a6741', bg:'#e8f5e8' }
  }
  function addRider(horse) {
    const name = (newName[horse] || '').trim(); if (!name) return
    const entry = { id: Math.random().toString(36).slice(2), name, from: newFrom[horse]||'', to: newTo[horse]||'' }
    setRiderConfig({ ...riderConfig, [horse]: [...(riderConfig[horse]||[]), entry] })
    setNewName(p => ({ ...p, [horse]:'' })); setNewFrom(p => ({ ...p, [horse]:'' })); setNewTo(p => ({ ...p, [horse]:'' }))
  }
  function addHorse() {
    const name = newHorseName.trim(); if (!name) return
    if (horseConfig.some(h => h.name.toLowerCase() === name.toLowerCase())) { alert('Hästen finns redan!'); return }
    const entry = { id: Math.random().toString(36).slice(2), name, from: newHorseFrom||'', to: newHorseTo||'' }
    setHorseConfig([...horseConfig, entry])
    setNewHorseName(''); setNewHorseFrom(''); setNewHorseTo('')
  }
  function updateHorse(id, field, value) {
    setHorseConfig(horseConfig.map(h => h.id === id ? { ...h, [field]: value } : h))
  }
  function removeHorse(id) {
    if (!confirm('Är du säker på att du vill ta bort denna häst? Hästens data (foderstat, loggar etc) bevaras.')) return
    setHorseConfig(horseConfig.filter(h => h.id !== id))
  }
  const si = { padding:'10px 12px', borderRadius:8, border:'1.5px solid #ede6d3', fontSize:'0.9rem', fontFamily:'Georgia,serif', color:'#3d2b1a', background:'#f7f2e8', outline:'none' }

  const activeHorses = horseConfig.filter(h => horseStatusLabel(h).text !== 'Avslutad')
  const endedHorses = horseConfig.filter(h => horseStatusLabel(h).text === 'Avslutad')

  return (
    <div>
      <SectionTitle icon="⚙️" title="Inställningar" sub="Hantera hästar och ryttare med start- och slutdatum" />
      <NotisCard userId={userId} />

      {/* ── FUNKTIONS-FLAGGOR ── */}
      <div style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.straw, padding: isMobile ? 16 : 22, marginBottom:24 }}>
        <h3 style={{ color:C.bark, fontFamily:'Georgia,serif', fontSize:'1.05rem', marginBottom:4, display:'flex', alignItems:'center', gap:8 }}>🧩 Funktioner</h3>
        <p style={{ color:C.muted, fontSize:'0.75rem', marginBottom:14 }}>Aktivera eller inaktivera flikar tillfälligt för säsong/period.</p>
        <label style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', background:C.cream, borderRadius:10, border:'1px dashed '+C.straw, cursor:'pointer' }}>
          <input type="checkbox" checked={!!inbetningEnabled} onChange={e => setInbetningEnabled && setInbetningEnabled(e.target.checked)} style={{ width:20, height:20, cursor:'pointer' }} />
          <div style={{ flex:1 }}>
            <div style={{ fontSize:'0.95rem', fontWeight:'bold', color:C.bark }}>🌲 Inbetningshagar</div>
            <div style={{ fontSize:'0.75rem', color:C.muted, marginTop:2 }}>Visar fliken där 4 inbetningshagar kan bokas i 30-min intervall (7–20).</div>
          </div>
          <span style={{ fontSize:'0.7rem', fontWeight:'bold', color: inbetningEnabled ? '#4a6741' : '#9a8a6a', background: inbetningEnabled ? '#e8f5e8' : '#f0ece0', padding:'4px 10px', borderRadius:6 }}>{inbetningEnabled ? 'Aktiverad' : 'Inaktiv'}</span>
        </label>
        <label style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 14px', background:C.cream, borderRadius:10, border:'1px dashed '+C.straw, cursor:'pointer', marginTop:10 }}>
          <input type="checkbox" checked={!!hagarEnabled} onChange={e => setHagarEnabled && setHagarEnabled(e.target.checked)} style={{ width:20, height:20, cursor:'pointer' }} />
          <div style={{ flex:1 }}>
            <div style={{ fontSize:'0.95rem', fontWeight:'bold', color:C.bark }}>🐴 Hagar</div>
            <div style={{ fontSize:'0.75rem', color:C.muted, marginTop:2 }}>Visar fliken med hagskiss där hästar kan tilldelas hage 1–14.</div>
          </div>
          <span style={{ fontSize:'0.7rem', fontWeight:'bold', color: hagarEnabled ? '#4a6741' : '#9a8a6a', background: hagarEnabled ? '#e8f5e8' : '#f0ece0', padding:'4px 10px', borderRadius:6 }}>{hagarEnabled ? 'Aktiverad' : 'Inaktiv'}</span>
        </label>
      </div>


      {/* ── HORSE MANAGEMENT ── */}
      <div style={{ background:'#fff', borderRadius:12, border:'1.5px solid '+C.straw, padding: isMobile ? 16 : 22, marginBottom:24 }}>
        <h3 style={{ color:C.bark, fontFamily:'Georgia,serif', fontSize:'1.05rem', marginBottom:4, display:'flex', alignItems:'center', gap:8 }}>🐴 Hantera hästar</h3>
        <p style={{ color:C.muted, fontSize:'0.75rem', marginBottom:16 }}>Lägg till eller avsluta hästar. Om en häst avslutas mitt i en månad syns den hela den månaden.</p>

        {activeHorses.map(h => {
          const st = horseStatusLabel(h)
          return (
            <div key={h.id} style={{ padding:'12px 0', borderBottom:'1px solid #ede6d3' }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                <span style={{ fontSize:'1rem', fontWeight:'bold', color:C.bark, flex:1 }}>🐴 {h.name}</span>
                <span style={{ fontSize:'0.68rem', fontWeight:'bold', color:st.color, background:st.bg, borderRadius:4, padding:'2px 8px' }}>{st.text}</span>
                <button onClick={() => removeHorse(h.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:34, height:34, cursor:'pointer', fontSize:'0.9rem' }}>🗑️</button>
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                <span style={{ fontSize:'0.75rem', color:C.muted }}>Från:</span>
                <input type="date" value={h.from} onChange={e => updateHorse(h.id, 'from', e.target.value)} style={{ ...si, flex:1, minWidth:130 }} />
                <span style={{ fontSize:'0.75rem', color:C.muted }}>Till:</span>
                <input type="date" value={h.to} onChange={e => updateHorse(h.id, 'to', e.target.value)} style={{ ...si, flex:1, minWidth:130 }} />
              </div>
            </div>
          )
        })}

        {endedHorses.length > 0 && (
          <div style={{ marginTop:12 }}>
            <button onClick={() => setShowEndedHorses(!showEndedHorses)} style={{ background:'transparent', border:'1px solid '+C.parchment, borderRadius:8, padding:'8px 14px', fontSize:'0.8rem', cursor:'pointer', fontFamily:'Georgia,serif', color:C.muted, width:'100%' }}>
              {showEndedHorses ? '▾' : '▸'} Avslutade hästar ({endedHorses.length})
            </button>
            {showEndedHorses && endedHorses.map(h => {
              const st = horseStatusLabel(h)
              return (
                <div key={h.id} style={{ padding:'10px 0', borderBottom:'1px solid #ede6d3', opacity:0.7 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                    <span style={{ fontSize:'0.95rem', fontWeight:'bold', color:C.bark, flex:1 }}>🐴 {h.name}</span>
                    <span style={{ fontSize:'0.68rem', fontWeight:'bold', color:st.color, background:st.bg, borderRadius:4, padding:'2px 8px' }}>{st.text}</span>
                    <button onClick={() => removeHorse(h.id)} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:34, height:34, cursor:'pointer', fontSize:'0.9rem' }}>🗑️</button>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                    <span style={{ fontSize:'0.75rem', color:C.muted }}>Från:</span>
                    <input type="date" value={h.from} onChange={e => updateHorse(h.id, 'from', e.target.value)} style={{ ...si, flex:1, minWidth:130 }} />
                    <span style={{ fontSize:'0.75rem', color:C.muted }}>Till:</span>
                    <input type="date" value={h.to} onChange={e => updateHorse(h.id, 'to', e.target.value)} style={{ ...si, flex:1, minWidth:130 }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div style={{ display:'flex', flexDirection:'column', gap:8, marginTop:16, padding:'14px', background:C.cream, borderRadius:10, border:'1px dashed '+C.straw }}>
          <input value={newHorseName} onChange={e => setNewHorseName(e.target.value)} placeholder="Namn på ny häst..." style={{ ...si, width:'100%' }} onKeyDown={e => e.key==='Enter' && addHorse()} />
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <div style={{ display:'flex', alignItems:'center', gap:6, flex:'1 1 140px' }}>
              <span style={{ fontSize:'0.75rem', color:C.earth, whiteSpace:'nowrap' }}>Från:</span>
              <input type="date" value={newHorseFrom} onChange={e => setNewHorseFrom(e.target.value)} style={{ ...si, flex:1 }} />
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:6, flex:'1 1 140px' }}>
              <span style={{ fontSize:'0.75rem', color:C.earth, whiteSpace:'nowrap' }}>Till:</span>
              <input type="date" value={newHorseTo} onChange={e => setNewHorseTo(e.target.value)} style={{ ...si, flex:1 }} />
            </div>
          </div>
          <button onClick={addHorse} style={{ background:C.gold, color:C.bark, border:'none', borderRadius:9, padding:'12px 16px', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.92rem', fontWeight:'bold' }}>+ Lägg till häst</button>
        </div>
      </div>

      {/* ── RIDER MANAGEMENT ── */}
      <SectionTitle icon="🏇" title="Ryttare per häst" sub="Hantera ryttare med start- och slutdatum" />
      <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
        {horseNames.map(horse => {
          const riders = riderConfig[horse] || []
          return (
            <div key={horse} style={{ background:'#fff', borderRadius:12, border:'1.5px solid #ede6d3', overflow:'hidden' }}>
              <div style={{ background:'linear-gradient(135deg,#2d4a2d,#4a6741)', padding:'10px 16px', display:'flex', alignItems:'center', gap:8 }}>
                <span style={{ fontFamily:'Georgia,serif', fontWeight:'bold', color:'#c8a96e', fontSize:'1rem' }}>{horse}</span>
                <span style={{ fontSize:'0.7rem', color:'rgba(200,169,110,0.7)' }}>{riders.filter(r => statusLabel(r).text==='Aktiv').length} aktiva</span>
              </div>
              <div style={{ padding:'12px 14px' }}>
                {riders.length === 0 && <p style={{ fontSize:'0.85rem', color:'#9a8a6a', fontStyle:'italic', marginBottom:10 }}>Inga ryttare tillagda.</p>}
                {riders.map(r => {
                  const st = statusLabel(r)
                  return (
                    <div key={r.id} style={{ padding:'10px 0', borderBottom:'1px solid #ede6d3' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                        <span style={{ fontSize:'0.92rem', fontWeight:'bold', color:'#3d2b1a', flex:1 }}>{r.name}</span>
                        <span style={{ fontSize:'0.68rem', fontWeight:'bold', color:st.color, background:st.bg, borderRadius:4, padding:'2px 8px' }}>{st.text}</span>
                        <button onClick={() => setRiderConfig({ ...riderConfig, [horse]: riders.filter(x => x.id !== r.id) })} style={{ background:'#fce8e8', border:'none', borderRadius:7, width:34, height:34, cursor:'pointer', fontSize:'0.9rem' }}>🗑️</button>
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
                        <span style={{ fontSize:'0.75rem', color:'#9a8a6a' }}>Från:</span>
                        <input type="date" value={r.from} onChange={e => setRiderConfig({ ...riderConfig, [horse]: riders.map(x => x.id===r.id ? { ...x, from: e.target.value } : x) })} style={{ ...si, flex:1, minWidth:130 }} />
                        <span style={{ fontSize:'0.75rem', color:'#9a8a6a' }}>Till:</span>
                        <input type="date" value={r.to} onChange={e => setRiderConfig({ ...riderConfig, [horse]: riders.map(x => x.id===r.id ? { ...x, to: e.target.value } : x) })} style={{ ...si, flex:1, minWidth:130 }} />
                      </div>
                    </div>
                  )
                })}
                <div style={{ display:'flex', flexDirection:'column', gap:8, marginTop:14 }}>
                  <input value={newName[horse]||''} onChange={e => setNewName(p => ({ ...p, [horse]: e.target.value }))} placeholder="Namn på ny ryttare..." style={{ ...si, width:'100%' }} onKeyDown={e => e.key==='Enter' && addRider(horse)} />
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:6, flex:'1 1 140px' }}>
                      <span style={{ fontSize:'0.75rem', color:'#8b6347', whiteSpace:'nowrap' }}>Från:</span>
                      <input type="date" value={newFrom[horse]||''} onChange={e => setNewFrom(p => ({ ...p, [horse]: e.target.value }))} style={{ ...si, flex:1 }} />
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:6, flex:'1 1 140px' }}>
                      <span style={{ fontSize:'0.75rem', color:'#8b6347', whiteSpace:'nowrap' }}>Till:</span>
                      <input type="date" value={newTo[horse]||''} onChange={e => setNewTo(p => ({ ...p, [horse]: e.target.value }))} style={{ ...si, flex:1 }} />
                    </div>
                  </div>
                  <button onClick={() => addRider(horse)} style={{ background:'#4a6741', color:'#fff', border:'none', borderRadius:9, padding:'12px 16px', cursor:'pointer', fontFamily:'Georgia,serif', fontSize:'0.92rem', fontWeight:'bold' }}>+ Lägg till ryttare</button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
