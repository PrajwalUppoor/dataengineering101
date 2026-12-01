import { describe, expect, it, vi } from 'vitest'
import { MUSIC_API, decodeEntities, parseSongs, searchSongs, shuffle } from '../src/lib/music'

const payload = {
  success: true,
  data: {
    results: [
      {
        id: 'a1',
        name: 'Bolna (Lofi Instrumental)',
        duration: 180,
        image: [
          { quality: '50x50', url: 'https://c.saavncdn.com/x-50x50.jpg' },
          { quality: '150x150', url: 'https://c.saavncdn.com/x-150x150.jpg' },
        ],
        downloadUrl: [
          { quality: '96kbps', url: 'https://aac.saavncdn.com/x_96.mp4' },
          { quality: '160kbps', url: 'https://aac.saavncdn.com/x_160.mp4' },
          { quality: '320kbps', url: 'https://aac.saavncdn.com/x_320.mp4' },
        ],
        artists: { primary: [{ name: 'A &amp; B' }] },
      },
      { id: 'no-audio', name: 'Broken', downloadUrl: [] },
    ],
  },
}

describe('music client', () => {
  it('uses the JioSaavn API the brief asked for', () => {
    expect(MUSIC_API).toBe('https://jiosaavn-api-f7gj.onrender.com')
  })

  it('parses songs, prefers 160kbps audio and 150px art, drops songs without audio', () => {
    const songs = parseSongs(payload)
    expect(songs).toHaveLength(1)
    expect(songs[0]).toEqual({
      id: 'a1',
      title: 'Bolna (Lofi Instrumental)',
      artist: 'A & B',
      image: 'https://c.saavncdn.com/x-150x150.jpg',
      url: 'https://aac.saavncdn.com/x_160.mp4',
      duration: 180,
    })
  })

  it('handles malformed payloads', () => {
    expect(parseSongs(null)).toEqual([])
    expect(parseSongs({ data: {} })).toEqual([])
  })

  it('calls the search endpoint with an encoded query', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), { status: 200 }))
    const songs = await searchSongs('lofi instrumental', 5, undefined, fetcher as unknown as typeof fetch)
    expect(fetcher).toHaveBeenCalledWith(`${MUSIC_API}/api/search/songs?query=lofi%20instrumental&limit=5`, { signal: undefined })
    expect(songs).toHaveLength(1)
  })

  it('throws a readable error on HTTP failure', async () => {
    const fetcher = vi.fn(async () => new Response('down', { status: 503 }))
    await expect(searchSongs('x', 5, undefined, fetcher as unknown as typeof fetch)).rejects.toThrow('503')
  })

  it('decodes HTML entities in names', () => {
    expect(decodeEntities('Rock &quot;n&quot; Roll &#039;99')).toBe(`Rock "n" Roll '99`)
  })

  it('shuffle keeps every element', () => {
    expect(shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5])
  })
})
