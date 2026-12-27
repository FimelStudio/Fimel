import { deliveryUrl } from '../lib/public-resources';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CloudDownload, Download, X } from 'lucide-react';
import { mirrorProviders, validMirror, type DownloadMirror } from '../content/download-mirrors';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export type DownloadHandler = (method: 'direct' | 'mirror') => void;
type Props = { href: string; mirror?: DownloadMirror; onDownload?: DownloadHandler; className: string };

export function ReleaseDownload({ href, mirror, onDownload, className }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = <><Download size={16} aria-hidden />{t('project.download')}</>;
  if (!validMirror(mirror)) {
    return <a href={deliveryUrl(href)} download onClick={() => onDownload?.('direct')} className={className}>{label}</a>;
  }
  return <>
    <button type="button" aria-haspopup="dialog" className={className} onClick={() => setOpen(true)}>{label}</button>
    {open && <DownloadDialog href={href} mirror={mirror} onDownload={onDownload} dismiss={() => setOpen(false)} />}
  </>;
}

const choice = 'inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-sm border px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link';

function DownloadDialog({ href, mirror, onDownload, dismiss }: Omit<Props, 'className' | 'mirror'> & { mirror: DownloadMirror; dismiss(): void }) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId(), hint = useId();
  const names = mirrorProviders[mirror.provider];
  const provider = (i18n.resolvedLanguage ?? i18n.language).startsWith('zh') ? names.zh : names.en;
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useModalScrollLock(true, dialog, dialog);
  const choose: DownloadHandler = method => {
    dismiss();
    onDownload?.(method);
  };
  return <dialog ref={dialog} aria-labelledby={title} aria-describedby={hint} data-lenis-prevent
    className="download-dialog m-auto w-[min(30rem,calc(100%-2rem))] max-w-none overscroll-contain rounded-sm border border-line bg-surface p-0 text-content shadow-xl backdrop:bg-slate-950/55"
    onCancel={dismiss} onClick={event => { if (event.target === event.currentTarget) dismiss(); }}>
    <div className="p-5 text-left sm:p-7">
      <div className="flex items-center justify-between gap-2">
        <h2 id={title} className="text-xl font-bold tracking-tight">{t('project.download_method')}</h2>
        <button type="button" aria-label={t('project.download_method_close')} onClick={dismiss}
          className="-mr-2 -my-2 grid size-11 place-items-center rounded-sm text-content-muted hover:bg-surface-raised hover:text-content focus-visible:outline-2 focus-visible:outline-link">
          <X size={20} aria-hidden />
        </button>
      </div>
      <p id={hint} className="mt-3 text-sm leading-relaxed text-content-muted">{t('project.mirror_hint', { provider })}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a className={`${choice} border-obsidian bg-obsidian text-white hover:bg-[#007d7e] dark:border-diamond dark:bg-diamond dark:text-obsidian dark:hover:bg-[#35dddd]`}
          href={deliveryUrl(href)} download onClick={() => choose('direct')}><Download size={17} aria-hidden />{t('project.direct_download')}</a>
        <a className={`${choice} border-line bg-surface-raised text-content hover:border-brand`}
          href={mirror.url} target="_blank" rel="noopener noreferrer" onClick={() => choose('mirror')}><CloudDownload size={18} aria-hidden />{t('project.mirror_download', { provider })}</a>
      </div>
    </div>
  </dialog>;
}
