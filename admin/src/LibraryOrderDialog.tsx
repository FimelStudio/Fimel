import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Undo2, X } from 'lucide-react';
import { localizedText } from '../../src/content/projects';
import { PROJECT_TYPE_NAMES } from '../shared/featured';
import type { Library, PublicManifest } from '../shared/model';
import { activeWorks, orderedProjects, rankedLibrary } from '../shared/library-order';
import { api, RequestError } from './api';

type Snapshot = { library: Library; public: PublicManifest; publicEtag: string };
type Props = {
  library: Library; published: PublicManifest; etag: string; publicEtag: string; focusId?: string;
  onClose(message?: string): void;
  onSaved(library: Library, etag: string): void;
  onSynced(published: PublicManifest, etag: string): void;
};

export function LibraryOrderDialog({library,published,etag,publicEtag,focusId,onClose,onSaved,onSynced}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useMemo(() => activeWorks(library.works), [library]);
  const byId = useMemo(() => new Map(active.map(w => [w.id,w])), [active]);
  const [ids,setIds] = useState(() => active.map(w => w.id));
  const [history,setHistory] = useState<string[][]>([]);
  const [drag,setDrag] = useState('');
  const [target,setTarget] = useState('');
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [highlight,setHighlight] = useState(focusId);
  const [query,setQuery] = useState('');
  const matches = query.trim() ? ids.filter(id=>{
    const {title,slug}=byId.get(id)!.project;
    return (localizedText(title,'zh')+' '+slug).toLowerCase().includes(query.trim().toLowerCase());
  }) : [];
  function locate() {
    if (!matches.length) return;
    const id = matches[(matches.indexOf(highlight??'')+1)%matches.length];
    setHighlight(id);
    dialog.current?.querySelectorAll('li')[ids.indexOf(id)]?.scrollIntoView({block:'center'});
  }
  const dirty = ids.some((id,i) => id !== active[i].id);
  const next = useMemo(() => rankedLibrary(library,ids), [library,ids]);
  const projects = useMemo(() => orderedProjects(published.projects,next.works), [published,next]);
  const changes = projects.filter((p,i) => p !== published.projects[i]).length;
  const publishedSlugs = useMemo(() => new Set(published.projects.map(p => p.slug)), [published]);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    if (focusId) node.querySelector<HTMLElement>('.rank-current')?.scrollIntoView({block:'center'});
    return () => node.close();
  }, [focusId]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty,busy]);

  function move(id: string, index: number) {
    setError('');
    const from = ids.indexOf(id);
    if (index === from || from < 0 || index < 0 || index >= ids.length) return;
    const result = [...ids];
    result.splice(from,1);
    result.splice(index,0,id);
    setHistory(previous => [...previous.slice(-49),ids]);
    setIds(result);
    setHighlight(id);
    requestAnimationFrame(() => dialog.current?.querySelector('.rank-current')?.scrollIntoView({block:'nearest'}));
  }
  function close() {
    if (!busy && (!dirty || window.confirm('放弃本次未保存的排序？'))) onClose();
  }
  async function submit(sync: boolean) {
    if (busy) return;
    setError('');
    let revision = etag;
    let saved = false;
    const body = JSON.stringify({ids});
    try {
      if (dirty) {
        setBusy('正在保存排序…');
        try {
          const response = await api('library/order',{method:'PUT',headers:{'If-Match':etag},body},30000);
          revision = response.etag;
          onSaved(next,revision);
        } catch (cause) {
          if (cause instanceof RequestError && cause.status >= 400 && cause.status < 500) throw cause;
          setBusy('正在核对已保存的顺序…');
          const check = await api<Snapshot>('library',{},15000);
          if (JSON.stringify(check.data.library) !== JSON.stringify(next)) throw new Error('暂时无法确认排序，请重新读取作品库后核对。',{cause});
          revision = check.etag;
          onSaved(check.data.library,revision);
        }
        saved = true;
        setHistory([]);
      }
      if (sync && changes) {
        setBusy('正在同步官网排序…');
        const response = await api<{publicationId?: string;publicEtag:string}>('library/order',{
          method:'POST',headers:{'If-Match':revision,'X-Public-ETag':publicEtag},body,
        },30000);
        onSynced({...published,projects,publicationId:response.data.publicationId ?? published.publicationId},response.data.publicEtag);
      }
      onClose(sync ? '已同步官网作品顺序，作品内容保持不变。' : '排序已保存到作品库。' + (changes ? '官网顺序尚未同步。' : ''));
    } catch (cause) {
      setError((saved ? '排序已保存到作品库，官网同步未确认。' : '') + (cause instanceof Error ? cause.message : '操作未确认，请重新读取作品库。'));
    } finally { setBusy(''); }
  }

  return <dialog className="library-order" ref={dialog} aria-labelledby="order-title" onCancel={e=>{e.preventDefault();close();}}>
    <header>
      <div className="order-title"><h2 id="order-title">作品排序</h2><span className="muted">{ids.length} 个在用作品</span>
        <button disabled={!!busy} onClick={close} aria-label="关闭排序"><X size={18}/></button></div>
      <p className="hint">拖动左侧手柄，或输入排名后按回车。其他作品自动顺移，归档作品不参与排序。</p>
      {ids.length>10 && <div className="order-find">
        <input type="search" placeholder="按名称或 slug 定位作品" aria-label="定位作品" value={query} onChange={e=>setQuery(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();locate();}}}/>
        {query.trim() && <small>{matches.length} 个匹配</small>}
        <button disabled={!matches.length} onClick={locate}>定位</button>
      </div>}
    </header>
    <ol aria-label="所有在用作品">
      {ids.map((id,index) => {
        const work = byId.get(id)!;
        const title = localizedText(work.project.title,'zh') || work.project.slug;
        return <li key={id} className={target===id ? 'rank-target' : highlight===id ? 'rank-current' : ''}
          onDragOver={e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect='move';setTarget(id);}}}
          onDrop={e=>{e.preventDefault();if(drag)move(drag,index);setDrag('');setTarget('');}}>
          <span className="rank-grip" draggable={!busy} title="拖动排序" onDragStart={e=>{
            e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';setDrag(id);
          }} onDragEnd={()=>{setDrag('');setTarget('');}}><GripVertical size={18}/></span>
          <input key={index} aria-label={title+' 排名'} type="number" inputMode="numeric" min={1} max={ids.length} required disabled={!!busy}
            defaultValue={index+1} onKeyDown={e=>{
              if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}
              if(e.key==='Escape'){e.preventDefault();e.currentTarget.value=String(index+1);e.currentTarget.blur();}
            }} onBlur={e=>{
              if(!e.currentTarget.validity.valid){
                e.currentTarget.value=String(index+1);setError('排名需要填写 1 到 '+ids.length+' 之间的整数。');return;
              }
              move(id,e.currentTarget.valueAsNumber-1);
            }}/>
          <div className="rank-name"><strong>{title}</strong><small>{PROJECT_TYPE_NAMES[work.project.type]} · {work.project.slug}</small></div>
          <span className="muted">{publishedSlugs.has(work.project.slug)?'已公开':'未公开'}</span>
          <button disabled={!!busy||!index} aria-label={'上移 '+title} onClick={()=>move(id,index-1)}><ArrowUp size={16}/></button>
          <button disabled={!!busy||index===ids.length-1} aria-label={'下移 '+title} onClick={()=>move(id,index+1)}><ArrowDown size={16}/></button>
        </li>;
      })}
    </ol>
    <footer>
      {error && <p role="alert" className="error">{error}</p>}
      <p role="status" className="hint">{busy || (changes ? '官网有 '+changes+' 个作品的位置会变化。同步只调整已公开作品的顺序，不发布草稿或修改首页精选。' : '官网已公开作品的顺序不变。')}</p>
      <div className="button-row">
        <button disabled={!!busy||!history.length} onClick={()=>{setIds(history.at(-1)!);setHistory(history.slice(0,-1));setError('');}}><Undo2 size={15}/>撤销</button>
        <button disabled={!!busy} onClick={close}>取消</button>
        <button disabled={!!busy||!dirty} onClick={()=>void submit(false)}>保存排序</button>
        <button className="primary" disabled={!!busy||!changes} onClick={()=>void submit(true)}>{dirty?'保存并同步官网':'同步官网排序'}</button>
      </div>
    </footer>
  </dialog>;
}
