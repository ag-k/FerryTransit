#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { validateTimetable } from './build-public-timetable.mjs'
import { buildOkiKisenTrips, validateOkiKisenSource } from './update-oki-kisen-2026.mjs'

const ROOT = process.cwd()
const DEFAULT_SOURCE_FILE = join(ROOT, 'gtfs', 'raw', 'ferry', 'oki-kisen-2027.json')
const DEFAULT_TIMETABLE_FILE = join(ROOT, 'timetable.json')
const FIRST_TRIP_ID = 20270001
const MANAGED_NAMES = new Set(['FERRY_OKI', 'FERRY_SHIRASHIMA', 'FERRY_KUNIGA', 'RAINBOWJET'])
const PORTS = new Set(['HONDO_SHICHIRUI', 'HONDO_SAKAIMINATO', 'SAIGO', 'HISHIURA', 'BEPPU', 'KURI'])
const MAINLAND_PORTS = new Set(['HONDO_SHICHIRUI', 'HONDO_SAKAIMINATO'])
const DATE_PATTERN = /^(\d{4})\/(\d{2})\/(\d{2})$/
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/

const normalizeDate = value => String(value ?? '').replaceAll('-', '/')

const validDate = value => {
  const match = DATE_PATTERN.exec(String(value ?? ''))
  if (!match) return false
  const [, year, month, day] = match.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const timeMinutes = value => {
  const match = TIME_PATTERN.exec(String(value ?? ''))
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  return hour < 24 && minute < 60 ? hour * 60 + minute : null
}

const previousDate = value => {
  const [year, month, day] = value.split('/').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day - 1))
  return `${date.getUTCFullYear()}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${String(date.getUTCDate()).padStart(2, '0')}`
}

const overlaps = (trip, start, end) => (
  normalizeDate(trip.start_date ?? trip.startDate) <= end &&
  normalizeDate(trip.end_date ?? trip.endDate) >= start
)

const sameLeg = (trip, name, leg) => (
  trip.name === name && trip.departure === leg[0] && timeMinutes(trip.departure_time) === timeMinutes(leg[1]) &&
  trip.arrival === leg[2] && timeMinutes(trip.arrival_time) === timeMinutes(leg[3])
)

export const validateOkiKisen2027Source = data => {
  const source = data?.source
  if (!source?.id || !source?.url || !/^[a-f0-9]{64}$/.test(source.sha256 || '')) {
    throw new Error('出典情報（id/url/sha256）が不正です')
  }
  if (![source.coverage_start, source.import_start, source.coverage_end].every(validDate) ||
      source.coverage_start >= source.import_start || source.import_start > source.coverage_end) {
    throw new Error('出典の対象期間または追加開始日が不正です')
  }
  if (!data.patterns || typeof data.patterns !== 'object' || Array.isArray(data.patterns)) {
    throw new Error('patternsがありません')
  }
  for (const [id, pattern] of Object.entries(data.patterns)) {
    if (!MANAGED_NAMES.has(pattern?.name) || !Array.isArray(pattern.legs) || pattern.legs.length === 0) {
      throw new Error(`運航パターンが不正です: ${id}`)
    }
    pattern.legs.forEach((leg, index) => {
      if (!Array.isArray(leg) || leg.length !== 4 || !PORTS.has(leg[0]) || !PORTS.has(leg[2])) {
        throw new Error(`区間または港が不正です: ${id}[${index}]`)
      }
      const departure = timeMinutes(leg[1])
      const arrival = timeMinutes(leg[3])
      const previous = pattern.legs[index - 1]
      if (departure === null || arrival === null || departure >= arrival ||
          (previous && (previous[2] !== leg[0] || timeMinutes(previous[3]) > departure))) {
        throw new Error(`区間の時刻または接続が不正です: ${id}[${index}]`)
      }
    })
  }
  const winterIds = data.existing_winter_patterns
  if (!Array.isArray(winterIds) || winterIds.length !== 2 || new Set(winterIds).size !== 2 ||
      winterIds.some(id => !data.patterns[id]) ||
      winterIds.map(id => data.patterns[id].name).sort().join(',') !== 'FERRY_OKI,FERRY_SHIRASHIMA') {
    throw new Error('既存の冬季フェリー照合パターンが不正です')
  }
  if (!Array.isArray(data.schedules) || data.schedules.length === 0) {
    throw new Error('schedulesは1件以上必要です')
  }
  const expanded = data.schedules.map(schedule => {
    const pattern = data.patterns[schedule.pattern_id]
    if (!pattern || !validDate(schedule.start_date) || !validDate(schedule.end_date) ||
        schedule.start_date < source.import_start || schedule.end_date > source.coverage_end) {
      throw new Error(`運航期間またはパターンが不正です: ${schedule.id ?? ''}`)
    }
    return { ...schedule, name: pattern.name, legs: pattern.legs }
  })
  validateOkiKisenSource({ source, schedules: expanded })
  for (const name of MANAGED_NAMES) {
    const periods = expanded.filter(schedule => schedule.name === name)
      .sort((a, b) => a.start_date.localeCompare(b.start_date))
    for (let index = 1; index < periods.length; index++) {
      if (periods[index].start_date <= periods[index - 1].end_date) {
        throw new Error(`同一船舶の運航期間が重複しています: ${periods[index].id}`)
      }
    }
  }
  return expanded
}

