// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

type PackageEntry = { version?: string; devDependencies?: Record<string, string> }
const lock = JSON.parse(readFileSync(resolve('package-lock.json'), 'utf8')) as {
  packages: Record<string, PackageEntry>
}
const manifest = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  devDependencies: Record<string, string>
}
const require = createRequire(import.meta.url)

function atLeast(version: string, minimum: [number, number, number]): boolean {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return false
  const values = version.split('.').map(Number)
  for (let i = 0; i < minimum.length; i++) {
    if (values[i]! > minimum[i]!) return true
    if (values[i]! < minimum[i]!) return false
  }
  return true
}

describe('Vite development server dependency security', () => {
  it('locks every Vite installation outside GHSA-p4f5-76q4-ffq7', () => {
    const packages = Object.entries(lock.packages).filter(([path]) =>
      path === 'node_modules/vite' || path.endsWith('/node_modules/vite')
    )
    expect(packages.length).toBeGreaterThan(0)
    expect(lock.packages['']?.devDependencies?.vite).toBe(manifest.devDependencies.vite)
    expect(lock.packages['node_modules/vite']?.version).toBe(manifest.devDependencies.vite)
    expect(require('vite/package.json').version).toBe(manifest.devDependencies.vite)
    for (const [path, entry] of packages) {
      expect(atLeast(entry.version || '', [8, 3, 7]), `${path}: ${entry.version}`).toBe(true)
    }
  })

  it('uses a patched Rolldown and matching native bindings', () => {
    const version = lock.packages['node_modules/rolldown']?.version || ''
    expect(atLeast(version, [1, 2, 17])).toBe(true)
    expect(require('rolldown/package.json').version).toBe(version)
    const bindings = Object.entries(lock.packages).filter(([path]) =>
      path.startsWith('node_modules/@rolldown/binding-') && !path.includes('/node_modules/')
    )
    expect(bindings.length).toBeGreaterThan(0)
    for (const [path, entry] of bindings) expect(entry.version, path).toBe(version)
  })
})
