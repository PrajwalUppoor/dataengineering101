/** Background music for reels and focus mode, streamed from the JioSaavn API wrapper. */
export const MUSIC_API = 'https://jiosaavn-api-f7gj.onrender.com'

export interface Song {
  id: string
  title: string
  artist: string
  image: string
  url: string
  duration: number
}

export interface Mood {
  id: string
  label: string
  query: string
}

export const MOODS: Mood[] = [
  { id: 'lofi', label: 'Lo-fi', query: 'lofi instrumental' },
  { id: 'focus', label: 'Focus', query: 'study focus music' },
  { id: 'piano', label: 'Piano', query: 'piano instrumental' },
  { id: 'chill', label: 'Chill', query: 'chill beats' },
]

const entities: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&#039;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>' }
export function decodeEntities(s: string) {
  return s.replace(/&(quot|amp|#039|apos|lt|gt);/g, (m) => entities[m] ?? m)
}

type Q = { quality: string; url: string }
interface RawSong {
  id: string
  name: string
  duration?: number | null
  image?: Q[]
  downloadUrl?: Q[]
  artists?: { primary?: { name: string }[] }
}

function pick(list: Q[] | undefined, prefer: string[]): string {
  if (!list?.length) return ''
  for (const p of prefer) {
    const hit = list.find((q) => q.quality === p)
    if (hit) return hit.url
  }
  return list[list.length - 1].url
}

/** Turn the API's search payload into playable songs (skips anything without audio). */
export function parseSongs(json: unknown): Song[] {
  const results = (json as { data?: { results?: RawSong[] } })?.data?.results ?? []
  return results
    .map((r) => ({
      id: r.id,
      title: decodeEntities(r.name ?? 'Untitled'),
      artist: decodeEntities((r.artists?.primary ?? []).map((a) => a.name).join(', ') || 'Unknown artist'),
      image: pick(r.image, ['150x150', '500x500']),
      url: pick(r.downloadUrl, ['160kbps', '96kbps', '320kbps']),
      duration: r.duration ?? 0,
    }))
    .filter((s) => s.url.startsWith('https://'))
}

export async function searchSongs(query: string, limit = 20, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<Song[]> {
  const url = `${MUSIC_API}/api/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`
  const res = await fetcher(url, { signal })
  if (!res.ok) throw new Error(`Music service answered ${res.status}`)
  return parseSongs(await res.json())
}

export function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
