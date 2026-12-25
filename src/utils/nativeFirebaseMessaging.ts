import { registerPlugin } from '@capacitor/core'
import type { FirebaseMessagingPlugin } from '@capacitor-firebase/messaging'

// Use the native bridge without loading the plugin's browser messaging SDK.
export const nativeFirebaseMessaging = registerPlugin<FirebaseMessagingPlugin>('FirebaseMessaging')
