import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const parseXml = (path: string) => new DOMParser().parseFromString(read(path), 'application/xml')

describe('Android navigation bar resources', () => {
  it('uses a dark fallback before API 27 and light styles only on API 27+', () => {
    const base = parseXml('android/app/src/main/res/values/styles.xml')
    const modern = parseXml('android/app/src/main/res/values-v27/styles.xml')
    expect(base.querySelector('color[name="navigation_bar_surface"]')?.textContent).toBe('#17212B')
    expect(modern.querySelector('color[name="navigation_bar_surface"]')?.textContent).toBe('#F8FAFC')
    expect(base.querySelector('item[name="android:windowLightNavigationBar"]')).toBeNull()
    for (const name of ['AppTheme.NoActionBar', 'AppTheme.NoActionBarLaunch']) {
      expect(modern.querySelector(`style[name="${name}"] item[name="android:windowLightNavigationBar"]`)?.textContent).toBe('true')
    }
  })

  it('uses the version-qualified color and guards light navigation icons at runtime', () => {
    const activity = read('android/app/src/main/java/com/naturebotlab/ferrytransit/MainActivity.java')
    expect(activity).toContain('ContextCompat.getColor(this, R.color.navigation_bar_surface)')
    expect(activity).toMatch(/if\s*\(Build\.VERSION\.SDK_INT\s*>=\s*Build\.VERSION_CODES\.O_MR1\)/)
  })
})
