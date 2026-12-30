import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NAVIGATION_DENYLIST } from './navigationDenylist.js'

test('navigation fallback leaves public prerender pages and crawler files to the network', () => {
  for (const path of ['/robots.txt', '/sitemap.xml', '/privacy', '/terms', '/guide/example']) {
    assert.equal(NAVIGATION_DENYLIST.some((pattern) => pattern.test(path)), true, path)
  }
  assert.equal(NAVIGATION_DENYLIST.some((pattern) => pattern.test('/r/123')), false)
})
