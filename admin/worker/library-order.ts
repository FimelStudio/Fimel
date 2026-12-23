import { activeWorks, orderedProjects, rankedLibrary } from '../shared/library-order';
import { validateLibrary } from '../shared/validation';
import type { AuditedSource } from './audit';
import { ApiError, expectMatch, json, putJson, readJson } from './http';
import { commitPublication } from './publication';
import { backup, LIBRARY_KEY, publicState } from './storage';

export async function orderRoute(request: Request, priv: R2Bucket, pub: R2Bucket, source: AuditedSource) {
  const { value: library, etag } = source.library;
  expectMatch(request, etag);
  const input = await readJson(request, 65536) as { ids?: string[] };
  const ids = input?.ids;
  const active = activeWorks(library.works);
  const allowed = new Set(active.map(w => w.id));
  if (!Array.isArray(ids) || ids.length !== active.length || new Set(ids).size !== ids.length ||
      ids.some(id => !allowed.has(id))) throw new ApiError(422, '排序必须包含所有在用作品且不能重复，请重新读取作品库。');

  if (request.method === 'PUT') {
    const after = rankedLibrary(library, ids);
    const errors = validateLibrary(after);
    if (errors.length) throw new ApiError(422, errors.join('\n'));
    source.recordOrder?.(after);
    if (after.works.every((w,i) => w === library.works[i])) return json({saved:true}, 200, etag);
    await backup(priv, library, 'library');
    const saved = await putJson(priv, LIBRARY_KEY, after, etag);
    return json({saved:true}, 200, saved.httpEtag);
  }

  if (ids.some((id,i) => active[i].id !== id)) throw new ApiError(409, '请先保存当前排序，再同步官网。');
  const published = await publicState(pub);
  expectMatch(request, published.etag, 'x-public-etag');
  const before = published.value.projects;
  const projects = orderedProjects(before, library.works);
  if (projects.every((p,i) => p === before[i])) return json({publicEtag:published.etag});
  source.recordPublishedOrder?.(before, projects);
  const after = { ...published.value, projects, publicationId: crypto.randomUUID() };
  if ((await priv.head(LIBRARY_KEY))?.httpEtag !== etag) throw new ApiError(409, '排序已变化，请重新读取后再同步。');
  const saved = await commitPublication(priv, pub, published.value, after, published.etag);
  return json({publicEtag:saved.httpEtag, publicationId:after.publicationId});
}
