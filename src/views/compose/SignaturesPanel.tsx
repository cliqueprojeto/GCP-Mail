import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { Eye, ImagePlus, PenLine, Save, Signature as SignatureIcon, Trash2 } from 'lucide-react';
import { useApp } from '../../store/app';
import { useT, locales } from '../../i18n';
import '../../i18n/editor';
import { api } from '../../lib/api';
import type { Signature } from '../../lib/types';
import { Button, Card, Empty, Segmented } from '../../ui';
import { ProviderIcon } from '../../ui/ProviderIcon';
import { buildEmail, enc } from '../../lib/emailHtml';
import { imageToPng, loadSignatures, signatureBlockHtml } from './signature';
import { EmailImage } from './extensions';
import { EmojiDialog, LinkDialog } from './dialogs';
import { Toolbar, type ToolAction } from './Toolbar';
import './compose.css';

const PRESETS = [{ w: 96, k: 'sig.small' }, { w: 144, k: 'sig.medium' }, { w: 216, k: 'sig.large' }];

/** Editor de assinaturas por conta (incorporado em Configurações). */
export function SignaturesPanel({ bare = false }: { bare?: boolean } = {}) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const accounts = useApp((s) => s.accounts);
  const toast = useApp((s) => s.toast);
  const [list, setList] = useState<Signature[]>([]);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [html, setHtml] = useState('');
  const [logo, setLogo] = useState<string | undefined>();
  const [width, setWidth] = useState(144);
  const [placement, setPlacement] = useState<'signature' | 'header'>('signature');
  const [pane, setPane] = useState<'edit' | 'preview'>('edit');
  const [linkOpen, setLinkOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inlineImgRef = useRef<HTMLInputElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, blockquote: false, link: { openOnClick: false, autolink: true } }),
      EmailImage.configure({ allowBase64: true }),
      TextAlign.configure({ types: ['paragraph'] }),
      Highlight.configure({ multicolor: true }),
      TextStyle, Color, FontFamily, FontSize,
      Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
    ],
    content: '',
    editorProps: { attributes: { class: 'cmp-prose sig-prose', 'aria-label': t('sig.text') } },
    onUpdate: ({ editor: e }) => setHtml(e.isEmpty ? '' : e.getHTML()),
  });
  const onTool = (a: ToolAction) => {
    if (!editor) return;
    switch (a) {
      case 'link': setLinkOpen(true); break;
      case 'image': inlineImgRef.current?.click(); break;
      case 'emoji': setEmojiOpen(true); break;
      case 'divider': editor.chain().focus().setHorizontalRule().run(); break;
      case 'table': editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run(); break;
      default: break;
    }
  };

  useEffect(() => { void loadSignatures().then(setList); }, []);
  useEffect(() => { if (!accountId && accounts[0]) setAccountId(accounts[0].id); }, [accounts, accountId]);

  // carrega a assinatura da conta selecionada
  useEffect(() => {
    if (!editor) return;
    const sig = list.find((s) => s.accountId === accountId);
    const h = sig?.html ?? '';
    // adiado: no modo estrito o editor pode estar sendo recriado neste ciclo
    const id = setTimeout(() => { try { if (!editor.isDestroyed) editor.commands.setContent(h || '<p></p>'); } catch { /* editor recriado */ } }, 0);
    setHtml(h);
    setLogo(sig?.logoDataUrl);
    setWidth(sig?.logoWidth ?? 144);
    setPlacement(sig?.logoPlacement ?? 'signature');
    return () => clearTimeout(id);
  }, [accountId, list, editor]);

  const preview = useMemo(() => {
    const date = new Date(Date.now() - 86400000).toLocaleString(locales[lang], { dateStyle: 'medium', timeStyle: 'short' });
    const body = `<p>${t('sig.sampleBody')}</p>`
      + signatureBlockHtml({ id: 'preview', accountId, html, logoDataUrl: logo, logoWidth: width, logoPlacement: placement })
      + `<div data-quoted="reply" data-header="${enc(t('editor.quoteHeader', { d: date, n: 'Marina Costa', e: 'marina@exemplo.org' }))}" data-html="${enc(`<p>${t('sig.sampleQuote')}</p>`)}"></div>`;
    return buildEmail(body, { preview: true }).html;
  }, [html, logo, width, placement, lang, t, accountId]);

  if (!accounts.length) return <Card title={t('sig.title')} subtitle={t('sig.sub')} icon={<SignatureIcon size={20} />}><Empty icon={<SignatureIcon size={26} />} title={t('sig.noAccounts')} /></Card>;

  const save = async () => {
    setSaving(true);
    const existing = list.find((s) => s.accountId === accountId);
    const doc: Signature = { id: existing?.id ?? `sig-${accountId}`, accountId, html, logoDataUrl: logo, logoWidth: width, logoPlacement: placement };
    try {
      await api.put('signatures', doc);
      setList([...list.filter((s) => s.id !== doc.id), doc]);
      toast(t('sig.saved'), 'success');
    } catch (e) { toast(t('common.error', { e: String(e) }), 'error'); }
    setSaving(false);
  };
  const remove = async () => {
    const existing = list.find((s) => s.accountId === accountId);
    if (existing) await api.remove('signatures', existing.id).catch(() => {});
    setList(list.filter((s) => s.accountId !== accountId));
    toast(t('sig.deleted'));
  };
  const importLogo = async (f: File) => {
    try { setLogo(await imageToPng(f, 480)); } catch { toast(t('sig.badImage'), 'error'); }
  };

  const transfer = async (upload: boolean) => {
    const account = accounts.find(a => a.id === accountId);
    if (!account || !editor) return;
    setSaving(true);
    try {
      const { cloudIdentity } = await import('../../lib/cloudSync');
      const { transferSignature } = await import('../../lib/driveBackup');
      const email = await cloudIdentity();
      if (!email) throw new Error('Conecte uma conta Google para usar o Drive.');
      const saved = list.find(s => s.accountId === accountId);
      if (upload && !saved) throw new Error('Salve a assinatura antes de enviar.');
      const data = await transferSignature(email, account.email, upload ? saved : undefined);
      if (data) {
        editor.commands.setContent(data.html);
        setHtml(data.html);
        setLogo(data.logoDataUrl);
        setWidth(data.logoWidth);
        setPlacement(data.logoPlacement);
        setPane('preview');
      }
      toast(data ? 'Confira a assinatura e salve para aplicar.' : 'Assinatura enviada ao Drive de ' + email, 'success');
    } catch (e) { toast(String(e), 'error'); }
    finally { setSaving(false); }
  };

  const content = (
    <>
      <div className="sig-accounts" role="tablist">
        {accounts.map((a) => (
          <button key={a.id} disabled={saving} type="button" role="tab" aria-selected={a.id === accountId} className={`sig-account ${a.id === accountId ? 'is-active' : ''}`} onClick={() => setAccountId(a.id)}>
            <ProviderIcon id={a.provider} size={20} />
            <span className="ellipsis">{a.email}</span>
            {list.some((s) => s.accountId === a.id) && <span className="sig-dot" aria-hidden />}
          </button>
        ))}
      </div>

      <div className="sig-drive">
        <Button disabled={saving || !list.some(s => s.accountId === accountId)} onClick={() => void transfer(true)}>Enviar assinatura salva ao Drive</Button>
        <Button disabled={saving} onClick={() => void transfer(false)}>Carregar do Drive</Button>
      </div>
      <div className="sig-tabs">
        <Segmented size="sm" value={pane} onChange={setPane} options={[{ value: 'edit', label: t('editor.edit'), icon: <PenLine size={14} /> }, { value: 'preview', label: t('editor.preview'), icon: <Eye size={14} /> }]} />
      </div>

      <div className="sig-grid" data-pane={pane}>
        <div className="sig-edit">
          <span className="field-label">{t('sig.text')}</span>
          <div className="sig-editor">
            {editor && <Toolbar editor={editor} onTool={onTool} variant="signature" />}
            <div className="sig-content">
              <EditorContent editor={editor} />
              {!html && <div className="sig-placeholder" aria-hidden>{t('sig.placeholder')}</div>}
            </div>
          </div>

          <span className="field-label">{t('sig.logo')}</span>
          <div className="sig-logo-row">
            <div className="sig-logo-box">{logo ? <img src={logo} alt="" style={{ width: Math.min(width, 120) }} /> : <ImagePlus size={22} />}</div>
            <div className="col grow">
              <div className="row wrap">
                <Button size="sm" icon={<ImagePlus size={15} />} onClick={() => fileRef.current?.click()}>{logo ? t('sig.replaceLogo') : t('sig.importLogo')}</Button>
                {logo && <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => setLogo(undefined)}>{t('sig.removeLogo')}</Button>}
              </div>
              <span className="field-hint">{t('sig.logoHint')}</span>
            </div>
          </div>
          {logo && (
            <>
              <div className="field">
                <span className="field-label">{t('sig.size')} · {width}px</span>
                <div className="row wrap">
                  <Segmented size="sm" value={String(PRESETS.find((p) => p.w === width)?.w ?? '')} onChange={(v) => setWidth(Number(v))} options={PRESETS.map((p) => ({ value: String(p.w), label: `${t(p.k)} · ${p.w}` }))} />
                  <input type="range" min={48} max={240} step={4} value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label={t('sig.size')} className="grow" />
                </div>
              </div>
              <div className="field">
                <span className="field-label">{t('sig.placement')}</span>
                <Segmented size="sm" value={placement} onChange={setPlacement} options={[{ value: 'signature', label: t('sig.inSignature') }, { value: 'header', label: t('sig.inHeader') }]} />
              </div>
            </>
          )}
          <input ref={inlineImgRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f || !editor) return;
            try { editor.chain().focus().setImage({ src: await imageToPng(f, 480), alt: f.name }).run(); } catch { toast(t('sig.badImage'), 'error'); }
          }} />
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importLogo(f); }} />
        </div>

        <div className="sig-preview">
          <span className="field-label"><Eye size={14} /> {t('sig.preview')}</span>
          <iframe title={t('sig.preview')} sandbox="" srcDoc={preview} className="sig-frame" />
        </div>
      </div>

      <div className="sig-actions">
        <Button variant="ghost" icon={<Trash2 size={15} />} onClick={() => void remove()} disabled={!list.some((s) => s.accountId === accountId)}>{t('common.delete')}</Button>
        <span className="grow" />
        <Button variant="primary" icon={<Save size={15} />} loading={saving} onClick={() => void save()}>{t('common.save')}</Button>
      </div>

      {emojiOpen && editor && <EmojiDialog onClose={() => setEmojiOpen(false)} onPick={(em) => { editor.chain().focus().insertContent(em).run(); setEmojiOpen(false); }} />}
      {linkOpen && editor && (
        <LinkDialog initial={{ url: editor.getAttributes('link').href ?? '', text: '', hasText: !editor.state.selection.empty || editor.isActive('link') }} onClose={() => setLinkOpen(false)}
          onRemove={editor.isActive('link') ? () => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkOpen(false); } : undefined}
          onSubmit={(url, text) => {
            if (editor.state.selection.empty && !editor.isActive('link')) editor.chain().focus().insertContent({ type: 'text', text: text || url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
            else editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
            setLinkOpen(false);
          }} />
      )}
    </>
  );
  return bare
    ? <div className="sig-panel">{content}</div>
    : <Card title={t('sig.title')} subtitle={t('sig.sub')} icon={<SignatureIcon size={20} />} className="sig-panel">{content}</Card>;
}
