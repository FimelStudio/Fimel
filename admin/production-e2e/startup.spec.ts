import { expect, test } from '@playwright/test';
import {makeWork} from '../shared/model';
test('production CSP permits startup and editing; weakened CDN ETag does not cause false conflicts',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const response=await page.goto('/');expect(response?.headers()['content-security-policy']).not.toContain('unsafe-eval');
  expect(response?.headers()['content-security-policy']).not.toMatch(/script-src [^;]*'unsafe-inline'/);
  await expect(page.getByRole('heading',{name:'作品库',exact:true})).toBeVisible();
  await expect(page.getByLabel('当前登录用户')).toHaveText('预览账号');
  for (const width of [2560,1920,1440,768,390,320]) {
    await page.setViewportSize({width,height:1080});
    expect(await page.locator('.admin-header').evaluate(element=>Math.round(element.getBoundingClientRect().width))).toBe(width);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.getByLabel('当前登录用户')).toBeVisible();
    const main=await page.locator('.admin-main').boundingBox();expect(Math.round(main!.x+main!.width)).toBe(width);
  }
  await page.setViewportSize({width:1920,height:1080});
  await page.getByRole('button',{name:'新建作品',exact:true}).click();
  await page.getByLabel('作品名称',{exact:true}).fill('生产策略下的草稿');await page.getByLabel('稳定 slug').fill('csp-draft');
  await page.getByRole('button',{name:'保存草稿',exact:true}).first().click();
  await expect(page.getByText('草稿已保存到私有存储。')).toBeVisible();
  expect(errors).toEqual([]);
});

test('默认发布不要求签名，手机端只显示停发操作',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route('**/api/recalls/default-safe',route=>route.fulfill({json:{blocked:false,scanRequired:false}}));
  await page.goto('/');
  await page.getByRole('button',{name:'新建作品',exact:true}).click();
  await page.getByLabel('作品名称',{exact:true}).fill('常规发行验收');
  await page.getByLabel('稳定 slug').fill('default-safe');
  await page.getByRole('button',{name:'保存草稿',exact:true}).first().click();
  const panel=page.locator('.release-security');
  await panel.locator('summary').click();
  await expect(panel.getByRole('button',{name:'紧急停发'})).toBeVisible();
  await expect(panel.getByLabel('导入审核凭证')).toHaveCount(0);
  await expect(panel).not.toContainText('扫描凭证');
});

