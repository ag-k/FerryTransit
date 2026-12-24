// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'

type PackageEntry = { version?: string; dependencies?: Record<string, string> }
const lock = JSON.parse(readFileSync(resolve('package-lock.json'), 'utf8')) as {
  packages: Record<string, PackageEntry>
}
const manifest = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  dependencies: Record<string, string>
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

describe('PapaParse dependency security', () => {
  it('requires and locks versions outside GHSA-2m3w-6mh6-8j3w', () => {
    const range = manifest.dependencies.papaparse || ''
    const minimum = /^(?:\^|~)?(\d+\.\d+\.\d+)$/.exec(range)?.[1] || ''
    expect(atLeast(minimum, [5, 7, 1]), `papaparse range: ${range}`).toBe(true)
    expect(lock.packages['']?.dependencies?.papaparse).toBe(range)

    const packages = Object.entries(lock.packages).filter(([path]) =>
      path === 'node_modules/papaparse' || path.endsWith('/node_modules/papaparse')
    )
    expect(packages.length).toBeGreaterThan(0)
    for (const [path, entry] of packages) {
      expect(atLeast(entry.version || '', [5, 7, 1]), `${path}: ${entry.version}`).toBe(true)
    }
    expect(require('papaparse/package.json').version).toBe(lock.packages['node_modules/papaparse']?.version)
  })

  it('preserves quoted commas, line breaks and escaped quotes when reading CSV', () => {
    const csv = 'id,note\r\n1,"comma, quoted"\r\n2,"first\nsecond"\r\n3,"escaped ""quote"""\r\n'
    const result = Papa.parse<{ id: string; note: string }>(csv, { header: true, skipEmptyLines: true })
    expect(result.errors).toEqual([])
    expect(result.data).toEqual([
      { id: '1', note: 'comma, quoted' },
      { id: '2', note: 'first\nsecond' },
      { id: '3', note: 'escaped "quote"' }
    ])
  })
})
