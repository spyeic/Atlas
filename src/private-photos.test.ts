import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { usePrivatePhotos } from './private-photos'

// Read the store snapshot without a DOM. Browser tests cover the React subscriber.
vi.mock('react', () => ({
  useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
}))

const tripId = 'synthetic-private-trip'
vi.mock('./private-photo-collections', () => ({
  collections: new Map([['synthetic-private-trip', '/synthetic-private-trip.sealed']]),
}))
const password = 'synthetic unit test password'
const photos = () => usePrivatePhotos(tripId)
let collection: Uint8Array<ArrayBuffer>

beforeAll(async () => {
  const text = new TextEncoder()
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const input = await crypto.subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
    input, { name: 'AES-GCM', length: 256 }, false, ['encrypt'],
  )
  const plaintext = text.encode(JSON.stringify([
    { base64: btoa('test photo bytes'), mime: 'image/webp', alt: 'Road', width: 1440, height: 1920 },
    // Albums sealed by scripts/encrypt-private-photos.mjs carry no alt text.
    { base64: btoa('second photo bytes'), mime: 'image/webp', width: 1920, height: 1440 },
  ]))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: text.encode(tripId) }, key, plaintext,
  )
  collection = new Uint8Array(29 + ciphertext.byteLength)
  collection.set([1], 0)
  collection.set(salt, 1)
  collection.set(iv, 17)
  collection.set(new Uint8Array(ciphertext), 29)
})

function serveCollection(bytes = collection, onFetch = () => {}) {
  const nativeFetch = globalThis.fetch
  vi.stubGlobal('fetch', (url: string) => {
    if (!url.split('?')[0].endsWith('.sealed')) return nativeFetch(url)
    onFetch()
    return Promise.resolve(new Response(bytes))
  })
}

afterEach(() => {
  photos().lock()
  vi.unstubAllGlobals()
})

describe('usePrivatePhotos', () => {
  it('exposes collection availability while locked and rejects the wrong password', async () => {
    serveCollection()
    expect(photos()).toMatchObject({ hasPrivatePhotos: true, photos: [], unlocked: false })
    expect(usePrivatePhotos('oregon-coast-loop').hasPrivatePhotos).toBe(false)
    expect(await photos().unlock('incorrect')).toBe(false)
    expect(photos()).toMatchObject({ unlocked: false, photos: [] })
  })

  it('shares unlock across trips and revokes the photo URL on relock', async () => {
    serveCollection()
    expect(await photos().unlock(password)).toBe(true)
    expect(usePrivatePhotos('oregon-coast-loop')).toMatchObject({ unlocked: true, photos: [] })
    const [photo, unnamed] = photos().photos
    expect(photo).toMatchObject({ alt: 'Road', width: 1440, height: 1920 })
    expect(unnamed).toMatchObject({ alt: '', width: 1920, height: 1440 })
    expect(unnamed.caption).toBeUndefined()
    expect(await (await fetch(photo.src)).text()).toBe('test photo bytes')
    usePrivatePhotos('oregon-coast-loop').lock()
    expect(photos()).toMatchObject({ unlocked: false, photos: [] })
    await expect(fetch(photo.src)).rejects.toThrow()
  })

  it('shares an unlock in progress between callers with the same password', async () => {
    const fetched = vi.fn()
    serveCollection(collection, fetched)
    expect(await Promise.all([photos().unlock(password), photos().unlock(password)])).toEqual([true, true])
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(photos().photos).toHaveLength(2)
  })

  it('rejects modified ciphertext and invalidates an unlock pending during relock', async () => {
    const tampered = collection.slice()
    tampered[tampered.length - 1] ^= 1
    serveCollection(tampered)
    expect(await photos().unlock(password)).toBe(false)
    vi.unstubAllGlobals()
    serveCollection()
    const unlocking = photos().unlock(password)
    photos().lock()
    expect(await unlocking).toBe(false)
    expect(photos().photos).toEqual([])
  })
})
