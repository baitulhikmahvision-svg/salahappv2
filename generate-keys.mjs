// Run once:  node generate-keys.mjs   -> prints the 5 values to paste into Netlify.
import crypto from 'node:crypto';
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pub = publicKey.export({ format: 'jwk' }), prv = privateKey.export({ format: 'jwk' });
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')]);
console.log('VAPID_PUBLIC_KEY=' + raw.toString('base64url'));
console.log('VAPID_PRIVATE_KEY=' + prv.d);
console.log('VAPID_SUBJECT=mailto:you@example.com   (put your real email)');
console.log('TOKEN_SECRET=' + crypto.randomBytes(32).toString('hex'));
console.log('ADMIN_PASSWORD=choose-a-strong-password-for-the-president');
