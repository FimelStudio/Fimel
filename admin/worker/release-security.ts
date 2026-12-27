import { recallKey, readRecall } from '../../src/lib/public-download';
import { importSPKI, jwtVerify } from 'jose';
import { PUBLIC_ORIGIN, type Asset, type PublicManifest } from '../shared/model';
import type { Project } from '../../src/content/projects';
import { ApiError, EMPTY_ETAG, expectMatch, json, putJson, readJson } from './http';

type ReleaseEnv = { PUBLIC:R2Bucket; PRIVATE:R2Bucket; RELEASE_SCAN_PUBLIC_KEY?:string };
type Digest = Pick<Asset, 'sha256' | 'size'>;
// Only a server-side binding enables signature enforcement. A malformed key fails closed.
const scanRequired = (env:ReleaseEnv) => env.RELEASE_SCAN_PUBLIC_KEY !== undefined;
const receiptKey = (hash:string) => 'security/scans/'+hash+'.jwt';

export async function verifyReceipt(pem: string | undefined, jwt: string, file?: Digest) {
  if (!pem) throw new ApiError(403, '尚未配置可信扫描公钥。');
  try {
    const {payload} = await jwtVerify(jwt, await importSPKI(pem, 'ES256'), {
      issuer:'fimel-scanner', audience:'fimel-release', algorithms:['ES256'],
      requiredClaims:['exp','iat'], maxTokenAge:'7d',
    });
    const { sha256, size } = payload;
    if (payload.result !== 'clean' || payload.sourceReviewed !== true ||
        typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) ||
        typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0 ||
        (file && (sha256 !== file.sha256 || size !== file.size))) throw Error();
    return {sha256,size};
  } catch { throw new ApiError(422, '审核凭证无效、已过期或与文件不符。请重新审核来源并扫描。'); }
}

export async function saveReceipts(request: Request, env: ReleaseEnv) {
  const tokens = await readJson(request, 65536);
  if (!Array.isArray(tokens) || !tokens.length || tokens.length > 50 || tokens.some(t => typeof t !== 'string' || t.length > 2048))
    throw new ApiError(422, '请导入 1 至 50 份审核凭证。');
  const receipts = await Promise.all(tokens.map(jwt => verifyReceipt(env.RELEASE_SCAN_PUBLIC_KEY, jwt)));
  for (const [i,file] of receipts.entries()) {
    const saved = await env.PRIVATE.put(receiptKey(file.sha256), tokens[i]);
    if (!saved) throw new ApiError(503, '未能保存审核凭证。');
  }
  return json({receipts});
}

async function recallState(bucket:R2Bucket, slug:string) {
  try { return await readRecall(bucket,slug) ?? {blocked:false,etag:EMPTY_ETAG}; }
  catch { throw new ApiError(503, '无法核对停发状态，请稍后重试。'); }
}

export async function recallRoute(request:Request, env:ReleaseEnv, slug:string) {
  const state = await recallState(env.PUBLIC,slug);
  if (request.method === 'GET') return json({...state,scanRequired:scanRequired(env)},200,state.etag);
  if (request.method !== 'PUT') throw new ApiError(405,'仅支持读取或修改停发状态。');
  expectMatch(request,state.etag);
  const input = await readJson(request,1024) as {slug?:unknown;blocked?:unknown};
  if (input?.slug !== slug || typeof input.blocked !== 'boolean') throw new ApiError(422,'请输入完整作品标识确认操作。');
  const result = await putJson(env.PUBLIC,recallKey(slug),{blocked:input.blocked},state.etag);
  return json({blocked:input.blocked,scanRequired:scanRequired(env)},200,result.httpEtag);
}

// Check the entire set before copying the first file, including on snapshot restore.
export async function checkReleases(env:ReleaseEnv, project:Project, files:Asset[], before:PublicManifest, localTest:boolean) {
  const {slug} = project;
  if ((await recallState(env.PUBLIC,slug)).blocked) throw new ApiError(409, slug+' 已紧急停发，请先完成安全核查。');
  if (localTest) return;
  const previous = before.projects.find(p=>p.slug===slug);
  const oldFiles = (before.releases[slug] ?? []).flatMap(release=>release.files);
  if ((project.download && project.download !== previous?.download) ||
      (project.fallbackDownload && project.fallbackDownload !== previous?.fallbackDownload) ||
      (project.downloadUrl && project.downloadUrl !== previous?.downloadUrl && !files.length))
    throw new ApiError(422, '新增或替换下载请通过发行版本上传文件。');
  for (const file of files) {
    const old = oldFiles.find(item => item.id===file.id && item.sha256===file.sha256 && item.size===file.size);
    if (!file.privateKey) {
      if (!file.publicUrl?.startsWith(PUBLIC_ORIGIN+'/works/'+(project.assetType ?? project.type)+'/'+slug+'/'))
        throw new ApiError(422, '下载文件目录与作品不符。');
      const existing = await env.PUBLIC.head(new URL(file.publicUrl).pathname.slice(1));
      if (!existing || existing.size !== file.size || (existing.customMetadata?.sha256 !== file.sha256 && old?.publicUrl !== file.publicUrl))
        throw new ApiError(422, '无法核对发行文件，请重新上传。');
    }
    if (!scanRequired(env) || (old && (file.privateKey || old.publicUrl === file.publicUrl))) continue;
    const receipt = await env.PRIVATE.get(receiptKey(file.sha256));
    if (!receipt) throw new ApiError(422, file.name+' 缺少审核凭证。请核对来源、扫描并导入签名结果。');
    await verifyReceipt(env.RELEASE_SCAN_PUBLIC_KEY, await receipt.text(),file);
  }
}
