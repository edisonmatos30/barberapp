import type { WhatsAppVariables } from './types';

export interface TemplateTokenMeta {
  token: `{${keyof WhatsAppVariables}}`;
  label: string;
  sample: string;
}

export const WHATSAPP_TEMPLATE_VARIABLES: TemplateTokenMeta[] = [
  { token: '{cliente}', label: 'Cliente', sample: 'Luis Pérez' },
  { token: '{servicio}', label: 'Servicio', sample: 'Corte + Barba' },
  { token: '{fecha}', label: 'Fecha', sample: 'hoy' },
  { token: '{hora}', label: 'Hora', sample: '4:30 PM' },
  { token: '{profesional}', label: 'Profesional', sample: 'Carlos' },
  { token: '{negocio}', label: 'Negocio', sample: 'Barbería Élite' },
  { token: '{monto}', label: 'Monto / Saldo', sample: 'RD$ 850.00' },
];

/** Normalizes any phone string to digits only for wa.me links. */
export function normalizeWhatsAppPhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** Replaces {variable} tokens inside a WhatsApp template string. */
export function renderWhatsAppTemplate(
  template: string,
  variables: Partial<WhatsAppVariables>
): string {
  return template.replace(/\{(cliente|servicio|fecha|hora|profesional|negocio|monto)\}/g, (match, key) => {
    const value = variables[key as keyof WhatsAppVariables];
    return value !== undefined && value !== '' ? value : match;
  });
}
