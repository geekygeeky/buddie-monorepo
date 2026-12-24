const encoder = new TextEncoder()

export function b64urlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function bytesToB64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((total, part) => total + part.length, 0)
  const out = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, data))
}

async function hkdfExpand(prk: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const blocks: Uint8Array[] = []
  let previous: Uint8Array = new Uint8Array(0)
  let counter = 1
  let total = 0
  while (total < length) {
    previous = await hmacSha256(prk, concat(previous, info, new Uint8Array([counter])))
    blocks.push(previous)
    total += previous.length
    counter++
  }
  return concat(...blocks).slice(0, length)
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const prk = await hmacSha256(salt, ikm)
  return hkdfExpand(prk, info, length)
}

/**
 * Encrypts a push payload per RFC 8291 (aes128gcm).
 */
export async function encryptPushPayload(p256dh: string, auth: string, payload: string): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(p256dh)
  const authSecret = b64urlToBytes(auth)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Invalid p256dh key')
  if (authSecret.length !== 16) throw new Error('Invalid auth secret')

  const localKeys = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', localKeys.publicKey)) as ArrayBuffer)
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const deriveParams = { name: 'ECDH', public: uaKey }
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(deriveParams, localKeys.privateKey, 256),
  )

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmacSha256(authSecret, sharedSecret)
  const keyInfo = concat(encoder.encode('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic)
  const ikm = await hkdfExpand(prk, keyInfo, 32)

  const cek = await hkdf(salt, ikm, concat(encoder.encode('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16)
  const nonce = await hkdf(salt, ikm, concat(encoder.encode('Content-Encoding: nonce'), new Uint8Array([0])), 12)

  const plaintext = concat(encoder.encode(payload), new Uint8Array([2]))
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext))

  const recordSize = new Uint8Array(4)
  new DataView(recordSize.buffer).setUint32(0, 4096)

  return concat(salt, recordSize, new Uint8Array([asPublic.length]), asPublic, ciphertext)
}

export type VapidConfig = {
  publicKey: string
  privateKey: string
  subject: string
}

/**
 * Builds a VAPID (RFC 8292) Authorization header for a push endpoint.
 */
export async function buildVapidHeaders(endpoint: string, vapid: VapidConfig): Promise<Record<string, string>> {
  const publicBytes = b64urlToBytes(vapid.publicKey)
  const privateBytes = b64urlToBytes(vapid.privateKey)
  if (publicBytes.length !== 65 || publicBytes[0] !== 4) throw new Error('Invalid VAPID public key')
  if (privateBytes.length !== 32) throw new Error('Invalid VAPID private key')

  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToB64url(publicBytes.slice(1, 33)),
    y: bytesToB64url(publicBytes.slice(33, 65)),
    d: bytesToB64url(privateBytes),
    ext: true,
  }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])

  const header = bytesToB64url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToB64url(
    encoder.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: vapid.subject,
      }),
    ),
  )
  const signingInput = `${header}.${claims}`
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(signingInput)),
  )

  return { Authorization: `vapid t=${signingInput}.${bytesToB64url(signature)}, k=${vapid.publicKey}` }
}

export type PushTarget = {
  endpoint: string
  p256dh: string
  auth: string
}

/**
 * Sends one Web Push message. Returns the push service response so callers can
 * prune subscriptions that no longer exist (404/410).
 */
export async function sendWebPush(target: PushTarget, payload: string, vapid: VapidConfig): Promise<Response> {
  const body = await encryptPushPayload(target.p256dh, target.auth, payload)
  const headers = await buildVapidHeaders(target.endpoint, vapid)

  return fetch(target.endpoint, {
    method: 'POST',
    headers: {
      ...headers,
      TTL: '86400',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
    },
    body,
  })
}
