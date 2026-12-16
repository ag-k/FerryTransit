import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)

describe('dependency compatibility', () => {
  it('extracts the Capacitor iOS Swift Package Manager template', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'ferry-capacitor-'))
    const cliRoot = dirname(require.resolve('@capacitor/cli/package.json'))
    const { extractTemplate } = require('@capacitor/cli/dist/util/template.js')

    try {
      await extractTemplate(join(cliRoot, 'assets', 'ios-spm-template.tar.gz'), directory)
      expect((await readFile(join(directory, 'App/CapApp-SPM/Package.swift'), 'utf8')).length).toBeGreaterThan(0)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('finds and formats files through the js-beautify CLI', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'ferry-beautify-'))
    const cliRoot = dirname(require.resolve('js-beautify/package.json'))

    try {
      await writeFile(join(directory, 'example.js'), 'const answer=42;\n')
      const output = execFileSync(process.execPath, [
        join(cliRoot, 'js/bin/js-beautify.js'), join(directory, '*.js')
      ], { encoding: 'utf8' })
      expect(output).toContain('beautified')
      expect(await readFile(join(directory, 'example.js'), 'utf8')).toContain('const answer = 42;')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('preserves ESLint file cache entries across reloads', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'ferry-eslint-cache-'))
    const file = join(directory, 'example.js')
    const fileEntryCache = require('file-entry-cache')

    try {
      await writeFile(file, 'const answer = 1\n')
      const initial = fileEntryCache.create('cache', directory, true)
      expect(initial.hasFileChanged(file)).toBe(true)
      initial.reconcile()

      const reloaded = fileEntryCache.create('cache', directory, true)
      expect(reloaded.hasFileChanged(file)).toBe(false)
      await writeFile(file, 'const answer = 2\n')
      expect(reloaded.hasFileChanged(file)).toBe(true)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it.each(['!secret.txt', '#notes.md'])('matches escaped pattern %s literally', (name) => {
    const { escape, minimatch } = require('minimatch')
    expect(minimatch(name, escape(name))).toBe(true)
    expect(minimatch('unrelated.txt', escape(name))).toBe(false)
  })
})
