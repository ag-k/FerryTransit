import { createRequire } from 'node:module'
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'

export const createFareClients = async ({ projectId, bucketName, useGcloudAuth = false }) => {
  if (!useGcloudAuth) {
    const app = initializeApp({ credential: applicationDefault(), projectId, storageBucket: bucketName })
    return { bucket: getStorage(app).bucket(), db: getFirestore(app) }
  }

  const { execFileSync } = await import('node:child_process')
  const token = execFileSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' }).trim()
  const fromAdmin = createRequire(import.meta.resolve('firebase-admin/app'))
  const storageRequire = createRequire(fromAdmin.resolve('@google-cloud/storage'))
  const firestoreRequire = createRequire(fromAdmin.resolve('@google-cloud/firestore'))
  const { Storage } = fromAdmin('@google-cloud/storage')
  const { Firestore } = fromAdmin('@google-cloud/firestore')
  const { OAuth2Client: StorageAuthClient } = storageRequire('google-auth-library')
  const { OAuth2Client: FirestoreAuthClient, GoogleAuth } = firestoreRequire('google-auth-library')
  const storageAuth = new StorageAuthClient()
  const firestoreAuth = new FirestoreAuthClient()
  const credentials = { access_token: token, expiry_date: Date.now() + 10 * 60 * 1000 }
  storageAuth.setCredentials(credentials)
  firestoreAuth.setCredentials(credentials)
  return {
    bucket: new Storage({ projectId, authClient: storageAuth }).bucket(bucketName),
    db: new Firestore({ projectId, preferRest: true, auth: new GoogleAuth({ projectId, authClient: firestoreAuth }) })
  }
}
