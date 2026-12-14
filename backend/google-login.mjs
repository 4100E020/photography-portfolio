import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { googleClientId } from '../public/admin/google-client.mjs';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const ownerEmailDigest = '40e766624ac56e9a466c42f0d2006dda47ad59b72353308d98d050387b8e0b11';

export async function verifyOwner(credential, keySet = keys, allowedDigest = ownerEmailDigest) {
  const { payload } = await jwtVerify(credential, keySet, {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: googleClientId,
    requiredClaims: ['exp', 'iat', 'sub', 'email', 'email_verified'],
    maxTokenAge: '10 minutes',
    clockTolerance: 10,
  });
  if (payload.email_verified !== true || typeof payload.email !== 'string' ||
      typeof payload.sub !== 'string' || !payload.sub ||
      (payload.azp !== undefined && payload.azp !== googleClientId)) return false;
  const digest = createHash('sha256').update(payload.email.toLowerCase()).digest('hex');
  return digest === allowedDigest;
}
