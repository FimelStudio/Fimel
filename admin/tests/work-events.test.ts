import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {sumWorkEvents, workEventKey, type WorkEventDay} from '../../src/content/work-events';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import { collectWorkEvent, writeEvents, type WorkEvent } from '../../src/lib/work-event-worker';

test('队列只收到校验后的事件，存储不可用时拒绝确认且不写入公开桶',async()=>{
  const queued:WorkEvent[]=[];
  const queue={send:async(event:WorkEvent)=>{queued.push(event);}};
  const id=crypto.randomUUID();
  const submit=(target:typeof queue)=>collectWorkEvent(new Request('https://studiofimel.com/api/work-events',{
    method:'POST',headers:{Origin:'https://studiofimel.com','Content-Type':'application/json','X-Fimel-Event':id,'cf-connecting-ip':'192.0.2.99'},
    body:JSON.stringify({slug:'public-work',kind:'download',language:'zh'}),
  }),{
    get:async(key:string)=>{
      assert.equal(key,'data/works.json');
      return {json:async()=>({projects:[{slug:'public-work',status:'released',downloadUrl:'https://download.studiofimel.com/works/tools/public-work/release/test.zip'}]})};
    },
  } as unknown as Parameters<typeof writeEvents>[0],{limit:async()=>({success:true})},target);
  assert.equal((await submit(queue)).status,204);
  assert.deepEqual(queued,[{date:queued[0].date,id,slug:'public-work',kind:'download',language:'zh'}]);
  assert.equal((await submit({send:async()=>{throw Error('test queue unavailable');}})).status,503);
});

test('未启用队列时只向显式绑定的私有桶写入，缺少绑定时拒绝采集',async()=>{
  const writes:string[]=[];
  const catalogue={
    get:async()=>({json:async()=>({projects:[{slug:'public-work',status:'released'}]})}),
    put:async()=>{writes.push('public');return {};},
  } as unknown as Parameters<typeof writeEvents>[0];
  const metrics={
    get:async()=>null,
    put:async()=>{writes.push('private');return {};},
  } as unknown as Parameters<typeof writeEvents>[0];
  const submit=(target?:typeof metrics)=>collectWorkEvent(new Request('https://studiofimel.com/api/work-events',{
    method:'POST',headers:{Origin:'https://studiofimel.com','Content-Type':'application/json'},
    body:JSON.stringify({slug:'public-work',kind:'view'}),
  }),catalogue,{limit:async()=>({success:true})},undefined,target);
  assert.equal((await submit()).status,503);
  assert.equal((await submit(metrics)).status,204);
  assert.deepEqual(writes,['private']);
});

test('队列批量写入并在限流或重复投递时保留准确计数',async()=>{
  let raw='',attempts=0;
  const bucket={
    get:async()=>raw?{etag:'v1',json:async()=>JSON.parse(raw)}:null,
    put:async(_key:string,data:string)=>{if(++attempts===1)throw Error('rate limited');raw=data;return {};},
  } as unknown as Parameters<typeof writeEvents>[0];
  const group:WorkEvent[]=[
    {id:crypto.randomUUID(),date:'2026-12-10',slug:'a',kind:'download',language:'ja'},
    {id:crypto.randomUUID(),date:'2026-12-10',slug:'b',kind:'view'},
  ];
  await writeEvents(bucket,[...group,group[1]]);
  await writeEvents(bucket,group);
  assert.equal(attempts,2);
  assert.deepEqual(JSON.parse(raw).works,{a:{views:0,downloadClicks:1,downloadLanguages:{ja:1}},b:{views:1,downloadClicks:0}});
});

