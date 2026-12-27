import { useEffect, useMemo, useState } from 'react';
import type { AuditFeed } from '../shared/audit';
import type { MetricsFeed } from '../shared/analytics';
import { api } from './api';
import { WorkAnalytics } from './WorkAnalytics';
import { cloudRange, readAllMetrics } from './all-metrics';

type Period = number | 'all';
function useReport<T>(path:string,days:Period,revision:number,readAll?: (signal: AbortSignal) => Promise<T>){
  const[state,setState]=useState<{loading:boolean;error:string;data:T|null}>({loading:true,error:'',data:null});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      setState({loading:true,error:'',data:null});
      const report = days === 'all' && readAll ? readAll(signal) :
        api<T>(`${path}?days=${days}`, {signal}).then(result => result.data);
      void report.then(data => {
        if (!signal.aborted) setState({loading:false,error:'',data});
      }).catch(error => {
        if (!signal.aborted) setState({loading:false,error:error instanceof Error?error.message:'读取失败。',data:null});
      });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path,days,revision,readAll]);
  return state;
}
function Range({days,setDays,refresh,loading,includeAll}:{
  days:Period; setDays(n:Period):void; refresh():void; loading:boolean; includeAll?:boolean;
}) {
  return <div className="report-controls">
    <label>时间范围<select value={days} onChange={e=>setDays(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
      <option value={1}>今天</option><option value={7}>最近 7 天</option><option value={30}>最近 30 天</option>
      {includeAll && <option value="all">所有</option>}
    </select></label>
    <button disabled={loading} onClick={refresh}>刷新</button>
  </div>;
}
const operations:Record<string,string>={'change-recall':'变更停发状态','import-scans':'导入审核凭证','save-docs':'保存文档草稿','publish-docs':'发布文档','upload-docs-image':'上传文档图片','import-docs-example':'导入规则示例','calibrate-downloads':'校正下载量','save-work':'保存作品','save-site':'保存网站草稿','publish-site':'发布网站内容','restore-site':'恢复网站草稿','save-library':'保存作品','save-order':'保存作品排序','publish-order':'同步官网排序','publish':'发布作品','unpublish':'下架作品','restore-library':'恢复作品库','restore-public':'恢复公开目录','start-upload':'开始上传','complete-upload':'完成上传','cancel-upload':'取消上传','cleanup-temporary':'清理临时对象'};
operations['prepare-docs-images']='准备文档图片';
operations['cleanup-storage']='清理 R2 存储';operations['configure-storage']='设置存储清理策略';operations['recover-storage-lock']='恢复存储维护锁';
const statuses={success:'已完成',failed:'失败',prepared:'待确认',cancelled:'已取消'};
export function AuditPanel({workNames}:{workNames:Record<string,string>}){
  const[days,setDays]=useState<Period>(7),[revision,setRevision]=useState(0),[actor,setActor]=useState(''),[status,setStatus]=useState(''),[q,setQ]=useState('');
  const state=useReport<AuditFeed>('audit',days,revision);
  const events=state.data?.events.filter(event=>(!actor||'actorId'in event&&event.actorId===actor)&&(!status||event.status===status)&&JSON.stringify(['changes'in event?event.changes:[],event.workId,workNames[event.workId??'']??'']).toLowerCase().includes(q.toLowerCase()))??[];
  return <section className="report-panel"><p className="muted">查看管理员对作品、版本和上传的操作。正文记录修改字段和长度，完整内容保留在私有备份。</p><Range days={days} setDays={setDays} refresh={()=>setRevision(n=>n+1)} loading={state.loading}/><div className="filter-bar"><input type="search" aria-label="搜索日志中的作品或字段" placeholder="搜索作品、slug 或字段" value={q} onChange={e=>setQ(e.target.value)}/><select aria-label="日志操作者" value={actor} onChange={e=>setActor(e.target.value)}><option value="">全部管理员</option>{Object.entries(state.data?.actors??{}).map(([id,label])=><option key={id} value={id}>{label}{id===state.data?.currentActorId?'（你）':''}</option>)}</select><select aria-label="日志结果" value={status} onChange={e=>setStatus(e.target.value)}><option value="">全部结果</option>{Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
    {state.loading&&<p role="status">正在读取管理员日志…</p>}{state.error&&<p role="alert" className="error">{state.error}</p>}{state.data?.truncated&&<p className="notice">显示范围内最近 200 条记录，请缩短时间范围查看更早的操作。</p>}
    {!state.loading&&!state.error&&!events.length&&<div className="empty"><h2>暂无匹配的操作记录</h2><p>今后的保存、发布和上传会在这里记录。</p></div>}
    <div className="audit-list">{events.map((event,index)=><article key={'id'in event?event.id:`${event.time}-${index}`}><div className="audit-heading"><div><strong>{operations[event.operation]??event.operation}</strong><p>{'actorId'in event?(state.data?.actors[event.actorId]??'已停用的管理员'):'旧记录：未记录操作者'}{'actorId'in event&&event.actorId===state.data?.currentActorId?'（你）':''} · {new Date(event.time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</p></div><span className={`badge ${event.status}`}>{statuses[event.status]}</span></div>{event.workId&&<p>{workNames[event.workId]??event.workId}</p>}
      {'changes'in event&&event.changes.map(change=><details key={change.workId}><summary>{change.action==='created'?'新增作品':change.action==='removed'?'移除关联':'修改作品'}：{change.title} · {change.slug} · {change.fields.length} 项</summary><div className="report-table"><table><thead><tr><th>信息</th><th>之前</th><th>之后</th></tr></thead><tbody>{change.fields.map(field=><tr key={field.name}><td>{field.name}</td><td>{field.before}</td><td>{field.after}</td></tr>)}</tbody></table></div></details>)}
      {event.status==='prepared'&&<p className="hint">这是操作意图，尚未确认最终结果。</p>}{'httpStatus'in event&&event.status==='failed'&&<p className="hint">请求未成功（{event.httpStatus}），没有将它记录为已完成。</p>}
    </article>)}</div></section>;
}
function bytes(value:number){return value>=1024**3?`${(value/1024**3).toFixed(2)} GiB`:value>=1024**2?`${(value/1024**2).toFixed(1)} MiB`:`${(value/1024).toFixed(1)} KiB`;}
export function AnalyticsPanel({workNames}:{workNames:Record<string,string>}) {
  const [days, setDays] = useState<Period>(7);
  const [revision, setRevision] = useState(0);
  const [host, setHost] = useState('studiofimel.com');
  const { data, loading, error } = useReport<MetricsFeed>('analytics', days, revision, readAllMetrics);
  return <section className="report-panel">
    <p className="muted">作品浏览与下载点击按官网记录统计。Cloudflare 请求包含静态资源、机器人、分段下载和续传。</p>
    <Range includeAll days={days} setDays={setDays} refresh={()=>setRevision(n=>n+1)} loading={loading}/>
    {loading && <p role="status">{days === 'all' ? '正在汇总所有作品历史和可用的 Cloudflare 统计…' : '正在读取 Cloudflare 统计…'}</p>}
    {error && <div className="error" role="alert"><p>{error}</p></div>}
    {data && <>
      {data.cloudError && <p role="alert" className="notice">域名与文件请求暂不可用。{data.cloudError}</p>}
      {data.cloudNotice && <p className="notice">{data.cloudNotice}</p>}
      <WorkAnalytics data={data} names={workNames}/>
      {!data.cloudError && <>
        <h2>域名与文件请求</h2>
        <label className="report-host">查看域名<select aria-label="统计域名" value={host} onChange={e=>setHost(e.target.value)}>
          <option value="studiofimel.com">官网（含 www）</option>
          <option value="download.studiofimel.com">作品下载域名</option>
          <option value="admin.studiofimel.com">管理后台</option>
        </select></label>
        <CloudReport data={data} host={host} workNames={workNames}/>
      </>}
    </>}
  </section>;
}

function CloudReport({ data, host, workNames }: { data: MetricsFeed; host: string; workNames: Record<string,string> }) {
  const rows = useMemo(() => {
    const result = new Map<string,{date:string;requests:number;visits:number;bytes:number;downloads:number;uniqueIPs:number|null}>();
    for (const d = new Date(data.from); d.getTime() < Date.parse(data.to); d.setUTCDate(d.getUTCDate()+1)) {
      const date = d.toISOString().slice(0,10);
      result.set(date, {date, requests:0, visits:0, bytes:0, downloads:0, uniqueIPs:null});
    }
    for (const row of data.domains) {
      if (row.host !== host && !(host === 'studiofimel.com' && row.host === 'www.studiofimel.com')) continue;
      const day = result.get(row.date);
      if (day) { day.requests+=row.requests; day.visits+=row.visits; day.bytes+=row.bytes; }
    }
    for (const row of data.downloadDays) {
      const day = result.get(row.date);
      if (day) day.downloads += row.requests;
    }
    for (const row of data.zoneVisitors) {
      const day = result.get(row.date);
      if (day) day.uniqueIPs = row.uniqueIPs;
    }
    return [...result.values()];
  }, [data,host]);
  const older = data.zoneVisitors.filter(row => row.date < data.from.slice(0,10)).sort((a,b)=>b.date.localeCompare(a.date));
  const totals = rows.reduce((sum,row)=>({
    requests:sum.requests+row.requests, visits:sum.visits+row.visits,
    bytes:sum.bytes+row.bytes, downloads:sum.downloads+row.downloads,
  }), {requests:0,visits:0,bytes:0,downloads:0});
  const files = useMemo(() => {
    const map = new Map<string,{path:string;slug:string;requests:number;bytes:number}>();
    for (const file of data.files) {
      const row = map.get(file.path) ?? {path:file.path,slug:file.slug,requests:0,bytes:0};
      row.requests+=file.requests;
      row.bytes+=file.bytes;
      map.set(file.path,row);
    }
    return [...map.values()].sort((a,b)=>b.requests-a.requests);
  }, [data]);
  const maximum = Math.max(1,...rows.map(row=>row.requests));
  const daily = <>
    <div className="traffic-bars" aria-label="每日域名请求趋势">{rows.map(row=><div key={row.date}>
      <span>{row.date.slice(5)}</span><div><i style={{width:`${row.requests/maximum*100}%`}}/></div>
      <strong>{row.requests.toLocaleString()}</strong>
    </div>)}</div>
    <div className="report-table"><table>
      <thead><tr><th>日期（UTC）</th><th>域名请求</th><th>访问次数</th><th>全站独立 IP</th><th>下载文件请求</th><th>流量</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.date}>
        <td>{row.date}</td><td>{row.requests.toLocaleString()}</td><td>{row.visits.toLocaleString()}</td>
        <td>{row.uniqueIPs===null?'暂无数据':row.uniqueIPs.toLocaleString()}</td><td>{row.downloads.toLocaleString()}</td><td>{bytes(row.bytes)}</td>
      </tr>)}</tbody>
    </table></div>
    <p className="hint">独立 IP 是 Cloudflare 对整个 studiofimel.com 区域的统计，包含子域名，不能跨天相加当作去重人数。</p>
    {!!older.length && <details><summary>更早的全站请求与独立 IP（{older.length} 天）</summary>
      <div className="report-table"><table>
        <thead><tr><th>日期（UTC）</th><th>全站请求</th><th>全站独立 IP</th></tr></thead>
        <tbody>{older.map(row=><tr key={row.date}><td>{row.date}</td><td>{row.requests.toLocaleString()}</td><td>{row.uniqueIPs.toLocaleString()}</td></tr>)}</tbody>
      </table></div>
    </details>}
  </>;
  return <>
    <p className="hint">{cloudRange(data)}（UTC） · 更新于 {new Date(data.generatedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})} · 数据最多缓存 5 分钟</p>
    <div className="metrics-grid">
      <div><span>域名请求</span><strong>{totals.requests.toLocaleString()}</strong></div>
      <div><span>访问次数（Cloudflare visits）</span><strong>{totals.visits.toLocaleString()}</strong></div>
      <div><span>响应流量</span><strong>{bytes(totals.bytes)}</strong></div>
      <div><span>成功下载文件请求</span><strong>{totals.downloads.toLocaleString()}</strong></div>
    </div>
    {data.history ? <details><summary>每日请求趋势与明细（{rows.length} 天）</summary>{daily}</details> : daily}
    <h2>作品文件请求</h2>
    {data.filesTruncated && <p className="notice">文件明细达到查询上限，部分路径可能未列出。每日下载总量使用完整聚合数据。</p>}
    {!files.length ? <p className="hint">范围内没有已记录的成功作品文件请求。</p> : <div className="report-table"><table>
      <thead><tr><th>作品</th><th>文件路径</th><th>成功请求</th><th>响应流量</th></tr></thead>
      <tbody>{files.map(file=><tr key={file.path}><td>{workNames[file.slug]??file.slug}</td><td>{file.path}</td>
        <td>{file.requests.toLocaleString()}</td><td>{bytes(file.bytes)}</td></tr>)}</tbody>
    </table></div>}
  </>;
}
