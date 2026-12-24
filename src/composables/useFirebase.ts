import type { FirebaseApp } from 'firebase/app'
import type { Analytics } from 'firebase/analytics'
import type { Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import type { Functions } from 'firebase/functions'
import type { FirebaseStorage } from 'firebase/storage'

export interface FirebaseServices {
  app: FirebaseApp
  db: Firestore
  auth: Auth
  storage: FirebaseStorage
  functions: Functions
  analytics: Analytics | null
}

export const useFirebase = (): FirebaseServices => {
  const { $firebase } = useNuxtApp()
  
  if (!$firebase) {
    throw new Error('Firebase plugin not initialized')
  }
  
  return $firebase as FirebaseServices
}
