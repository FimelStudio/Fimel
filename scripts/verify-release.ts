import { readFile, stat } from 'node:fs/promises';
import { verifyReceipt } from '../admin/worker/release-security';

// The uploader holds an exclusive write-denying handle from hashing through transfer.
const [file, sha256, bytes] = process.argv.slice(2);
const publicKey = process.env.FIMEL_SCAN_PUBLIC_KEY_PATH;
const receipt = file+'.jwt';
if (!publicKey || !/^[a-f0-9]{64}$/.test(sha256) || !Number.isSafeInteger(Number(bytes))) {
  throw Error('Set FIMEL_SCAN_PUBLIC_KEY_PATH to the trusted reviewer public key before uploading.');
}
if ((await stat(receipt)).size>2048) throw Error('Oversized release receipt.');
await verifyReceipt(await readFile(publicKey,'utf8'),(await readFile(receipt,'utf8')).trim(),{sha256,size:Number(bytes)});
process.stdout.write('verified');
