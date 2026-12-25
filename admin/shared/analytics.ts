import type { WorkCounts } from '../../src/content/work-events';

export type DomainDay = { date:string; host:string; requests:number; visits:number; bytes:number };
export type WorkHistoryPage = {
  firstDate: string | null;
  lastDate: string | null;
  totals: (WorkCounts & {slug: string})[];
  nextCursor?: string;
};
export type MetricsFeed = {
  generatedAt:string; from:string; to:string; timeZone:'UTC';
  domains:DomainDay[]; zoneVisitors:{date:string;requests:number;uniqueIPs:number}[];
  downloadDays:{date:string;requests:number;bytes:number}[];
  files:{date:string;path:string;slug:string;requests:number;bytes:number}[];
  filesTruncated:boolean;
  workEvents?:(WorkCounts & {date:string;slug:string})[];
  workEventsAvailable?:boolean;
  history?: Omit<WorkHistoryPage, 'nextCursor'>;
  cloudError?: string;
  cloudNotice?: string;
};