let mf:Miniflare;
before(async()=>{const bundle=await build({stdin:{contents:"import {collectWorkEvent} from './src/lib/work-event-worker';export default{fetch(request,env){return collectWorkEvent(request,env.PUBLIC,env.METRICS_LIMITER,undefined,env.METRICS)}}",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser'});mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-10-12',r2Buckets:['PUBLIC','METRICS'],ratelimits:{METRICS_LIMITER:{namespace_id:'11002',simple:{limit:45,period:60}}}}));await mf.ready;await(await mf.getR2Bucket('PUBLIC')).put('data/works.json',JSON.stringify({projects:[{slug:'public-work',status:'released',downloadUrl:'https://download.studiofimel.com/works/tools/public-work/1/a.zip'},{slug:'developing',status:'development'},{slug:'version-only',status:'released'},{slug:'store-only',status:'released',store:'https://example.com/store'},{slug:'release-page',status:'released',releasePage:'https://example.com/releases'}],releases:{'version-only':[{status:'released',files:[{publicUrl:'https://download.studiofimel.com/works/datapacks/version-only/v1/a.zip'}]}]}}));});
after(async()=>{await mf?.dispose();});
function request(slug:string,kind:string,origin='https://studiofimel.com',ip='192.0.2.1',language?:unknown){return mf.dispatchFetch('http://localhost/api/work-events',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','cf-connecting-ip':ip},body:JSON.stringify({slug,kind,language})});}
test('聚合浏览与点击分别计数，兼容官网和 GitHub Pages，存储不包含身份或 IP',async()=>{
  const responses=await Promise.all([request('public-work','view'),request('public-work','download','https://fimelstudio.github.io'),request('developing','view')]);assert.deepEqual(responses.map(r=>r.status),[204,204,204]);
  assert.equal((await (await mf.getR2Bucket('PUBLIC')).list({prefix:'metrics/'})).objects.length,0);
  const bucket=await mf.getR2Bucket('METRICS');const object=await bucket.get(`metrics/works/${new Date().toISOString().slice(0,10)}.json`);const raw=await object!.text();const day=JSON.parse(raw);assert.deepEqual(day.works['public-work'],{views:1,downloadClicks:1});assert.equal(day.works.developing.views,1);assert.ok(!raw.includes('192.0.2'));assert.ok(!raw.includes('@'));
  assert.equal((await request('public-work','view','https://evil.invalid')).status,403);assert.equal((await request('private-draft','view')).status,404);assert.equal((await request('developing','download')).status,404);assert.equal((await request('public-work','unknown')).status,422);
});
test('采集使用真实本地限流，失败不写入计数',async()=>{let limited=false;for(let n=0;n<50;n++){const r=await request('public-work','view','https://studiofimel.com','192.0.2.45');await r.text();if(r.status===429){limited=true;break;}}assert.ok(limited);});

test('新作品版本文件和平台入口可以采集，点击一次仅累计一次',async()=>{
  for(const slug of ['version-only','store-only','release-page'])assert.equal((await request(slug,'download')).status,204);
  const object=await(await mf.getR2Bucket('METRICS')).get(`metrics/works/${new Date().toISOString().slice(0,10)}.json`);
  const data=await object!.json() as {works:Record<string,{views:number;downloadClicks:number}>};
  for(const slug of ['version-only','store-only','release-page'])assert.deepEqual(data.works[slug],{views:0,downloadClicks:1});
});

test('旧客户端与三语点击并发写入同一天，不改变浏览量或重复计数', async () => {
  const slug = 'public-work';
  const bucket = await mf.getR2Bucket('METRICS');
  const day = async (): Promise<WorkEventDay> => {
    const date = new Date().toISOString().slice(0, 10);
    const stored = await bucket.get(workEventKey(date));
    return stored ? await stored.json() as WorkEventDay : {date, works:{}};
  };
  const before = (await day()).works[slug] ?? { views: 0, downloadClicks: 0 };
  const click = (language?: unknown) => request(slug, 'download', undefined, undefined, language);
  for (const value of [null, 'zh-Hant', 'fr', ['zh'], 'constructor', 1]) assert.equal((await click(value)).status, 422);
  assert.equal((await request(slug, 'view', undefined, undefined, 'zh')).status, 422);
  const responses = await Promise.all([click('ja'), click('zh'), click('en'), click()]);
  for (const response of responses) assert.equal(response.status, 204);
  assert.equal((await click('zh')).status, 204);
  assert.deepEqual((await day()).works[slug], {
    views: before.views, downloadClicks: before.downloadClicks + 5, downloadLanguages: { zh: 2, ja: 1, en: 1 },
  });
});

test('跨日汇总保留旧点击，错误语言分布不影响其他日期和作品', () => {
  const totals = sumWorkEvents([
    { slug:'a', views:1, downloadClicks:5 },
    { slug:'b', views:1, downloadClicks:1, downloadLanguages:{ja:1} },
    { slug:'a', views:1, downloadClicks:4, downloadLanguages:{zh:2, en:1} },
    { slug:'a', views:1, downloadClicks:1, downloadLanguages:{zh:1} },
    { slug:'a', views:1, downloadClicks:1, downloadLanguages:{ja:2} },
    { slug:'a', views:1, downloadClicks:1, downloadLanguages:{en:-1} },
  ]);
  assert.deepEqual(totals.get('a'), {views:5, downloadClicks:12, downloadLanguages:{zh:3, ja:0, en:1}});
  assert.equal(totals.get('b')?.downloadLanguages?.ja, 1);
});
