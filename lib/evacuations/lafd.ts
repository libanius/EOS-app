import { classify, SOURCE_LINKS, type OfficialAlert, type Snapshot } from './model'

const titleAction = /^(?:\[?update\]?\s+)?(evacuation order|mandatory evacuation|evacuation warning|voluntary evacuation|shelter in place|evacuation lifted|cancelled|expired)\s+[-–—]\s+/i

export function readLafdBulletins(html: string): OfficialAlert[] {
  // The agency's public alert index exposes document links in named headings.
  // Ignore weather coverage, body prose, and any off-site link.
  const headings = Array.from(html.matchAll(
    /<h2\s+class="alert-node-title">\s*<a\s+href="(\/alert\/[a-z0-9-]+)"[^>]*>([^<]+)<\/a>\s*<\/h2>/gi,
  ))
  if (!headings.length) throw new Error('LAFD alert index format unavailable')
  return headings.flatMap(([, path, rawTitle]) => {
    const title = rawTitle.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
    const label = title.match(titleAction)?.[1]
    const action = classify(label)
    if (!action || !/\b\d{2}\/\d{2}\/\d{4}(?:\s|$)/.test(title)) return []
    return [{
      id: 'lafd:' + path, state: 'CA', county: 'Los Angeles', city: 'Los Angeles',
      zone: null, authority: 'Los Angeles Fire Department', hazard: null, action,
      bulletinTitle: title, instructions: null, issuedAt: null, updatedAt: null,
      expiresAt: null, url: new URL(path, SOURCE_LINKS.LAFD).href, geometry: null,
    }]
  })
}

export async function fetchLafdBulletins(): Promise<Snapshot> {
  const pages = await Promise.all([0, 1].map(async page => {
    const response = await fetch(SOURCE_LINKS.LAFD + '?page=' + page, {
      cache: 'no-store', signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) throw new Error('LAFD HTTP ' + response.status)
    return readLafdBulletins(await response.text())
  }))
  const seen = new Map(pages.flat().map(alert => [alert.id, alert]))
  return { alerts: Array.from(seen.values()), counties: {} }
}
