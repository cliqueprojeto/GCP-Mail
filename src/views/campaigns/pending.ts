import type { EmailDesign } from '../../lib/blocks/model';

// Passa um modelo escolhido na galeria para o assistente de campanhas.
let pending: { design: EmailDesign; name: string } | null = null;
export function setPendingCampaignTemplate(p: { design: EmailDesign; name: string }) { pending = p; }
export function takePendingCampaignTemplate() { const p = pending; pending = null; return p; }
