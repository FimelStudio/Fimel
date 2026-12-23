import type { Project } from '../../src/content/projects';
import type { Library, Work } from './model';

export const typeNames = { bedrock: '基岩版 / 网易', java: 'Java 地图', datapacks: '数据包', mods: '模组', tools: '插件与工具' };

// Display categories can change. The original directory is part of immutable R2 URLs.
export function withAssetDirectory(original: Project, next: Project): Project {
  const directory = original.assetType ?? original.type;
  const result = { ...next };
  if (directory === result.type) delete result.assetType;
  else result.assetType = directory;
  return result;
}

export function activeWorks(works: Work[]) {
  return works.filter(w => w.workflow !== 'archived').sort((a,b) => a.order - b.order);
}

export function rankedLibrary(library: Library, ids: string[]): Library {
  const ranks = new Map(ids.map((id, i) => [id, i + 1]));
  return { ...library, works: library.works.map(work => {
    const order = ranks.get(work.id);
    if (!order || work.order === order) return work;
    // Ranking is separate from publishing text. Existing fingerprints include the old order.
    return { ...work, order, fingerprintOrder: work.fingerprintOrder ?? work.order };
  }) };
}

export function orderedProjects(projects: Project[], works: Work[]) {
  const positions = new Map(activeWorks(works).map((work, i) => [work.project.slug, i]));
  // Preserve the slots of published entries missing from a restored private library.
  const known = projects.filter(p => positions.has(p.slug)).sort((a,b) => positions.get(a.slug)! - positions.get(b.slug)!);
  let next = 0;
  return projects.map(p => positions.has(p.slug) ? known[next++] : p);
}
