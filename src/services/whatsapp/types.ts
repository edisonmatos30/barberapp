export type WhatsAppTemplateKey = 'reminder' | 'confirmation' | 'debt_reminder';

export interface WhatsAppVariables {
  cliente: string;
  servicio: string;
  fecha: string;
  hora: string;
  profesional: string;
  negocio: string;
  monto: string;
}

export interface WhatsAppSendRequest {
  phone: string;
  messageBody: string;
  templateKey: WhatsAppTemplateKey;
  tenantId: string;
  appointmentId?: string | null;
  clientId?: string | null;
  sentBy?: string | null;
}

export interface WhatsAppSendResult {
  channel: 'wa_me_link' | 'whatsapp_cloud_api';
  url?: string;
  messageBody: string;
  externalMessageId?: string;
}

export interface WhatsAppProvider {
  readonly channel: WhatsAppSendResult['channel'];
  send(req: WhatsAppSendRequest): Promise<WhatsAppSendResult>;
}
