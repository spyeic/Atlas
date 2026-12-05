import { useSyncExternalStore } from 'react'
import type { Photo } from './contract'
import { collections } from './private-photo-collections'

/** Sealed photographs may have no alt text; the trip page names those by their place in the private set. */
type EncryptedPhoto = Omit<Photo, 'src' | 'alt'> & { alt?: string; mime: string; base64: string }
class PhotoAuthenticationError extends Error {}

const emptyPhotos: Photo[] = []
const listeners = new Set<() => void>()
let unlockedPhotos: Map<string, Photo[]> | null = null
let lockVersion = 0
/** The unlock in progress, shared by every caller with the same password until it settles or the album is locked. */
let attempt: { password: string; version: number; result: Promise<boolean> } | null = null

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function publish(snapshot: Map<string, Photo[]> | null) {
  unlockedPhotos = snapshot
  for (const listener of listeners) listener()
}

async function decryptCollection(tripId: string, url: string, passwordKey: CryptoKey, subtle: SubtleCrypto) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load private photos')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 1 || bytes.length < 45) throw new Error('Invalid private photo collection')
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: bytes.subarray(1, 17) },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const plaintext = await subtle.decrypt({
    name: 'AES-GCM',
    iv: bytes.subarray(17, 29),
    additionalData: new TextEncoder().encode(tripId),
  }, key, bytes.subarray(29)).catch((error: unknown) => {
    // AES-GCM reports an unauthenticated ciphertext and a wrong password the same way.
    if (error instanceof DOMException && error.name === 'OperationError') {
      throw new PhotoAuthenticationError('Private photo authentication failed', { cause: error })
    }
    throw error
  })
  return JSON.parse(new TextDecoder().decode(plaintext)) as EncryptedPhoto[]
}

function unlock(password: string): Promise<boolean> {
  if (attempt && attempt.password === password && attempt.version === lockVersion) return attempt.result
  const current = { password, version: lockVersion, result: open(password) }
  attempt = current
  const settle = () => { if (attempt === current) attempt = null }
  current.result.then(settle, settle)
  return current.result
}

async function open(password: string): Promise<boolean> {
  if (unlockedPhotos) return true
  const subtle = globalThis.crypto?.subtle
  if (!collections.size || !subtle || typeof URL.createObjectURL !== 'function' ||
    typeof URL.revokeObjectURL !== 'function') throw new Error('Private photos are unavailable')

  const version = lockVersion
  const created: string[] = []
  let photos: Map<string, Photo[]>
  try {
    const passwordKey = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
    const decrypted = await Promise.all(Array.from(collections, async ([tripId, url]) => ({
      tripId,
      photos: await decryptCollection(tripId, url, passwordKey, subtle),
    })))
    if (version !== lockVersion) return false
    if (unlockedPhotos) return true

    photos = new Map(decrypted.map(collection => [collection.tripId, collection.photos.map(({ mime, base64, alt = '', ...photo }) => {
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
      const src = URL.createObjectURL(new Blob([bytes], { type: mime }))
      created.push(src)
      return { ...photo, alt, src }
    })]))
  } catch (error) {
    for (const url of created) URL.revokeObjectURL(url)
    if (error instanceof PhotoAuthenticationError) return false
    throw error
  }
  publish(photos)
  return true
}

function lock() {
  lockVersion++
  if (!unlockedPhotos) return
  for (const photos of unlockedPhotos.values()) {
    for (const photo of photos) URL.revokeObjectURL(photo.src)
  }
  publish(null)
}

const getSnapshot = () => unlockedPhotos
const getServerSnapshot = () => null

export function usePrivatePhotos(tripId: string) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return {
    hasPrivatePhotos: collections.has(tripId),
    photos: snapshot?.get(tripId) ?? emptyPhotos,
    unlocked: snapshot !== null,
    unlock,
    lock,
  }
}
