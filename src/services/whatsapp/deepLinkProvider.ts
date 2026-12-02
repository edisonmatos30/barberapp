import { normalizeWhatsAppPhone } from './templateEngine';
import type { WhatsAppProvider, WhatsAppSendRequest, WhatsAppSendResult } from './types';

export function buildWhatsAppUrl(phone: string, messageBody: string): string {
  const cleanPhone = normalizeWhatsAppPhone(phone);
  const encodedText = encodeURIComponent(messageBody);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export class DeepLinkWhatsAppProvider implements WhatsAppProvider {
  readonly channel = 'wa_me_link' as const;

  async send(req: WhatsAppSendRequest): Promise<WhatsAppSendResult> {
    const url = buildWhatsAppUrl(req.phone, req.messageBody);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    return {
      channel: this.channel,
      url,
      messageBody: req.messageBody,
    };
  }
}
