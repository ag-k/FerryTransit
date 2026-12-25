import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { defineString } from 'firebase-functions/params'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { error } from 'firebase-functions/logger'
import { ensureAdminApp } from '../utils/adminApp'
import { buildServiceStatusNotification, compareServiceStatus, readServiceStatus } from './changes'
import type { ServiceStatusChanges, ServiceStatusSnapshot } from './changes'
import { getServiceStatusTopic, serviceStatusChannel, serviceStatusGroups, serviceStatusLanguages } from './topics'
import type { ServiceStatusGroup, ServiceStatusLanguage } from './topics'

const shipStatusApi = defineString('FERRY_SHIP_STATUS_API', { default: 'https://ship.nkk-oki.com/api' })
const notifierAccount = defineString('FERRY_STATUS_NOTIFIER_SERVICE_ACCOUNT')
const maxNotificationAgeMs = 30 * 60 * 1000

interface PendingNotification {
  observedAt: number
  changes: ServiceStatusChanges
  languages: ServiceStatusLanguage[]
}

interface GroupState {
  snapshot: ServiceStatusSnapshot
  pending: PendingNotification | null
}

async function notifyGroup(group: ServiceStatusGroup, observed: ServiceStatusSnapshot, now: number) {
  const db = getFirestore()
  const stateDoc = db.collection('serviceStatusNotifications').doc(group)
  const pending = await db.runTransaction(async transaction => {
    const current = (await transaction.get(stateDoc)).data() as GroupState | undefined
    const { snapshot, changes } = compareServiceStatus(group, current?.snapshot ?? {}, observed)
    const previous = current?.pending
    const notification: PendingNotification | null = Object.keys(changes).length
      ? { observedAt: now, changes, languages: [...serviceStatusLanguages] }
      : previous && now - previous.observedAt < maxNotificationAgeMs ? previous : null
    if (notification !== (previous ?? null) || JSON.stringify(snapshot) !== JSON.stringify(current?.snapshot ?? {})) {
      transaction.set(stateDoc, { snapshot, pending: notification } satisfies GroupState)
    }
    return notification
  })
  if (!pending) return

  const expiresAt = pending.observedAt + maxNotificationAgeMs
  const sends = await Promise.allSettled(pending.languages.map(async language => {
    await getMessaging().send({
      topic: getServiceStatusTopic(group, language),
      notification: buildServiceStatusNotification(group, language, pending.changes),
      data: { type: serviceStatusChannel, group },
      android: {
        ttl: Math.max(0, expiresAt - Date.now()),
        priority: 'high',
        notification: { channelId: serviceStatusChannel, tag: group }
      },
      apns: {
        headers: { 'apns-expiration': String(Math.floor(expiresAt / 1000)), 'apns-collapse-id': group },
        payload: { aps: { sound: 'default' } }
      }
    })
    await db.runTransaction(async transaction => {
      const latest = (await transaction.get(stateDoc)).data() as GroupState | undefined
      if (latest?.pending?.observedAt !== pending.observedAt) return
      const languages = latest.pending.languages.filter(value => value !== language)
      transaction.update(stateDoc, {
        pending: languages.length ? { ...latest.pending, languages } : null
      })
    })
  }))
  if (sends.some(result => result.status === 'rejected')) {
    throw new Error(`Failed to deliver one or more service status messages for ${group}`)
  }
}

export const notifyServiceStatusChanges = onSchedule({
  schedule: 'every 5 minutes',
  timeZone: 'Asia/Tokyo',
  region: 'asia-northeast1',
  serviceAccount: notifierAccount,
  maxInstances: 1,
  concurrency: 1,
  timeoutSeconds: 60
}, async () => {
  if (process.env.FUNCTIONS_EMULATOR === 'true') return
  ensureAdminApp()
  const response = await fetch(`${shipStatusApi.value().replace(/\/+$/, '')}/status`, {
    signal: AbortSignal.timeout(10000)
  })
  if (!response.ok) throw new Error(`Ship status API returned HTTP ${response.status}`)
  const snapshot = readServiceStatus(await response.json())
  const now = Date.now()
  const results = await Promise.allSettled(serviceStatusGroups.map(group => notifyGroup(group, snapshot, now)))
  const failures = results.filter(result => result.status === 'rejected')
  if (failures.length) {
    failures.forEach(failure => error('Service status notification delivery failed', failure.reason))
    throw new Error('Service status notifications could not all be delivered')
  }
})
