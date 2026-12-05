import { registerBundle } from './index';
import { defineBundle } from './define';

registerBundle(defineBundle({
  'ax.files': ['Anexar arquivos ao contexto', 'Attach context files', 'Adjuntar archivos al contexto'],
  'ax.fileLimit': ['Use até 4 arquivos por vez.', 'Use up to 4 files at once.', 'Usa hasta 4 archivos a la vez.'],
  'ax.fileError': ['Não foi possível ler {name}. Use texto, PDF pesquisável ou DOCX de até 20 MB.', 'Could not read {name}. Use text, searchable PDF or DOCX up to 20 MB.', 'No se pudo leer {name}. Usa texto, PDF con texto o DOCX de hasta 20 MB.'],
  'ax.partial': ['trecho', 'excerpt', 'fragmento'],
  'ax.insert': ['Enviar para o editor', 'Send to editor', 'Enviar al editor'],
  'ax.reply': ['Usar como resposta', 'Use as reply', 'Usar como respuesta'],
  'ax.review': ['Revisar ação', 'Review action', 'Revisar acción'],
  'ax.apply': ['Confirmar ação', 'Confirm action', 'Confirmar acción'],
  'ax.invalid': ['A proposta está incompleta ou contém valores inválidos. Peça ao Assistente para ajustar.', 'The proposal is incomplete or contains invalid values. Ask the Assistant to revise it.', 'La propuesta está incompleta o contiene valores inválidos. Pide al Asistente que la revise.'],
  'ax.rule': ['Regra de e-mail', 'Mail rule', 'Regla de correo'],
  'ax.ruleSaved': ['Regra criada em Configurações → Regras.', 'Rule created under Settings → Rules.', 'Regla creada en Configuración → Reglas.'],
  'ax.ctxShort': ['Contexto da tela', 'Screen context', 'Contexto de la pantalla'],
  'ax.filesShort': ['Arquivos', 'Files', 'Archivos'],
  'ax.dayShort': ['Importantes hoje', 'Important today', 'Importantes hoy'],
  'ax.copy': ['Copiar', 'Copy', 'Copiar'],
  'ax.copied': ['Resposta copiada', 'Reply copied', 'Respuesta copiada'],
  'ax.day': ['E-mails importantes de hoje', 'Important emails today', 'Correos importantes de hoy'],
  'ax.source': ['Incluir a tela e o e-mail de origem', 'Include screen and source email', 'Incluir la pantalla y el correo de origen'],
  'ax.workspace': ['Escrever com contexto', 'Write with context', 'Escribir con contexto'],
  'ax.prompt': ['O que você quer escrever, revisar ou agendar?', 'What do you want to write, revise, or schedule?', '¿Qué quieres escribir, revisar o programar?'],
  'ax.generate': ['Gerar prévia', 'Generate preview', 'Generar vista previa'],
  'ax.replace': ['Substituir texto selecionado', 'Replace selected text', 'Reemplazar texto seleccionado'],
  'ax.schedule': ['Revisar agendamento', 'Review scheduling', 'Revisar programación'],
  'ax.newDraft': ['O editor já está aberto. Abra o rascunho atual ou feche-o antes de criar outro.', 'The editor is open. Open or close the current draft before creating another.', 'El editor está abierto. Abre o cierra el borrador actual antes de crear otro.'],
}));
