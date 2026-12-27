import { useState } from 'react';
import { api } from './api';

type Status = {blocked:boolean;scanRequired:boolean};
export function ReleaseSecurity({slug, disabled}:{slug:string; disabled:boolean}) {
  const [state,setState] = useState<{data:Status;etag:string}>();
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function run(action:()=>Promise<void>) {
    setBusy(true); setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : '操作失败，请重试。'); }
    finally { setBusy(false); }
  }
  const endpoint = 'recalls/'+slug;
  function toggle() {
    if (!state) return;
    const blocked = !state.data.blocked;
    const warning = blocked ? '将暂停官网上该作品所有版本的下载。请同时检查旧直链、镜像和缓存。' : '将恢复所有历史版本的直链，包括旧文件。请先确认风险已解除。';
    if (window.prompt(warning+'输入作品标识 '+slug+' 确认。') !== slug) return;
    void run(async()=>{
      setState(await api<Status>(endpoint,{method:'PUT',headers:{'If-Match':state.etag},body:JSON.stringify({slug,blocked})}));
      setMessage('规则已保存。请核实下载网关实际响应，并同步检查镜像。');
    });
  }
  return <details className="release-security" onToggle={e=>{if(e.currentTarget.open) { setState(undefined); void run(async()=>setState(await api<Status>(endpoint))); }}}>
    <summary>下载管理</summary>
    <p>紧急停发会暂停官网上该作品所有版本的下载。旧直链和镜像需单独核实。</p>
    {state?.data.scanRequired&&<p>发布新文件前，请先导入扫描凭证。</p>}
    <div className="button-row">
      {state?.data.scanRequired&&<label>导入审核凭证 <input type="file" multiple accept=".jwt" disabled={disabled||busy} onChange={e=>{
        const files=Array.from(e.target.files??[]); e.target.value='';
        if(!files.length)return;
        void run(async()=>{
          if(files.length>50||files.some(f=>f.size>2048))throw Error('每次最多导入 50 个 2 KB 以内的凭证。');
          const tokens=await Promise.all(files.map(async f=>(await f.text()).trim()));
          await api('release-scans',{method:'POST',body:JSON.stringify(tokens)});
          setMessage('已验证并导入 '+files.length+' 份凭证。发布时将再次核对文件摘要。');
        });
      }}/></label>}
      {state&&<button type="button" disabled={disabled||busy} className="danger" onClick={toggle}>{state.data.blocked?'已停发 · 恢复下载':'紧急停发'}</button>}
    </div>
    <p role="status">{busy?'正在核对…':message}</p>
  </details>;
}
