import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { ImageOff } from 'lucide-react';
import { useT } from '../../i18n';
import { useApp } from '../../store/app';
import { api } from '../../lib/api';
import { Button } from '../../ui';

let pending: ReturnType<typeof setTimeout> | undefined;
/** Envia a resposta de uma pesquisa com 5 segundos para desfazer (trocar de opção cancela a anterior). */
async function answerPoll(accountId: string, to: string, subject: string, answer: string) {
  const st = useApp.getState();
  clearTimeout(pending);
  const lang = st.lang;
  const msg = lang === 'en' ? `Sending answer “${answer}”…` : lang === 'es' ? `Enviando respuesta «${answer}»…` : `Enviando resposta “${answer}”…`;
  st.toast(msg, 'info', { label: lang === 'en' ? 'Undo' : 'Desfazer', run: () => clearTimeout(pending) });
  pending = setTimeout(async () => {
    const r = await api.send({ accountId, to: [{ email: to }], subject: subject || 'Resposta', html: `<p>${answer.replace(/</g, '&lt;')}</p>`, text: answer }).catch((e) => ({ ok: false, errorDetail: String(e) }));
    useApp.getState().toast(r.ok ? (lang === 'en' ? 'Answer sent ✓' : lang === 'es' ? 'Respuesta enviada ✓' : 'Resposta enviada ✓') : `${'errorDetail' in r ? r.errorDetail : ''}`, r.ok ? 'success' : 'error');
  }, 5000);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

function textToHtml(text: string) {
  const linked = escapeHtml(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return `<div style="white-space:pre-wrap;font-family:inherit">${linked}</div>`;
}

/** Corpo do e-mail isolado em iframe sem scripts, com bloqueio de imagens remotas. */
export function MessageBody({ html, text, fromEmail, accountId }: { html?: string; text?: string; fromEmail: string; accountId?: string }) {
  const t = useT();
  const policy = useApp((s) => s.settings.remoteImages);
  const patch = useApp((s) => s.patchSettings);
  const [allow, setAllow] = useState(policy === 'always');
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(120);

  const { doc, blocked } = useMemo(() => {
    const raw = html && html.trim() ? html : textToHtml(text ?? '');
    let blockedCount = 0;
    DOMPurify.removeAllHooks();
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A') { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
      if (!allow && node.tagName === 'IMG') {
        const src = node.getAttribute('src') ?? '';
        if (/^https?:/i.test(src)) { node.setAttribute('data-blocked-src', src); node.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAAAAACw='); node.setAttribute('style', `${node.getAttribute('style') ?? ''};outline:1px dashed #c9c9d6;min-width:20px;min-height:20px`); blockedCount++; }
      }
      if (!allow && node.hasAttribute('style') && /url\(\s*['"]?https?:/i.test(node.getAttribute('style') ?? '')) {
        node.setAttribute('style', (node.getAttribute('style') ?? '').replace(/url\([^)]*\)/gi, 'none'));
        blockedCount++;
      }
      if (!allow && node.hasAttribute('background')) { node.removeAttribute('background'); blockedCount++; }
    });
    const clean = DOMPurify.sanitize(raw, { WHOLE_DOCUMENT: true, ADD_TAGS: ['style'], FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button'], ADD_ATTR: ['target'] });
    DOMPurify.removeAllHooks();
    const base = `<base target="_blank"><meta name="color-scheme" content="light"><style>
      html{height:auto}html,body{overflow:hidden;margin:0;padding:0;background:#ffffff;color:#1d1b26;font:14.5px/1.6 Inter,'Segoe UI',system-ui,-apple-system,Roboto,sans-serif;word-wrap:break-word;overflow-wrap:anywhere}
      body{padding:20px 22px}
      img{max-width:100%;height:auto}
      table{max-width:100%}
      a{color:#4c2fd9}
      blockquote{margin:8px 0;padding:2px 0 2px 12px;border-left:3px solid #d8d3f5;color:#555}
      pre{white-space:pre-wrap}
    </style>`;
    return { doc: clean.replace(/<head>/i, `<head>${base}`).replace(/^(?![\s\S]*<head>)/, base), blocked: blockedCount };
  }, [html, text, allow]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => {
      const d = el.contentDocument;
      if (!d?.body) return;
      // altura do conteúdo (sem rolagem interna); variações de até 2px são ignoradas para não entrar em ciclo
      const h = Math.max(60, Math.ceil(d.body.getBoundingClientRect().height) + 2);
      setHeight((cur) => (Math.abs(cur - h) <= 2 ? cur : h));
      d.querySelectorAll('a[href]').forEach((a) => {
        (a as HTMLAnchorElement).onclick = (e) => {
          e.preventDefault();
          const href = (a as HTMLAnchorElement).getAttribute('href') ?? '';
          if (href.startsWith('mailto:')) {
            const [rawAddr, query] = href.slice(7).split('?');
            const params = new URLSearchParams(query ?? '');
            const addr = decodeURIComponent(rawAddr || '') || fromEmail;
            const subject = params.get('subject') ?? '';
            const body = params.get('body') ?? '';
            if (body && accountId) {
              // Resposta de pesquisa/enquete: envia direto (com tempo para desfazer) e marca a opção escolhida.
              d.querySelectorAll('a[data-gcp-picked]').forEach((x) => { (x as HTMLElement).removeAttribute('data-gcp-picked'); (x as HTMLElement).style.outline = ''; });
              (a as HTMLElement).setAttribute('data-gcp-picked', '1');
              (a as HTMLElement).style.outline = '3px solid #5e3feb';
              (a as HTMLElement).style.outlineOffset = '2px';
              void answerPoll(accountId, addr, subject, body);
            } else {
              useApp.getState().openComposer({ mode: 'new', accountId, to: addr, subject, html: body ? `<p>${body.replace(/</g, '&lt;')}</p>` : undefined });
            }
          } else if (/^https?:/i.test(href)) void api.openUrl(href);
        };
      });
    };
    el.addEventListener('load', fit);
    const ro = new ResizeObserver(() => fit());
    ro.observe(el);
    const timer = setTimeout(fit, 400);
    return () => { el.removeEventListener('load', fit); ro.disconnect(); clearTimeout(timer); };
  }, [doc]);

  return (
    <div className="msg-body">
      {blocked > 0 && !allow && (
        <div className="remote-banner">
          <ImageOff size={16} />
          <span className="grow">{t('mail.remoteBlocked')}</span>
          <Button size="sm" variant="secondary" onClick={() => setAllow(true)}>{t('mail.showImages')}</Button>
          <Button size="sm" variant="ghost" onClick={() => { patch({ remoteImages: 'always' }); setAllow(true); }}>{t('mail.alwaysShow')}</Button>
        </div>
      )}
      <iframe ref={frame} title={`mail-${fromEmail}`} className="msg-frame" sandbox="allow-same-origin allow-popups" scrolling="no" srcDoc={doc} style={{ height }} />
    </div>
  );
}
