import { describe, expect, it } from 'vitest'
import { marked } from 'marked'
import { sanitizeHtml } from '../../../utils/sanitizeHtml'

describe('news Markdown rendering', () => {
  it('renders line breaks, links and a GFM table in published news', () => {
    const markdown = 'First line\nSecond line\n\n[Timetable](/)\n\n| Port | Time |\n| --- | --- |\n| Saigo | 09:00 |'
    const html = sanitizeHtml(marked(markdown, { gfm: true, breaks: true, async: false }))
    const body = new DOMParser().parseFromString(html, 'text/html').body

    expect(body.querySelector('p > br')).not.toBeNull()
    expect(body.querySelector('a')?.getAttribute('href')).toBe('/')
    expect(body.querySelector('tbody td')?.textContent).toBe('Saigo')
  })

  it('keeps emphasis in the admin preview and strips inline presentation styles', () => {
    const html = sanitizeHtml(marked('**Notice**\n\n<span style="color: red">Updated</span>', { async: false }))
    const body = new DOMParser().parseFromString(html, 'text/html').body

    expect(body.querySelector('strong')?.textContent).toBe('Notice')
    expect(body.querySelector('span')?.textContent).toBe('Updated')
    expect(body.querySelector('span')?.hasAttribute('style')).toBe(false)
  })
})
