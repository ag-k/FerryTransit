import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import capacitorConfig from '../../../capacitor.config'

describe('Capacitor splash screen configuration', () => {
  it('keeps the native splash visible until the web app explicitly hides it', () => {
    expect(capacitorConfig.plugins?.SplashScreen).toMatchObject({
      launchAutoHide: false
    })
  })
})

describe('Capacitor build privacy configuration', () => {
  it('removes the Firebase Analytics measurement ID from generated app assets', () => {
    const source = readFileSync(resolve(process.cwd(), 'scripts/cap-build.mjs'), 'utf8')

    expect(source).toContain(
      'CAPACITOR_BUILD=true NUXT_PUBLIC_FIREBASE_MEASUREMENT_ID= npm run generate'
    )
  })

  it('bundles an app privacy manifest matching the App Store declarations', () => {
    const manifest = readFileSync(
      resolve(process.cwd(), 'ios/App/App/PrivacyInfo.xcprivacy'),
      'utf8'
    )
    const project = readFileSync(
      resolve(process.cwd(), 'ios/App/App.xcodeproj/project.pbxproj'),
      'utf8'
    )

    expect(manifest).toContain('NSPrivacyCollectedDataTypeSearchHistory')
    expect(manifest).toContain('NSPrivacyCollectedDataTypeProductInteraction')
    expect(manifest.match(/NSPrivacyCollectedDataTypePurposeAnalytics/g)).toHaveLength(2)
    expect(manifest).not.toContain('NSPrivacyCollectedDataTypeCrashData')
    expect(manifest).not.toContain('NSPrivacyCollectedDataTypeDeviceID')
    expect(project).toContain('PrivacyInfo.xcprivacy in Resources')
  })

  it('declares that the app does not use non-exempt encryption', () => {
    const infoPlist = readFileSync(
      resolve(process.cwd(), 'ios/App/App/Base.lproj/Info.plist'),
      'utf8'
    )

    expect(infoPlist).toMatch(
      /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/
    )
  })
})

describe('Capacitor 8 native configuration', () => {
  it('sets the APNs signing environment and opts out of automatic FCM registration', () => {
    const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')
    const entitlement = readFileSync('ios/App/App/App.entitlements', 'utf8')
    const info = readFileSync('ios/App/App/Base.lproj/Info.plist', 'utf8')
    const android = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')

    expect(project).toContain('FERRYTRANSIT_APS_ENVIRONMENT = development')
    expect(project).toContain('FERRYTRANSIT_APS_ENVIRONMENT = production')
    expect(entitlement).toContain('$(FERRYTRANSIT_APS_ENVIRONMENT)')
    expect(info).toMatch(/<key>FirebaseMessagingAutoInitEnabled<\/key>\s*<false\/>/)
    expect(android).toContain('android:name="firebase_messaging_auto_init_enabled" android:value="false"')
  })

  it('supports Android API 24 and targets Android 16', () => {
    const variables = readFileSync(
      resolve(process.cwd(), 'android/variables.gradle'),
      'utf8'
    )
    const build = readFileSync(
      resolve(process.cwd(), 'android/build.gradle'),
      'utf8'
    )

    expect(variables).toMatch(/minSdkVersion\s*=\s*24/)
    expect(variables).toMatch(/compileSdkVersion\s*=\s*36/)
    expect(variables).toMatch(/targetSdkVersion\s*=\s*36/)
    expect(build).toContain('com.android.tools.build:gradle:8.13.0')
  })

  it('registers the iOS scene delegate without loading a second bridge from Main.storyboard', () => {
    const plist = readFileSync('ios/App/App/Base.lproj/Info.plist', 'utf8')
    const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')

    expect(plist).toContain('<key>UIApplicationSceneManifest</key>')
    expect(plist).toContain('$(PRODUCT_MODULE_NAME).SceneDelegate')
    expect(plist).not.toMatch(/UIMainStoryboardFile|UISceneStoryboardFile/)
    expect(project).toContain('SceneDelegate.swift in Sources')
  })
})
