import { describe, expect, it } from 'vitest'
import { verifyReleaseConfigContents } from '../../../../scripts/verify-release-config.mjs'

function fixture(overrides: Record<string, string> = {}) {
  return {
    packageJson: JSON.stringify({ version: '2.4.0' }),
    packageLock: JSON.stringify({ version: '2.4.0', packages: { '': { version: '2.4.0' } } }),
    productionEnv: [
      'NUXT_PUBLIC_APP_VERSION=2.4.0',
      'NUXT_PUBLIC_RELEASE_DATE=2026-07-14',
      'NUXT_PUBLIC_FIREBASE_PROJECT_ID=oki-ferryguide',
      'NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN=oki-ferryguide.firebaseapp.com',
      'NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET=oki-ferryguide.firebasestorage.app',
    ].join('\n'),
    firebaseRc: JSON.stringify({
      projects: { default: 'oki-ferryguide', prod: 'oki-ferryguide', dev: 'oki-ferryguide-dev' },
    }),
    androidBuildGradle: `
      namespace "com.naturebotlab.ferrytransit"
      applicationId "com.naturebotlab.ferrytransit"
      versionCode 24000
      versionName "2.4.0"
    `,
    androidVariables: `
      minSdkVersion = 24
      compileSdkVersion = 36
      targetSdkVersion = 36
    `,
    iosProject: `
      CURRENT_PROJECT_VERSION = 24000;
      IPHONEOS_DEPLOYMENT_TARGET = 15.0;
      MARKETING_VERSION = 2.4.0;
      PRODUCT_BUNDLE_IDENTIFIER = "com.naturebot-lab.FerryTransit";
    `,
    capacitorConfig: `appId: 'com.naturebotlab.ferrytransit',`,
    ...overrides,
  }
}

describe('verifyReleaseConfigContents', () => {
  it('Web・iOS・Android・Firebaseの本番設定が一致する', () => {
    expect(verifyReleaseConfigContents(fixture())).toEqual({
      webVersion: '2.4.0',
      nativeVersion: '2.4.0',
      buildNumber: 24000,
      releaseDate: '2026-07-14',
      iosBundleId: 'com.naturebot-lab.FerryTransit',
      androidApplicationId: 'com.naturebotlab.ferrytransit',
      iosDeploymentTarget: 15,
      minSdk: 24,
      targetSdk: 36,
      firebaseProject: 'oki-ferryguide',
    })
  })

  it('iOSとAndroidのビルド番号不一致を拒否する', () => {
    expect(() => verifyReleaseConfigContents(fixture({
      iosProject: `
        CURRENT_PROJECT_VERSION = 24001;
        IPHONEOS_DEPLOYMENT_TARGET = 15.0;
        MARKETING_VERSION = 2.4.0;
        PRODUCT_BUNDLE_IDENTIFIER = "com.naturebot-lab.FerryTransit";
      `,
    }))).toThrow('iOS build番号とAndroid versionCodeが不一致です')
  })

  it('iOSとAndroidでWeb公開versionのパッチ番号まで一致させる', () => {
    const contents = fixture()
    expect(() => verifyReleaseConfigContents({ ...contents, iosProject: contents.iosProject.replace('2.4.0', '2.4.1') }))
      .toThrow('iOS MARKETING_VERSIONがWeb公開versionと不一致です')
    expect(() => verifyReleaseConfigContents({ ...contents, androidBuildGradle: contents.androidBuildGradle.replace('2.4.0', '2.4.1') }))
      .toThrow('Android versionNameがWeb公開versionと不一致です')
  })

  it('production環境のdev Firebase Project IDを拒否する', () => {
    expect(() => verifyReleaseConfigContents(fixture({
      productionEnv: [
        'NUXT_PUBLIC_APP_VERSION=2.4.0',
        'NUXT_PUBLIC_RELEASE_DATE=2026-07-14',
        'NUXT_PUBLIC_FIREBASE_PROJECT_ID=oki-ferryguide-dev',
        'NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN=oki-ferryguide-dev.firebaseapp.com',
        'NUXT_PUBLIC_FIREBASE_STORAGE_BUCKET=oki-ferryguide-dev.firebasestorage.app',
      ].join('\n'),
    }))).toThrow('Firebase Project IDが本番値ではありません')
  })

  it('旧サポート下限のiOS 14を拒否する', () => {
    const contents = fixture()
    expect(() => verifyReleaseConfigContents(fixture({
      iosProject: contents.iosProject.replace('15.0', '14.0'),
    }))).toThrow('iOS deployment targetが15.0ではありません')
  })

  it('構成間で混在するiOS deployment targetを拒否する', () => {
    const contents = fixture()
    expect(() => verifyReleaseConfigContents(fixture({
      iosProject: `${contents.iosProject}\nIPHONEOS_DEPLOYMENT_TARGET = 14.0;`,
    }))).toThrow('iOS deployment targetが構成間で不一致です')
  })

  it('Android targetSdk 36未満を拒否する', () => {
    expect(() => verifyReleaseConfigContents(fixture({
      androidVariables: `
        minSdkVersion = 24
        compileSdkVersion = 35
        targetSdkVersion = 35
      `,
    }))).toThrow('Android compileSdkVersion/targetSdkVersionが36ではありません')
  })
})