export const validateExistingWinterTrips = (currentTrips, sourceData) => {
  const { source, patterns, existing_winter_patterns: winterIds } = sourceData
  const winterEnd = previousDate(source.import_start)
  const winterTrips = currentTrips.filter(trip => MANAGED_NAMES.has(trip.name) && overlaps(trip, source.coverage_start, winterEnd))
  const expectedCount = winterIds.reduce((count, id) => count + patterns[id].legs.length, 0)
  if (winterTrips.length !== expectedCount || winterTrips.some(trip => (
    normalizeDate(trip.start_date) > source.coverage_start || normalizeDate(trip.end_date) < winterEnd ||
    trip.active_days != null || trip.activeDays != null ||
    (trip.added_dates ?? trip.addedDates)?.length || (trip.removed_dates ?? trip.removedDates)?.length
  ))) {
    throw new Error('既存の冬季便が公式PDFの対象期間と一致しません')
  }
  for (const id of winterIds) {
    const pattern = patterns[id]
    const chain = pattern.legs.map(leg => winterTrips.filter(trip => sameLeg(trip, pattern.name, leg)))
    if (chain.some(matches => matches.length !== 1) || chain.some((matches, index) => {
      const nextId = String(matches[0].next_id ?? '')
      const expectedNextId = index + 1 < chain.length ? String(chain[index + 1][0]?.trip_id ?? '') : ''
      return nextId !== expectedNextId && !(MAINLAND_PORTS.has(pattern.legs[index][2]) && nextId === '')
    })) {
      throw new Error(`既存の冬季便の時刻または接続が公式PDFと一致しません: ${id}`)
    }
  }
}

export const updateOkiKisen2027Timetable = (currentTrips, sourceData) => {
  const schedules = validateOkiKisen2027Source(sourceData)
  validateTimetable(currentTrips)
  validateExistingWinterTrips(currentTrips, sourceData)
  const legacyExpected = buildOkiKisenTrips({ source: sourceData.source, schedules }, FIRST_TRIP_ID)
  const expected = legacyExpected.map(trip => MAINLAND_PORTS.has(trip.arrival) ? { ...trip, next_id: '' } : trip)
  const expectedById = new Map(expected.map(trip => [String(trip.trip_id), trip]))
  const legacyById = new Map(legacyExpected.map(trip => [String(trip.trip_id), trip]))
  const existingById = new Map(currentTrips.map(trip => [String(trip.trip_id ?? trip.tripId), trip]))
  const updatesById = new Map()
  for (const [id, trip] of expectedById) {
    const existing = existingById.get(id)
    if (existing && JSON.stringify(existing) !== JSON.stringify(trip)) {
      const legacy = legacyById.get(id)
      if (legacy?.next_id && !trip.next_id && JSON.stringify(existing) === JSON.stringify(legacy)) {
        updatesById.set(id, trip)
      } else {
        throw new Error(`追加予定のtrip_idが既存データと競合しています: ${id}`)
      }
    }
  }
  const conflicts = currentTrips.filter(trip => (
    MANAGED_NAMES.has(trip.name) &&
    overlaps(trip, sourceData.source.import_start, sourceData.source.coverage_end) &&
    !expectedById.has(String(trip.trip_id ?? trip.tripId))
  ))
  if (conflicts.length) {
    throw new Error(`追加期間に既存の隠岐汽船便があります: ${conflicts.map(trip => trip.trip_id).join(', ')}`)
  }

  for (const id of sourceData.existing_winter_patterns) {
    const pattern = sourceData.patterns[id]
    for (const leg of pattern.legs.filter(item => MAINLAND_PORTS.has(item[2]))) {
      const trip = currentTrips.find(item => sameLeg(item, pattern.name, leg) &&
        overlaps(item, sourceData.source.coverage_start, previousDate(sourceData.source.import_start)))
      if (trip?.next_id) updatesById.set(String(trip.trip_id), { ...trip, next_id: '' })
    }
  }
  const added = expected.filter(trip => !existingById.has(String(trip.trip_id)))
  const trips = [...currentTrips.map(trip => updatesById.get(String(trip.trip_id ?? trip.tripId)) ?? trip), ...added]
  validateTimetable(trips)
  const updatedExpected = expected.filter(trip => updatesById.has(String(trip.trip_id))).length
  return { trips, added: added.length, updated: updatesById.size, unchanged: expected.length - added.length - updatedExpected }
}

const main = () => {
  const args = { sourceFile: DEFAULT_SOURCE_FILE, timetableFile: DEFAULT_TIMETABLE_FILE, dryRun: false }
  for (let index = 2; index < process.argv.length; index++) {
    const arg = process.argv[index]
    if (arg === '--dry-run' || arg === '--check') args.dryRun = true
    else if (arg === '--source' || arg === '--timetable') {
      const value = process.argv[++index]
      if (!value) throw new Error(`${arg}にはファイルを指定してください`)
      if (arg === '--source') args.sourceFile = resolve(ROOT, value)
      else args.timetableFile = resolve(ROOT, value)
    } else throw new Error(`未知の引数です: ${arg}`)
  }
  const currentTrips = JSON.parse(readFileSync(args.timetableFile, 'utf-8'))
  const sourceData = JSON.parse(readFileSync(args.sourceFile, 'utf-8'))
  const result = updateOkiKisen2027Timetable(currentTrips, sourceData)
  console.log(`source=${sourceData.source.url}`)
  console.log(`sha256=${sourceData.source.sha256}`)
  console.log(`coverage=${sourceData.source.coverage_start}..${sourceData.source.coverage_end}`)
  console.log(`added=${result.added} updated=${result.updated} unchanged=${result.unchanged} total=${result.trips.length}`)
  if (args.dryRun) {
    console.log('[dry-run] 正本への書き込みは行いません')
    return
  }
  writeFileSync(args.timetableFile, `${JSON.stringify(result.trips)}\n`, 'utf-8')
  console.log(`written=${pathToFileURL(args.timetableFile).href}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
