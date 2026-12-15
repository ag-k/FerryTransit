#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { pathToFileURL } from 'url'
import { validateTimetable } from './build-public-timetable.mjs'
import { buildIsokazeTrips } from './update-isokaze-2026.mjs'
import { buildDouzenTrips } from './update-douzen-2026.mjs'

const ROOT = process.cwd()
const DEFAULT_SOURCE_FILE = join(ROOT, 'gtfs/raw/ferry/oki-kanko-2027.json')
const DEFAULT_TIMETABLE_FILE = join(ROOT, 'timetable.json')
const VESSELS = {
  ISOKAZE: { document: 'isokaze', build: buildIsokazeTrips },
  FERRY_DOZEN: { document: 'douzen', build: buildDouzenTrips }
}

const normalizeDate = value => String(value ?? '').replaceAll('/', '-')
const timeMinutes = value => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
    throw new Error(`時刻が不正です: ${value}`)
  }
  return Number(match[1]) * 60 + Number(match[2])
}

export const resolveVoyages = (patterns, patternId, ancestors = new Set()) => {
  const pattern = patterns?.[patternId]
  if (!pattern || ancestors.has(patternId)) {
    throw new Error(`時刻表パターンが存在しないか循環しています: ${patternId}`)
  }

  let voyages
  if (pattern.base) {
    if (pattern.voyages) throw new Error(`baseとvoyagesを同時に指定できません: ${patternId}`)
    voyages = resolveVoyages(patterns, pattern.base, new Set([...ancestors, patternId]))
    for (const [number, replacement] of Object.entries(pattern.replace_voyages ?? {})) {
      const index = Number(number) - 1
      if (!/^[1-9]\d*$/.test(number) || index >= voyages.length || !Array.isArray(replacement)) {
        throw new Error(`変更する便番号が不正です: ${patternId}/${number}`)
      }
      voyages[index] = replacement
    }
  } else {
    if (pattern.replace_voyages) throw new Error(`baseのない変更パターンです: ${patternId}`)
    voyages = pattern.voyages
  }

  if (!Array.isArray(voyages) || voyages.length === 0) {
    throw new Error(`便がありません: ${patternId}`)
  }
  return voyages.map((voyage, voyageIndex) => {
    if (!Array.isArray(voyage) || voyage.length === 0) {
      throw new Error(`区間のない便です: ${patternId}/${voyageIndex + 1}`)
    }
    return voyage.map((leg, index) => {
      if (!Array.isArray(leg) || leg.length !== 4) {
        throw new Error(`区間形式が不正です: ${patternId}/${voyageIndex + 1}`)
      }
      const departure = timeMinutes(leg[1])
      const arrival = timeMinutes(leg[3])
      if (departure >= arrival) throw new Error(`出発と到着の時刻が不正です: ${patternId}/${voyageIndex + 1}`)
      if (index > 0) {
        const previous = voyage[index - 1]
        if (previous[2] !== leg[0] || timeMinutes(previous[3]) > departure) {
          throw new Error(`同一便の区間が連続しません: ${patternId}/${voyageIndex + 1}`)
        }
      }
      return [...leg]
    })
  })
}

export const buildKanko2027Trips = data => {
  if (!data?.source?.id || !data.source.documents || !data.vessels) {
    throw new Error('隠岐観光時刻表の出典または船舶データがありません')
  }
  const trips = []
  for (const [name, config] of Object.entries(VESSELS)) {
    const vessel = data.vessels[name]
    const document = data.source.documents[config.document]
    if (!vessel || !document?.url || !/^[a-f0-9]{64}$/.test(document.sha256 ?? '')) {
      throw new Error(`船舶の時刻表または出典が不正です: ${name}`)
    }

    const resolvedPatterns = Object.fromEntries(Object.keys(vessel.patterns ?? {}).map(patternId => {
      const voyages = resolveVoyages(vessel.patterns, patternId)
      return [patternId, { voyages, legs: voyages.flat() }]
    }))
    const source = {
      source: {
        id: `${data.source.id}-${config.document}`,
        url: document.url,
        sha256: document.sha256,
        coverage_start: data.source.coverage_start,
        coverage_end: data.source.coverage_end
      },
      patterns: resolvedPatterns,
      schedules: vessel.schedules
    }
    const vesselTrips = config.build(source)
    let offset = 0
    for (const schedule of vessel.schedules) {
      for (const voyage of resolvedPatterns[schedule.pattern_id].voyages) {
        offset += voyage.length
        vesselTrips[offset - 1].next_id = ''
      }
    }
    trips.push(...vesselTrips)
  }
  validateTimetable(trips)
  return trips
}

export const updateKanko2027Timetable = (currentTrips, data) => {
  const added = buildKanko2027Trips(data)
  const start = normalizeDate(data.source.coverage_start)
  const end = normalizeDate(data.source.coverage_end)
  const preserved = currentTrips.filter(trip => {
    if (!VESSELS[trip.name]) return true
    const tripStart = normalizeDate(trip.start_date ?? trip.startDate)
    const tripEnd = normalizeDate(trip.end_date ?? trip.endDate)
    if (tripStart > end || tripEnd < start) return true
    if (tripStart < start || tripEnd > end) {
      throw new Error(`既存便が更新範囲をまたいでいます: ${trip.trip_id ?? trip.tripId}`)
    }
    return false
  })
  const trips = [...preserved, ...added].sort((a, b) => Number(a.trip_id) - Number(b.trip_id))
  validateTimetable(trips)
  return { trips, removed: currentTrips.length - preserved.length, added: added.length }
}

const main = () => {
  const args = { source: DEFAULT_SOURCE_FILE, timetable: DEFAULT_TIMETABLE_FILE, dryRun: false }
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i]
    if (arg === '--dry-run' || arg === '--check') args.dryRun = true
    else if (arg === '--source' || arg === '--timetable') {
      if (!process.argv[i + 1]) throw new Error(`${arg} にファイルを指定してください`)
      args[arg.slice(2)] = resolve(ROOT, process.argv[++i])
    } else throw new Error(`未知の引数です: ${arg}`)
  }
  const source = JSON.parse(readFileSync(args.source, 'utf8'))
  const result = updateKanko2027Timetable(JSON.parse(readFileSync(args.timetable, 'utf8')), source)
  console.log(`coverage=${source.source.coverage_start}..${source.source.coverage_end}`)
  console.log(`removed=${result.removed} added=${result.added} total=${result.trips.length}`)
  if (args.dryRun) {
    console.log('[dry-run] 正本への書き込みは行いません')
    return
  }
  writeFileSync(args.timetable, `${JSON.stringify(result.trips)}\n`, 'utf8')
  console.log(`written=${pathToFileURL(args.timetable).href}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