test('手机端导入审核凭证，停发先确认标识，再验证并保留操作版本',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  let verified=false;
  let attempts=0;
  await page.route('**/api/release-scans',async route=>{
    expect(route.request().postDataJSON()).toEqual(['test.receipt.value']);
    await route.fulfill({json:{receipts:[{}]}});
  });
  await page.route('**/api/recalls/preview-safe',async route=>{
    const request=route.request();
    if(request.method()==='GET')return route.fulfill({json:{blocked:false,etag:'"before"',scanRequired:true}});
    expect(request.headers()['if-match']).toBe('"before"');
    expect(request.postDataJSON()).toEqual({slug:'preview-safe',blocked:true});
    attempts++;
    if(attempts===1)return route.fulfill({status:428,json:{kind:'step-up'}});
    verified=request.headers()['x-fimel-otp']==='123456';
    return route.fulfill({json:{blocked:true,etag:'"after"',scanRequired:true}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'新建作品',exact:true}).click();
  await page.getByLabel('作品名称',{exact:true}).fill('手机发行审核验收');
  await page.getByLabel('稳定 slug').fill('preview-safe');
  await page.getByRole('button',{name:'保存草稿',exact:true}).first().click();
  await page.locator('.release-security summary').click();
  const panel=page.locator('.release-security');
  await expect(panel.getByRole('button',{name:'紧急停发'})).toBeVisible();
  await panel.getByLabel('导入审核凭证').setInputFiles({name:'审核文件.jwt',mimeType:'text/plain',buffer:Buffer.from('test.receipt.value')});
  await expect(panel).toContainText('已验证并导入 1 份凭证');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  page.on('dialog',async dialog=>dialog.accept(dialog.message().includes('身份验证器')?'123456':'preview-safe'));
  await panel.getByRole('button',{name:'紧急停发'}).click();
  await expect(panel.getByRole('button',{name:/恢复下载/})).toBeVisible();
  expect(attempts).toBe(2);
  expect(verified).toBe(true);
});

test('identity loading failure is visible and never pretends to be another administrator',async({page})=>{
  await page.route('**/api/session',route=>route.fulfill({status:503,json:{error:'身份不可用'}}));
  await page.goto('/');await expect(page.getByLabel('当前登录用户')).toHaveText('身份读取失败');
});

test('administrator log shows identity, work and before/after fields with honest results',async({page})=>{
  await page.route('**/api/audit?days=7',route=>route.fulfill({json:{currentActorId:'test-admin',actors:{'test-admin':'测试管理员'},truncated:false,events:[{schemaVersion:2,id:'event1',actorId:'test-admin',operation:'save-library',time:'2026-10-14T10:00:00Z',status:'success',changes:[{workId:'work1',slug:'test-work',title:'测试作品',action:'updated',fields:[{name:'作品名称',before:'旧名称',after:'新名称'}]}]}]}}));
  await page.goto('/');await page.getByRole('button',{name:'管理员日志',exact:true}).click();
  await expect(page.getByRole('heading',{name:'管理员日志',exact:true})).toBeVisible();
  await expect(page.locator('.audit-heading p')).toContainText('测试管理员（你）');await page.locator('summary').click();
  await expect(page.getByRole('cell',{name:'旧名称',exact:true})).toBeVisible();await expect(page.getByRole('cell',{name:'新名称',exact:true})).toBeVisible();await expect(page.locator('.audit-heading .badge')).toHaveText('已完成');
  await page.getByLabel('搜索日志中的作品或字段').fill('不匹配');await expect(page.getByText('暂无匹配的操作记录')).toBeVisible();
});

test('domain statistics distinguish visits, whole-zone IPs and file requests; no overflow on mobile',async({page})=>{
  const work=makeWork();work.project.slug='long-title-example';work.project.title={zh:'这是一个名称较长且包含多个版本说明的工作室作品'};
  await page.route('**/api/library',route=>route.fulfill({json:{library:{schemaVersion:1,works:[work]},public:{schemaVersion:2,publicationId:'empty',projects:[],releases:{}},publicEtag:'"empty"',etag:'"preview"'}}));
  await page.route('**/api/analytics?days=7',route=>route.fulfill({json:{generatedAt:'2026-10-14T10:00:00Z',from:'2026-10-14T00:00:00Z',to:'2026-10-15T00:00:00Z',timeZone:'UTC',domains:[{date:'2026-10-14',host:'studiofimel.com',requests:12,visits:4,bytes:1024}],zoneVisitors:[{date:'2026-10-14',requests:20,uniqueIPs:8}],downloadDays:[{date:'2026-10-14',requests:3,bytes:10000}],files:[{date:'2026-10-14',path:'/works/tools/example/1.0/tool.zip',slug:'example',requests:3,bytes:10000}],filesTruncated:false}}));
  await page.goto('/');await page.getByRole('button',{name:'访问与下载统计',exact:true}).click();
  await expect(page.getByRole('heading',{name:'访问与下载统计',exact:true})).toBeVisible();await expect(page.getByRole('columnheader',{name:'全站独立 IP',exact:true})).toBeVisible();await expect(page.getByRole('cell',{name:'/works/tools/example/1.0/tool.zip',exact:true})).toBeVisible();
  for(const width of [390,320]){await page.setViewportSize({width,height:844});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});

test('unconnected analytics shows an explicit error instead of invented traffic',async({page})=>{
  await page.route('**/api/analytics?days=7',route=>route.fulfill({status:503,json:{error:'域名统计尚未连接'}}));
  await page.goto('/');await page.getByRole('button',{name:'访问与下载统计',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('域名统计尚未连接');await expect(page.locator('.metrics-grid')).toHaveCount(0);
});

test('official import previews all 28 works, keeps existing edits and saves only after explicit review',async({page})=>{
  const saved=makeWork();saved.project.slug='existing-private';saved.project.title='保留的私有草稿';let writes=0;
  const server={schemaVersion:1,works:[saved]};
  await page.route('**/api/works/*',async route=>{writes++;const input=route.request().postDataJSON();expect(input.base).toBeNull();expect(input.work.id).not.toBe(saved.id);server.works.push(input.work);await route.fulfill({json:{saved:true,library:server,public:{schemaVersion:2,publicationId:'empty',projects:[],releases:{}},publicEtag:'"empty"',etag:'"after-import"'}});});
  await page.route('**/api/library',async route=>{
    if(route.request().method()==='PUT'){writes++;const input=route.request().postDataJSON();expect(input.works).toHaveLength(29);expect(input.works[0]).toEqual(saved);await route.fulfill({json:{saved:true,etag:'"after-import"'}});return;}
    await route.fulfill({json:{library:{schemaVersion:1,works:[saved]},public:{schemaVersion:2,publicationId:'empty',projects:[],releases:{}},publicEtag:'"empty"',etag:'"before-import"'}});
  });
  await page.goto('/');await page.getByRole('button',{name:'导入现有作品',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'导入作品预览'});await expect(dialog).toContainText('新增 28 个作品');await expect(dialog.getByRole('row')).toHaveCount(29);expect(writes).toBe(0);
  await dialog.getByRole('button',{name:'合并到编辑区'}).click();await expect(page.getByText('29 个在用作品 · 0 个后台已发布',{exact:true})).toBeVisible();expect(writes).toBe(0);
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();await expect(page.getByText('草稿已保存到私有存储。')).toBeVisible();expect(writes).toBe(28);expect(server.works).toHaveLength(29);expect(server.works[0]).toEqual(saved);
});

test('生产构建发现新版本时保留编辑，保存成功后才刷新',async({page})=>{
  let writes=0;
  await page.route('**/api/works/*',async route=>{writes++;const {work}=route.request().postDataJSON();await route.fulfill({json:{saved:true,etag:'"new-version"',library:{schemaVersion:1,works:[work]},public:{schemaVersion:2,publicationId:'empty',projects:[],releases:{}},publicEtag:'"empty"'}});});
  const startup=await page.goto('/');const html=await startup!.text();await page.getByRole('button',{name:'新建作品',exact:true}).click();await page.getByLabel('作品名称',{exact:true}).fill('刷新前保留的编辑');await page.getByLabel('稳定 slug').fill('retain-on-update');
  const moduleSrc=await page.locator('script[type="module"][src]').first().getAttribute('src');
  expect(moduleSrc).toMatch(/^\/assets\/index-.+\.js$/);
  await page.route('http://127.0.0.1:4177/',async route=>{if(route.request().isNavigationRequest())return route.continue();await route.fulfill({status:200,contentType:'text/html',body:html.replace(moduleSrc!,'/assets/new-release.js')});});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.getByText('后台已有新版本。',{exact:false})).toBeVisible();await expect(page.getByLabel('作品名称',{exact:true})).toHaveValue('刷新前保留的编辑');expect(writes).toBe(0);
  await page.getByRole('button',{name:'保存全部草稿并刷新',exact:true}).click();await expect(page.getByRole('heading',{name:'作品库',exact:true})).toBeVisible();expect(writes).toBe(1);
});
