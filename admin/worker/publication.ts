import { PUBLIC_ORIGIN } from '../shared/model';
import type { Asset, PublicManifest, Work } from '../shared/model';
import type { Project, ProjectTab, LocalizedText } from '../../src/content/projects';
import { ApiError, putJson } from './http';
import { backup, MANIFEST_KEY } from './storage';
import { referencedImages } from '../shared/markdown';
import { releaseProject } from '../../src/content/releases';

export async function publishedWork(work: Work, privateBucket: R2Bucket, publicBucket: R2Bucket, publicationId: string, existingPublishedDate?: string) {
  if (work.workflow === 'archived') throw new ApiError(422, '归档作品须先恢复为草稿。');
  if (!work.coverId && !work.project.image.trim()) throw new ApiError(422, '发布前请选择上传封面，或填写已有封面地址。');
  if(!Object.values(work.markdown.description).some(value=>value?.trim()))throw new ApiError(422,'发布前至少填写一种语言的作品详情。');
  const project: Project = structuredClone(work.project);
  if (project.status === 'released' && !project.published && existingPublishedDate) project.published = existingPublishedDate;
  const releaseAssets = work.versions.filter(v => v.status === 'released').flatMap(v => v.files);
  const referenced = referencedImages(work.markdown);
  const images = work.gallery.filter(asset => asset.id === work.coverId || asset.id === work.featuredCoverId || referenced.has(asset.id));
  const publicAssets = new Map<string, string>();
  for (const asset of [...images, ...releaseAssets]) {
    const release = work.versions.find(v => v.files.some(f => f.id === asset.id));
    const kind = release ? 'works' : 'images';
    const version = release ? `${release.label}-${asset.id}` : asset.id;
    const key = `${kind}/${project.assetType ?? project.type}/${project.slug}/${version}/${asset.name}`;
    publicAssets.set(asset.id, await publishAsset(work, asset, privateBucket, publicBucket, key, release?.id, asset.id === work.featuredCoverId));
  }
  if (work.coverId) project.image = publicAssets.get(work.coverId)!;
  if (work.featuredCoverId) project.featuredImage = publicAssets.get(work.featuredCoverId)!;
  else if (project.featuredImage) {
    // Retained public artwork must still refer to a verified image owned by this work.
    const prefix = `${PUBLIC_ORIGIN}/images/${project.assetType ?? project.type}/${project.slug}/`;
    if (!project.featuredImage.startsWith(prefix)) throw new ApiError(422, '精选封图请从已验证的上传图片中选择。');
    const existing = await publicBucket.head(new URL(project.featuredImage).pathname.slice(1));
    if (!existing?.customMetadata?.assetId || !existing.customMetadata.sha256 || !existing.httpMetadata?.contentType?.startsWith('image/')) throw new ApiError(422, '精选封图未完成验证或不存在。');
  }
  const content: Project['content'] = {};
  for (const tab of ['description', 'changelog', 'versions'] as ProjectTab[]) {
    const paths: Record<string, string> = {};
    for (const [locale, markdown] of Object.entries(work.markdown[tab])) {
      let body = markdown;
      for (const [id, url] of publicAssets) body = body.replaceAll(`fimel-asset:${id}`, url);
      if (/fimel-asset:/.test(body)) throw new ApiError(422, '正文引用了未发布资源。');
      const key = `content/${project.slug}/${publicationId}/${tab}.${locale}.md`;
      const saved = await publicBucket.put(key, body, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'text/markdown; charset=utf-8', cacheControl: 'public, max-age=31536000, immutable' } });
      if (!saved) throw new ApiError(409, '正文快照已存在。');
      paths[locale] = `${PUBLIC_ORIGIN}/${key}`;
    }
    if (!Object.keys(paths).length) throw new ApiError(422, `${tab} 至少需要一种语言正文。`);
    content[tab] = paths as LocalizedText;
  }
  project.content = content;
  const releases = work.versions.filter(v => v.status === 'released').map(v => ({ ...v,status:'released' as const,
    files: v.files.map(a => ({ id: a.id, name: a.name, ...(a.displayName?{displayName:a.displayName}:{}), size: a.size, mime: a.mime, sha256: a.sha256, ...(a.primary ? { primary: true } : {}), publicUrl: publicAssets.get(a.id)! })),
  }));
  Object.assign(project,releaseProject(project,releases,new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'})));
  if (project.downloadUrl) {
    const key = new URL(project.downloadUrl).pathname.slice(1);
    if (!await publicBucket.head(key)) throw new ApiError(422, '主下载对象不存在，不能发布。');
    project.downloadSlug ??= project.slug;
  }
  return { project, releases };
}
async function publishAsset(work: Work, asset: Asset, priv: R2Bucket, pub: R2Bucket, key: string, versionId?: string, featured = false) {
  if (!asset.privateKey) {
    const directory = work.project.assetType ?? work.project.type;
    if (versionId && !asset.publicUrl?.startsWith(`${PUBLIC_ORIGIN}/works/${directory}/${work.project.slug}/`)) throw new ApiError(422, '发行文件的目录与作品不匹配。');
    const existing = asset.publicUrl ? await pub.head(new URL(asset.publicUrl).pathname.slice(1)) : null;
    if (!asset.publicUrl || !existing) throw new ApiError(422, '已发布资源不存在。');
    if (featured && (!asset.publicUrl.startsWith(`${PUBLIC_ORIGIN}/images/${directory}/${work.project.slug}/`) || existing.customMetadata?.assetId !== asset.id || existing.customMetadata.sha256 !== asset.sha256 || existing.httpMetadata?.contentType !== asset.mime || !asset.mime.startsWith('image/'))) throw new ApiError(422, '精选封图未完成验证或不属于当前作品。');
    return asset.publicUrl;
  }
  // A text-only republish needs metadata, never an unread private download stream.
  // In particular, do not open every image/archive before checking its public copy.
  const verified = await priv.head(asset.privateKey);
  const validSource = (source: R2Object | null): source is R2Object => !!source && source.size === asset.size && source.customMetadata?.workId === work.id &&
    source.customMetadata.assetId === asset.id && source.customMetadata.sha256 === asset.sha256 &&
    source.customMetadata.versionId === (versionId ?? '') && source.httpMetadata?.contentType === asset.mime;
  if (!validSource(verified)) throw new ApiError(422, '资源未完成验证或不属于此作品/版本。');
  const existing = await pub.head(key);
  if (existing) {
    if (existing.customMetadata?.sha256 !== asset.sha256 || existing.customMetadata.assetId !== asset.id || existing.size !== asset.size || existing.httpMetadata?.contentType !== asset.mime) throw new ApiError(409, '目标文件存在且验证信息不同，禁止覆盖。');
  } else {
    const source = await priv.get(asset.privateKey);
    if (!source) throw new ApiError(422, '私有资源已不存在，请重新上传。');
    try {
      if (!validSource(source) || source.httpEtag !== verified.httpEtag) throw new ApiError(409, '资源在发布校验期间已改变，请重新核对。');
      const result = await pub.put(key, source.body, { sha256: asset.sha256, onlyIf: { etagDoesNotMatch: '*' },
        httpMetadata: { contentType: asset.mime, cacheControl: versionId ? 'private, no-store' : 'public, max-age=31536000, immutable', ...(versionId ? { contentDisposition: `attachment; filename="${asset.name}"; filename*=UTF-8''${encodeURIComponent(asset.displayName??asset.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}` } : {}) },
        customMetadata: { sha256: asset.sha256, assetId: asset.id } });
      if (!result) throw new ApiError(409, '目标文件已存在，未覆盖。');
    } finally {
      // R2 may reject a conditional write before consuming its source stream.
      if (!source.body.locked) await source.body.cancel().catch(() => {});
    }
  }
  return `${PUBLIC_ORIGIN}/${key}`;
}
export async function commitPublication(priv: R2Bucket, pub: R2Bucket, before: PublicManifest, after: PublicManifest, etag: string) {
  await backup(priv, before, 'public');
  await putJson(priv, `snapshots/${after.publicationId}.json`, after);
  await putJson(pub, `data/snapshots/${after.publicationId}.json`, after);
  // Last write is the public manifest; failed CAS leaves only unreachable immutable snapshots.
  return putJson(pub, MANIFEST_KEY, after, etag);
}
