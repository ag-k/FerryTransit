import test from 'node:test'
import assert from 'node:assert/strict'
import { extractComparableText, comparePageText } from '../src/collector.mjs'

test('extracts readable lines while ignoring scripts and styles', () => {
  assert.equal(extractComparableText('<main><h1>運賃</h1><script>noise()</script><table><tr><td>大人</td><td>500円</td></tr></table></main>'), '運賃\n大人\n500円')
})

test('reports additions, removals, reorder and missing baselines', () => {
  assert.deepEqual(comparePageText(null, '運賃'), { status: 'baseline', added: [], removed: [] })
  assert.deepEqual(comparePageText('旧\n共通', '新\n共通'), { status: 'changed', added: ['新'], removed: ['旧'], reordered: false })
  assert.deepEqual(comparePageText('A\nB', 'B\nA'), { status: 'changed', added: [], removed: [], reordered: true })
  assert.equal(comparePageText('A', null).status, 'unavailable')
  assert.equal(comparePageText('A', 'A').status, 'unchanged')
})
