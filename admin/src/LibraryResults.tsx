import { useState } from 'react';
import { ArrowDownUp, ArrowRight, LayoutGrid, List } from 'lucide-react';
import { localizedText } from '../../src/content/projects';
import type { Work } from '../shared/model';

import { typeNames } from '../shared/library-order';
const viewKey = 'fimel_admin_library_view';

function thumbnail(work: Work) {
  const cover = work.gallery.find(asset=>asset.id===work.coverId);
  if (cover?.privateKey) return '/api/media/'+cover.id;
  if (cover?.publicUrl) return cover.publicUrl;
  return work.project.image.startsWith('https:') ? work.project.image : 'https://studiofimel.com/'+work.project.image;
}

export function LibraryResults({works, page, status, publicationText, disabled, edit, sort, sortDisabled}:{
  works:Work[]; page:number; status:(w:Work)=>string; publicationText:(w:Work)=>string;
  disabled:boolean; edit:(id:string)=>void; sort:()=>void; sortDisabled:boolean;
}) {
  const [grid,setGrid] = useState(()=>{
    try {return localStorage.getItem(viewKey)==='grid';} catch {return false;}
  });
  function changeView(value:boolean) {
    setGrid(value);
    try {localStorage.setItem(viewKey,value?'grid':'list');} catch { /* Storage may be disabled. */ }
  }
  return <>
    <div className="library-tools">
      <span className="muted">共 {works.length} 个结果</span>
      <button onClick={sort} disabled={disabled||sortDisabled} title={sortDisabled?'请先保存作品修改，再调整全部在用作品的排序。':'调整全部在用作品的排序'}><ArrowDownUp size={16}/>作品排序</button>
      <div className="library-views" role="group" aria-label="作品库视图">
        <button aria-pressed={!grid} aria-label="列表视图" title="列表视图" onClick={()=>changeView(false)}><List size={17}/></button>
        <button aria-pressed={grid} aria-label="方块视图" title="方块视图" onClick={()=>changeView(true)}><LayoutGrid size={17}/></button>
      </div>
    </div>
    {works.length>0 && <div className={grid?'library-grid':'work-table'}>
      {!grid && <div className="table-heading"><span>作品</span><span>分类</span><span>状态</span><span>最近修改</span><span/></div>}
      {works.slice((page-1)*20,page*20).map(w=>{
        const title = localizedText(w.project.title,'zh');
        const date = new Date(w.updatedAt).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'});
        const badge = <span className={'badge '+status(w)}>{publicationText(w)}</span>;
        const image = <img src={thumbnail(w)} alt="" loading="lazy"/>;
        return <button disabled={disabled} className={grid?'library-card':'work-row'} key={w.id} onClick={()=>edit(w.id)}>
          {grid ? <>
            <span className="library-cover">{image}</span>
            <span className="library-card-body">
              <span className="library-card-meta">{typeNames[w.project.type]}<time dateTime={w.updatedAt}>{date}</time></span>
              <strong>{title}</strong><span className="muted">{w.project.slug}</span>
              <span className="library-card-bottom">{badge}<ArrowRight size={16}/></span>
            </span>
          </> : <>
            <span className="work-identity">{image}<span><strong>{title}</strong><p>{w.project.slug}</p></span></span>
            <span>{typeNames[w.project.type]}</span>{badge}<span className="muted">{date}</span><span>编辑 →</span>
          </>}
        </button>;
      })}
    </div>}
  </>;
}
