import {expect, test, type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {makeWork} from '../shared/model';
import {activeWorks, rankedLibrary} from '../shared/library-order';
import type {Library, PublicManifest} from '../shared/model';

async function setup(page:Page) {
  const catalogue = JSON.parse(readFileSync('public/works/catalogue.json','utf8'));
  const images = catalogue.projects.slice(0,8).map((p:{image:string})=>p.image);
  let library:Library={schemaVersion:1,works:Array.from({length:25},(_,i)=>{
    const work=makeWork();
    work.project.slug='sample-'+(i+1);
    work.project.title=i===0?'Java Player Pose':'作品 '+(i+1);
    work.project.type='mods';work.order=i+1;
    work.project.image=images[i%images.length];
    return work;
  })};
  const manifest:PublicManifest={schemaVersion:2,publicationId:'original',projects:library.works.slice(0,4).map(w=>w.project),releases:{}};
  let revision=1;
  const calls:string[]=[];
  const snapshot=()=>({library,public:manifest,etag:String(revision),publicEtag:'public1'});
  await page.route('**/api/library',route=>route.fulfill({json:snapshot()}));
  await page.route('**/api/works/*',route=>{
    const {work}=route.request().postDataJSON();
    library.works[0]=work;revision++;
    return route.fulfill({json:snapshot()});
  });
  await page.route('**/api/library/order',route=>{
    const req=route.request();
    const {ids}=req.postDataJSON();
    calls.push(req.method());
    expect(req.headers()['if-match']).toBe(String(revision));
    expect(ids).toHaveLength(25);
    if(req.method()==='PUT'){
      library=rankedLibrary(library,ids);
      return route.fulfill({json:{saved:true,etag:String(++revision)}});
    }
    expect(req.headers()['x-public-etag']).toBe('public1');
    expect(activeWorks(library.works).map(w=>w.id)).toEqual(ids);
    return route.fulfill({json:{publicationId:'sorted',publicEtag:'public2'}});
  });
  await page.route('https://studiofimel.com/**',route=>{
    const asset = new URL(route.request().url()).pathname.slice(1);
    return images.includes(asset) ? route.fulfill({path:path.resolve('public',asset)}) : route.abort();
  });
  await page.goto('/');
  await expect(page.locator('.work-row')).toHaveCount(20);
  return {calls,snapshot};
}

test('方块与列表共享筛选、翻页、记忆偏好和编辑，保存后可改分类',async({page})=>{
  const {snapshot}=await setup(page);
  await page.getByRole('button',{name:'下一页'}).click();
  await page.getByRole('button',{name:'方块视图'}).click();
  await expect(page.locator('.library-card')).toHaveCount(5);
  await page.getByLabel('搜索作品').fill('Java Player');
  await expect(page.locator('.library-card')).toHaveCount(1);
  await page.getByRole('button',{name:'列表视图'}).click();
  await expect(page.locator('.work-row')).toHaveCount(1);
  await page.getByRole('button',{name:'方块视图'}).click();
  await page.reload();
  await expect(page.locator('.library-card')).toHaveCount(20);
  await expect.poll(()=>page.locator('.library-card img').first().evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({path:'.artifacts/library-grid.png'});
  await page.locator('.library-card').first().click();
  await expect(page.getByLabel('稳定 slug')).toBeDisabled();
  await page.getByLabel('分类',{exact:true}).selectOption('tools');
  await page.getByRole('button',{name:'保存草稿',exact:true}).first().click();
  await expect(page.getByText(/草稿已保存到私有存储/)).toBeVisible();
  expect(snapshot().library.works[0].project).toMatchObject({type:'tools',assetType:'mods'});
  await page.getByRole('button',{name:'第 1 名 · 调整排序'}).click();
  await expect(page.locator('.rank-current')).toContainText('Java Player Pose');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'返回',exact:true}).click();
  await page.getByLabel('作品分类').selectOption('tools');
  await expect(page.locator('.library-card')).toHaveCount(1);
  await page.setViewportSize({width:390,height:820});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('跨页输入名次、拖动、撤销，批量保存和单独同步顺序',async({page})=>{
  const {calls}=await setup(page);
  await page.getByLabel('搜索作品').fill('sample-25');
  const open=page.getByRole('button',{name:'作品排序',exact:true});
  await open.click();
  const dialog=page.getByRole('dialog',{name:'作品排序'});
  const rows=dialog.locator('li');
  await expect(rows).toHaveCount(25);
  await dialog.getByLabel('定位作品').fill('sample-25');
  await dialog.getByLabel('定位作品').press('Enter');
  await expect(rows.last()).toBeInViewport();
  const move=dialog.getByLabel('作品 25 排名',{exact:true});
  await move.fill('1');await move.press('Enter');
  await expect(rows.first()).toContainText('作品 25');
  await rows.nth(1).locator('.rank-grip').dragTo(rows.nth(3));
  await expect(rows.nth(3)).toContainText('Java Player Pose');
  await dialog.getByRole('button',{name:'撤销'}).click();
  await expect(rows.nth(1)).toContainText('Java Player Pose');
  await dialog.getByRole('button',{name:'下移 Java Player Pose'}).click();
  await page.screenshot({path:'.artifacts/library-order.png'});
  await dialog.getByRole('button',{name:'保存排序',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  expect(calls).toEqual(['PUT']);
  await page.reload();await expect(page.locator('.work-row').first()).toContainText('作品 25');
  await open.click();
  await page.setViewportSize({width:390,height:820});
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth&&d.getBoundingClientRect().right<=innerWidth)).toBe(true);
  await dialog.getByRole('button',{name:'同步官网排序',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  expect(calls).toEqual(['PUT','POST']);
});

test('同步失败保留已保存的顺序，可单独重试，不重复保存',async({page})=>{
  const {calls}=await setup(page);
  let fail=true;
  await page.route('**/api/library/order',route=>{
    if(fail&&route.request().method()==='POST'){
      fail=false;
      return route.fulfill({status:503,json:{error:'同步暂不可用'}});
    }
    return route.fallback();
  });
  await page.getByRole('button',{name:'作品排序',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'下移 Java Player Pose'}).click();
  await dialog.getByRole('button',{name:'保存并同步官网'}).click();
  await expect(dialog.getByRole('alert')).toContainText('排序已保存到作品库');
  await dialog.getByRole('button',{name:'同步官网排序'}).click();
  await expect(dialog).toHaveCount(0);
  expect(calls).toEqual(['PUT','POST']);
});
