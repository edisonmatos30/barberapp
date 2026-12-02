import { supabase } from '@/services/supabase/client';
import { DeepLinkWhatsAppProvider, buildWhatsAppUrl } from './deepLinkProvider';
import { normalizeWhatsAppPhone } from './templateEngine';
import type { WhatsAppProvider, WhatsAppSendRequest, WhatsAppSendResult } from './types';

export * from './types';
export * from './templateEngine';
export { buildWhatsAppUrl };

const activeProvider: WhatsAppProvider = new DeepLinkWhatsAppProvider();

export function getWhatsAppProvider(): WhatsAppProvider {
  return activeProvider;
}

/**
 * Dispatches a WhatsApp message via the configured provider (currently wa.me deep links)
 * and records an audit trail in `whatsapp_logs`.
 */
export async function sendWhatsAppAndLog(
  req: WhatsAppSendRequest
): Promise<WhatsAppSendResult> {
  const result = await activeProvider.send(req);

  const cleanPhone = normalizeWhatsAppPhone(req.phone) || req.phone;
  try {
    await supabase.from('whatsapp_logs').insert({
      tenant_id: req.tenantId,
      appointment_id: req.appointmentId ?? null,
      client_id: req.clientId ?? null,
      phone_number: cleanPhone,
      template_key: req.templateKey,
      message_body: req.messageBody,
      channel: result.channel,
      external_message_id: result.externalMessageId ?? null,
      delivery_status: 'triggered',
      sent_by: req.sentBy ?? null,
    });
  } catch {
    // Non-blocking audit log
  }

  return result;
}
