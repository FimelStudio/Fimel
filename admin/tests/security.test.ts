import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Secret, TOTP } from 'otpauth';
import { generateKeyPair, exportSPKI, SignJWT } from 'jose';
import { stepUp, sensitive, stepUpEnabled } from '../worker/step-up';
import { download } from '../download-gateway';
import { verifyReceipt } from '../worker/release-security';
import { withStorageWriter } from '../worker/storage-gate';

test('管理操作验证默认关闭，可显式开启，错误配置不能静默关闭验证', () => {
  assert.equal(stepUpEnabled(undefined), false);
  assert.equal(stepUpEnabled('false'), false);
  assert.equal(stepUpEnabled('true'), true);
  assert.throws(() => stepUpEnabled('tru'), { status: 503 });
});

test('启用二次验证后高权限操作需要独立验证，草稿保存不受影响', async () => {
  for (const path of ['publish/x','unpublish/x','docs/publish','site/publish','library/order','restore/public/1','storage/delete','storage/recovery','storage/policy','download-corrections/x','recalls/x','uploads/cleanup']) {
    assert.equal(sensitive('/api//' + path, 'POST'), true, path);
    assert.equal(sensitive('/api/' + path, 'GET'), false);
  }
  assert.equal(sensitive('/api/works/x', 'PUT'), false);
  const user = 'editor@example.invalid';
  const secret = new Secret({ size: 20 });
  const request = new Request('https://example.invalid/api/publish/x', { headers: { 'x-fimel-otp': new TOTP({secret}).generate() } });
  let used = false;
  const env = {
    ADMIN_TOTP_KEYS: JSON.stringify({[user]: secret.base32}),
    STEP_UP_LIMITER: {limit: async () => ({success:true})},
    PRIVATE: {put: async () => { if (used) return null; used = true; return {}; }} as unknown as R2Bucket,
  };
  await assert.rejects(stepUp(request, {...env, ADMIN_TOTP_KEYS: undefined}, user), {status:403});
  await assert.rejects(stepUp(request, {...env, STEP_UP_LIMITER:{limit: async()=>({success:false})}}, user), {status:429});
  await stepUp(request, env, user);
  await assert.rejects(stepUp(request, env, user), {status:403});
});

test('扫描签名校验签发方、文件摘要、大小、有效期和来源确认', async () => {
  const {privateKey, publicKey} = await generateKeyPair('ES256');
  const publicPem = await exportSPKI(publicKey);
  const content = {sha256:'a'.repeat(64), size:123};
  const sign = (sourceReviewed=true, exp='1d') => new SignJWT({...content, sourceReviewed, result:'clean'})
    .setProtectedHeader({alg:'ES256'}).setIssuer('fimel-scanner').setAudience('fimel-release')
    .setIssuedAt().setExpirationTime(exp).sign(privateKey);
  const token = await sign();
  await verifyReceipt(publicPem, token, content);
  for (const bad of [{...content, size:124}, {...content, sha256:'b'.repeat(64)}]) await assert.rejects(verifyReceipt(publicPem, token, bad));
  for (const bad of [await sign(false),await sign(true,'-10s'),token+'a']) await assert.rejects(verifyReceipt(publicPem, bad, content));
});

test('网关隐藏内部数据，停发先于缓存和范围请求，正常下载支持断点续传', async () => {
  let blocked=false;
  const bucket={
    head:async()=>({size:8,etag:'v1',httpEtag:'"v1"',httpMetadata:{cacheControl:'immutable',contentType:'application/zip'}}),
    get:async(key:string)=>key.startsWith('security/')?{json:async()=>({blocked})}:{body:'ok'},
  } as unknown as R2Bucket;
  const req=(key:string,headers:Record<string,string>={})=>download(new Request('https://download.studiofimel.com/'+key,{headers}),bucket);
  const key='works/tools/test/abc/file.zip';
  for(const path of ['metrics/works/x.json','security/recalls/test.json','metrics%2Fworks/a','data/snapshots/old.json'])
    assert.equal((await req(path)).status,404);
  const res=await req(key,{Range:'bytes=2-3'});
  assert.equal(res.status,206);
  assert.equal(res.headers.get('Content-Type'),'application/zip');
  assert.equal(res.headers.get('Content-Range'),'bytes 2-3/8');
  assert.match(res.headers.get('Cache-Control')!,/no-store/);
  assert.equal((await req(key,{Range:'bytes=8-'})).status,416);
  assert.equal((await req('data/works.json',{'If-None-Match':'"v1"'})).status,304);
  blocked=true;
  assert.equal((await req(key,{Range:'bytes=2-3','If-None-Match':'"v1"'})).status,410);
  assert.equal((await req('works/tools/test/old.exe')).status,410);
});

test('释放锁异常保留已完成操作的结果和未核实的写入记录', async () => {
  let gate = '';
  const bucket = {
    get:async () => gate ? {size:gate.length,httpEtag:'"v1"',json:async()=>JSON.parse(gate)} : null,
    put:async (_key:string, data:string) => { if(gate) throw new Error('rate limited'); gate=data; return {httpEtag:'"v1"'}; },
  } as unknown as R2Bucket;
  const result=await withStorageWriter(bucket,async()=>new Response('saved'));
  assert.equal(await result.text(),'saved');
  assert.equal(result.headers.get('X-Fimel-Storage-Pending'),'1');
  assert.equal(Object.keys(JSON.parse(gate).writers).length,1);
});
