/* eslint-disable no-console */
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

let initialized = false

export const ensureAdminApp = () => {
  if (initialized || getApps().length > 0) return

  const rawSecret = process.env.ADMIN_SERVICE_ACCOUNT_JSON

  if (rawSecret) {
    try {
      const serviceAccount = JSON.parse(rawSecret)
      initializeApp({
        credential: cert(serviceAccount)
      })
    } catch (error) {
      console.error('Failed to initialize Firebase Admin from Secret Manager:', error)
      throw error
    }
  } else {
    initializeApp()
  }

  if (process.env.FUNCTIONS_EMULATOR === 'true') {
    try {
      const firestoreEmulatorHost = process.env.FIRESTORE_EMULATOR_HOST ||
        `127.0.0.1:${process.env.NUXT_PUBLIC_FIRESTORE_EMULATOR_PORT || '8751'}`
      process.env.FIRESTORE_EMULATOR_HOST = firestoreEmulatorHost
      getFirestore().settings({
        host: firestoreEmulatorHost,
        ssl: false
      })
      console.info(`🔥 Functions: Connected to Firestore emulator on ${firestoreEmulatorHost}`)
    } catch (error) {
      console.warn('⚠️ Functions: Firestore emulator connection failed:', error)
    }
  }

  initialized = true
}
