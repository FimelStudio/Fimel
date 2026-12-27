import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { securityHeaders } from '../src/lib/security-headers';

await writeFile('dist/_headers', '/*\n'+Object.entries(securityHeaders).map(([name,value])=>'  '+name+': '+value+'\n').join(''));
const catalogue = JSON.parse(await readFile('public/works/catalogue.json','utf8')) as {projects:{image:string}[]};
for (const path of new Set(catalogue.projects.map(p=>p.image))) {
  if (!/^assets\/images\/works\/[a-z0-9-]+\/cover\.(png|jpe?g|webp)$/i.test(path)) continue;
  const folder='dist/'+path.slice(0,path.lastIndexOf('/'));
  await mkdir(folder,{recursive:true});
  for (const width of [160,240,320]) {
    await sharp('public/'+path).rotate().resize({width,withoutEnlargement:true})
      .webp({quality:81}).toFile('dist/'+path+'.'+width+'.webp');
  }
}
