import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { Secret, TOTP } from 'otpauth';
import { generateKeyPair, exportSPKI, SignJWT } from 'jose';
import { makeWork } from '../shared/model';

for (const {enabled,scan} of [{enabled:false,scan:false},{enabled:false,scan:true},{enabled:true,scan:true}]) test(`真实 R2 模拟身份验证、发布、停发与历史下载，二次验证${enabled?'开启':'默认关闭'}，签名${scan?'开启':'默认关闭'}`,async()=>{
  const bundle=await build({stdin:{contents:`
    import admin from './admin/worker/index';
    import gateway from './admin/download-gateway';
    export default {fetch(request,env){
      if(new URL(request.url).hostname==='download.studiofimel.com')return gateway.fetch(request,env);
      return admin.fetch(request,env,{access:{aud:'test',getIdentity:async()=>({email:'test@example.invalid'})}});
    }}`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser'});
  const {privateKey,publicKey}=await generateKeyPair('ES256');
  const secret=new Secret({size:20}), otp=new TOTP({secret});
  const origin='https://admin.studiofimel.com';
  const runtime=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,
    compatibilityDate:'2026-10-14',r2Buckets:['PRIVATE','PUBLIC','METRICS'],
    ratelimits:{STEP_UP_LIMITER:{namespace_id:'11003',simple:{limit:5,period:60}}},
    bindings:{...(enabled?{ADMIN_STEP_UP_ENABLED:'true'}:{}),ADMIN_ORIGIN:origin,ACCESS_AUD:'test',ACCESS_ISSUER:'https://test.invalid',ADMIN_EMAILS:'test@example.invalid',
      ...(enabled?{ADMIN_TOTP_KEYS:JSON.stringify({'test@example.invalid':secret.base32})}:{}),...(scan?{RELEASE_SCAN_PUBLIC_KEY:await exportSPKI(publicKey)}:{})}}));
  try {
    const priv=await runtime.getR2Bucket('PRIVATE'),pub=await runtime.getR2Bucket('PUBLIC');
    const work=makeWork();
    work.project.slug='test-file'; work.project.title='测试'; work.project.status='released';
    work.markdown.description={zh:'测试发布'};
    const payload=Buffer.from('test payload'),sha256=createHash('sha256').update(payload).digest('hex');
    const asset={id:'file',name:'file.zip',mime:'application/zip',size:payload.length,sha256,privateKey:'uploads/verified/file/file.zip'};
    work.versions=[{id:'version',label:'1.0',status:'released',gameVersions:['1.21'],date:'2026-10-14',changelog:'测试',files:[asset]}];
    await priv.put(asset.privateKey,payload,{httpMetadata:{contentType:asset.mime},customMetadata:{sha256,workId:work.id,assetId:asset.id,versionId:'version'}});
    const state=await priv.put('state/library.json',JSON.stringify({schemaVersion:1,works:[work]}));
    const write=(path:string,token:string,body:unknown,method='POST')=>runtime.dispatchFetch(origin+'/api/'+path,{
      method,body:JSON.stringify(body),headers:{Origin:origin,'Content-Type':'application/json','X-Fimel-CSRF':'1',
        'If-Match':method==='PUT'?'"empty"':state!.httpEtag,'X-Public-ETag':'"empty"','X-Fimel-OTP':token},
    });
    const publish=(token:string)=>write('publish/'+work.id,token,{});
    if(enabled)assert.equal((await publish('')).status,428);
    if (scan) {
      const denied=await publish(enabled?otp.generate({timestamp:Date.now()-30000}):'');
      assert.equal(denied.status,422,await denied.text());
      assert.equal((await pub.list()).objects.length,0);
      const token=await new SignJWT({sha256,size:payload.length,sourceReviewed:true,result:'clean'})
        .setProtectedHeader({alg:'ES256'}).setIssuer('fimel-scanner').setAudience('fimel-release').setIssuedAt().setExpirationTime('1h').sign(privateKey);
      const imported=await write('release-scans','',[token]);
      assert.equal(imported.status,200,await imported.text());
    } else {
      const rejected = await write('release-scans','',['untrusted']);
      assert.equal(rejected.status,403);
    }
    const status=await runtime.dispatchFetch(origin+'/api/recalls/test-file');
    assert.equal((await status.json() as {scanRequired:boolean}).scanRequired,scan);
    const code=enabled?otp.generate():'';
    const success=await publish(code);
    assert.equal(success.status,200,await success.text());
    const manifest=await (await pub.get('data/works.json'))!.json() as {projects:{downloadUrl:string}[]};
    const link=manifest.projects[0].downloadUrl;
    const first=await runtime.dispatchFetch(link,{headers:{Range:'bytes=0-3'}});
    assert.equal(first.status,206);
    assert.equal(await first.text(),'test');
    const stop=(value:string)=>write('recalls/test-file',value,{slug:'test-file',blocked:true},'PUT');
    if(enabled)assert.equal((await stop(code)).status,403);
    const stopped=await stop(enabled?otp.generate({timestamp:Date.now()+30000}):'');
    assert.equal(stopped.status,200,await stopped.text());
    assert.equal((await runtime.dispatchFetch(link)).status,410);
    assert.equal((await runtime.dispatchFetch(link,{method:'HEAD'})).status,410);
    assert.ok(await priv.head(asset.privateKey));
    assert.ok(await pub.head(new URL(link).pathname.slice(1)));
  } finally { await runtime.dispose(); }
});
