import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { verifyOwner } from '../backend/google-login.mjs';
import { googleClientId } from '../public/admin/google-client.mjs';

test('Google login checks signature, audience, issuer, expiration and verified owner', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {modulusLength:2048});
  const now = Math.floor(Date.now()/1000);
  const email = 'owner@example.test';
  const owner = createHash('sha256').update(email).digest('hex');
  const claims = {iat:now,exp:now+300,sub:'test-owner',email,email_verified:true,
    iss:'https://accounts.google.com',aud:googleClientId};
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  function check(patch = {}) {
    const body = encode({alg:'RS256'}) + '.' + encode({...claims,...patch});
    const token = body + '.' + sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
    return verifyOwner(token,publicKey,owner);
  }
  assert.equal(await check(),true);
  assert.equal(await check({email:'other@example.test'}),false);
  assert.equal(await check({email_verified:false}),false);
  assert.equal(await check({azp:'another-client'}),false);
  for (const patch of [{aud:'another-client'},{iss:'another-issuer'},{exp:now-60}])
    await assert.rejects(check(patch));
});
