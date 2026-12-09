import { describe, expect, it } from 'vitest'
import { isExternalLink } from './links'

describe('isExternalLink', () => {
  it('lets web and mail links out', () => {
    for (const url of ['https://a.dev/x', 'HTTP://a.dev', 'mailto:a@b.dev']) expect(isExternalLink(url)).toBe(true)
  })

  it('keeps everything else in', () => {
    for (const url of ['about:blank', 'file:///c:/x', 'javascript:alert(1)', 'https:evil', '']) expect(isExternalLink(url)).toBe(false)
  })
})
