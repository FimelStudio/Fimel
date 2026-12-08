import type { TFunction } from 'i18next';
import type { Project, ProjectType } from '../content/projects';
import { projectCopy, projectStatus } from '../content/projects';

export interface TooltipLore {
  visible: boolean;
  title: string;
  type?: ProjectType;
  statusLabel?: string;
  platform?: string;
  creators?: string;
  version?: string;
  tags?: string[];
}

export const EMPTY_TOOLTIP_LORE: TooltipLore = { visible: false, title: '' };

export function buildProjectLore(
  project: Project,
  t: TFunction,
  language: string,
): TooltipLore {
  const { title, tags } = projectCopy(project, t, language);
  return {
    visible: true,
    title,
    type: project.type,
    statusLabel: `${t(`catalogue.types.${project.type}`)} · ${t(`catalogue.${projectStatus(project)}`)}`,
    platform: project.platform.slice(0, 2).join(' / '),
    creators: project.creators.map((c) => c.name).slice(0, 3).join(', '),
    version: project.version ? `v${project.version.replace(/^v/i, '')}` : undefined,
    tags: tags.slice(0, 3),
  };
}
