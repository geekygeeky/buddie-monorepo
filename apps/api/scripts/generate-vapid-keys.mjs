// Generates a VAPID key pair for Web Push.
// Usage: pnpm --filter @buddie/api vapid:generate

function bytesToB64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
const privateJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey)
const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey))

console.log('# Add these to apps/api/.dev.vars (and your production secrets)')
console.log(`VAPID_PUBLIC_KEY=${bytesToB64url(publicRaw)}`)
console.log(`VAPID_PRIVATE_KEY=${privateJwk.d}`)
