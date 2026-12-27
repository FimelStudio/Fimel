import { hasSiteDelivery } from './public-resources';
import type { SiteLanguage } from '../content/site-language';

const explicit:string=import.meta.env.VITE_WORK_EVENTS_URL??'';
const siteEndpoint = hasSiteDelivery && ['studiofimel.com','www.studiofimel.com'].includes(location.hostname)
  ? location.origin+'/api/work-events' : 'https://studiofimel.com/api/work-events';
const endpoint = explicit || (import.meta.env.PROD && !['127.0.0.1','localhost'].includes(location.hostname) ? siteEndpoint : '');
const opened=new Map<string,number>();
export function recordWorkEvent(slug:string, ...[kind,language]: ['view'] | ['download', SiteLanguage]) {
  if(!endpoint)return;
  try{const url=new URL(endpoint);if(url.href!==siteEndpoint&&url.href!=='https://studiofimel.com/api/work-events'&&!(import.meta.env.DEV&&url.hostname==='127.0.0.1'&&url.pathname==='/api/work-events'))return;}catch{return;}
  // React development remounts must not double-count the same opening.
  if(kind==='view'){if(Date.now()-(opened.get(slug)??0)<1500)return;opened.set(slug,Date.now());if(opened.size>500)opened.delete(opened.keys().next().value!);}
  const id = crypto.randomUUID();
  const submit = async (retry:boolean) => {
    try {
      const response = await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Fimel-Event':id},
        body:JSON.stringify({slug,kind,language}),keepalive:true,signal:AbortSignal.timeout(5000)});
      if(response.ok) return;
      if(response.status<500) { console.warn('Work event rejected',response.status); return; }
    } catch { /* One bounded retry with the same event ID. */ }
    if (retry) window.setTimeout(()=>void submit(false),1500);
    else console.warn('Work event unavailable');
  };
  void submit(true);
}
