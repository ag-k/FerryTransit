// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, relative, resolve, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

type PackageEntry = { version?: string }
const lock = JSON.parse(readFileSync(resolve('package-lock.json'), 'utf8')) as {
  packages: Record<string, PackageEntry>
}
const manifest = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  overrides: Record<string, string>
}
const require = createRequire(import.meta.url)
const pluginRequire = createRequire(require.resolve('eslint-plugin-vue'))

function versionParts(version: string): number[] | null {
  return /^\d+\.\d+\.\d+$/.test(version) ? version.split('.').map(Number) : null
}

function atLeast(version: number[], minimum: number[]): boolean {
  for (let i = 0; i < minimum.length; i++) {
    if (version[i]! > minimum[i]!) return true
    if (version[i]! < minimum[i]!) return false
  }
  return true
}

function isUnaffected(version: string): boolean {
  const parts = versionParts(version)
  if (!parts) return false
  const major = parts[0]!
  if (major < 4 || major > 7) return true
  if (major < 6) return false
  return atLeast(parts, major === 6 ? [6, 1, 6] : [7, 1, 8])
}

describe('postcss-selector-parser dependency security', () => {
  it('pins patched versions for both supported major versions', () => {
    for (const [key, major] of [
      ['postcss-selector-parser@^6', 6],
      ['postcss-selector-parser@^7', 7]
    ] as const) {
      const version = manifest.overrides[key] || ''
      expect(versionParts(version)?.[0], `${key}: ${version}`).toBe(major)
      expect(isUnaffected(version), `${key}: ${version}`).toBe(true)
    }
  })

  it('locks and installs versions outside GHSA-67xj-gfww-g738', () => {
    const packages = Object.entries(lock.packages).filter(([path]) =>
      path === 'node_modules/postcss-selector-parser' || path.endsWith('/node_modules/postcss-selector-parser')
    )
    expect(packages.length).toBeGreaterThan(0)
    for (const [path, entry] of packages) {
      expect(isUnaffected(entry.version || ''), `${path}: ${entry.version}`).toBe(true)
    }

    const packagePath = pluginRequire.resolve('postcss-selector-parser/package.json')
    const lockPath = relative(process.cwd(), dirname(packagePath)).split(sep).join('/')
    const installedVersion = (pluginRequire('postcss-selector-parser/package.json') as PackageEntry).version
    expect(installedVersion).toBe(lock.packages[lockPath]?.version)
    expect(isUnaffected(installedVersion || '')).toBe(true)
  })

  it('preserves common selector syntax', () => {
    const parser = pluginRequire('postcss-selector-parser') as () => { processSync: (value: string) => string }
    for (const selector of [
      'div.card > a[data-name="A B"]:not(:first-child)',
      '.item:nth-child(2n + 1), #main\\:content',
      'svg|a.icon/* note */:hover'
    ]) {
      expect(parser().processSync(selector)).toBe(selector)
    }
  })
})
