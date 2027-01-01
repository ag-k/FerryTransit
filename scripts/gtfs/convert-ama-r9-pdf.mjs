#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
const result = spawnSync(process.env.GTFS_PYTHON || 'python3', ['scripts/gtfs/convert-ama-r9-pdf.py', ...process.argv.slice(2)], { stdio: 'inherit' })
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status || 1)
