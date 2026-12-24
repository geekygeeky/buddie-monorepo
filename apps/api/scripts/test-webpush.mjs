// Verifies the Web Push implementation without a browser:
// 1. encrypts a payload as the server would,
// 2. decrypts it as the browser would (RFC 8291),
// 3. checks the VAPID JWT signature (RFC 8292).
//
// Usage: pnpm --filter @buddie/api test:webpush

import assert from 'node:assert/strict'
import {
  b64urlToBytes,
  bytesToB64url,
  buildVapidHeaders,
  encryptPushPayload,
} from '../src/lib/webpush.ts'

const encoder = new TextEncoder()

function concat(...parts) {
  const length = parts.reduce((total, part) => total + part.length, 0)
  const out = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function hmacSha256(key, data) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, data))
}

async function hkdfExpand(prk, info, length) {
  const blocks = []
  let previous = new Uint8Array(0)
  let total = 0
  let counter = 1
  while (total < length) {
    previous = await hmacSha256(prk, concat(previous, info, new Uint8Array([counter])))
    blocks.push(previous)
    total += previous.length
    counter++
  }
  return concat(...blocks).slice(0, length)
}

async function hkdf(salt, ikm, info, length) {
  return hkdfExpand(await hmacSha256(salt, ikm), info, length)
}

// --- 1. browser-side subscription keys ---
const uaKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', uaKeys.publicKey))
const authSecret = crypto.getRandomValues(new Uint8Array(16))
const payload = JSON.stringify({ title: 'Buddie', body: 'Push works' })

// --- 2. encrypt as the server ---
const record = await encryptPushPayload(bytesToB64url(uaPublic), bytesToB64url(authSecret), payload)

// --- 3. decrypt as the browser ---
const salt = record.slice(0, 16)
const idlen = record[20]
const asPublic = record.slice(21, 21 + idlen)
const ciphertext = record.slice(21 + idlen)

const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
const sharedSecret = new Uint8Array(
  await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaKeys.privateKey, 256),
)
const prk = await hmacSha256(authSecret, sharedSecret)
const keyInfo = concat(encoder.encode('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic)
const ikm = await hkdfExpand(prk, keyInfo, 32)
const cek = await hkdf(salt, ikm, concat(encoder.encode('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16)
const nonce = await hkdf(salt, ikm, concat(encoder.encode('Content-Encoding: nonce'), new Uint8Array([0])), 12)
const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt'])
const plaintext = new Uint8Array(
  await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext),
)
assert.equal(new TextDecoder().decode(plaintext.slice(0, -1)), payload)
console.log('payload round-trip: OK')

// --- 4. VAPID header ---
const vapidKeys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
])
const vapidJwk = await crypto.subtle.exportKey('jwk', vapidKeys.privateKey)
const vapidPublic = new Uint8Array(await crypto.subtle.exportKey('raw', vapidKeys.publicKey))
const vapid = {
  publicKey: bytesToB64url(vapidPublic),
  privateKey: vapidJwk.d,
  subject: 'mailto:test@example.com',
}

const headers = await buildVapidHeaders('https://push.example.com/send/abc', vapid)
const match = headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/)
assert.ok(match, 'Authorization header shape')
const [, jwt, k] = match
assert.equal(k, vapid.publicKey)

const [header, claims, signature] = jwt.split('.')
const decoded = JSON.parse(new TextDecoder().decode(b64urlToBytes(claims)))
assert.equal(decoded.aud, 'https://push.example.com')
assert.equal(decoded.sub, 'mailto:test@example.com')
assert.ok(decoded.exp > Math.floor(Date.now() / 1000))

const verifyKey = await crypto.subtle.importKey(
  'jwk',
  { kty: 'EC', crv: 'P-256', x: vapidJwk.x, y: vapidJwk.y },
  { name: 'ECDSA', namedCurve: 'P-256' },
  false,
  ['verify'],
)
const valid = await crypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' },
  verifyKey,
  b64urlToBytes(signature),
  encoder.encode(`${header}.${claims}`),
)
assert.equal(valid, true)
console.log('VAPID JWT signature: OK')
