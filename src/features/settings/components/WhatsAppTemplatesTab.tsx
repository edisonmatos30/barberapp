import { useState, type FormEvent } from 'react';
import { Check, ExternalLink, MessageCircle } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { supabase } from '@/services/supabase/client';
import type { WhatsAppTemplates } from '@/services/supabase/types';
import {
  WHATSAPP_TEMPLATE_VARIABLES,
  buildWhatsAppUrl,
  renderWhatsAppTemplate,
  type WhatsAppTemplateKey,
} from '@/services/whatsapp';
import { formatCurrency } from '@/utils/currencies';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { cn } from '@/utils/cn';

const TEMPLATE_META: Array<{
  key: WhatsAppTemplateKey;
  title: string;
  description: string;
}> = [
  {
    key: 'reminder',
    title: 'Recordatorio de Cita',
    description: 'Se usa en el botón rápido de la agenda antes de la cita.',
  },
  {
    key: 'confirmation',
    title: 'Confirmación de Reserva',
    description: 'Para confirmar horario recién agendado por el cliente.',
  },
  {
    key: 'debt_reminder',
    title: 'Recordatorio de Saldo Pendiente',
    description: 'Para clientes con saldo en Cuentas por Cobrar.',
  },
];

export function WhatsAppTemplatesTab() {
  const { activeTenant, refreshAuth } = useAuth();

  const [templates, setTemplates] = useState<WhatsAppTemplates>({
    reminder:
      activeTenant?.whatsapp_templates?.reminder ||
      'Hola {cliente}, te recordamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {negocio}. ¡Te esperamos!',
    confirmation:
      activeTenant?.whatsapp_templates?.confirmation ||
      'Hola {cliente}, tu cita de {servicio} el {fecha} a las {hora} en {negocio} ha sido confirmada.',
    debt_reminder:
      activeTenant?.whatsapp_templates?.debt_reminder ||
      'Hola {cliente}, te recordamos que tienes un saldo pendiente de {monto} en {negocio}.',
  });

  const [activeKey, setActiveKey] = useState<WhatsAppTemplateKey>('reminder');
  const [testPhone, setTestPhone] = useState(activeTenant?.whatsapp_number || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!activeTenant) return null;

  const sampleVariables = {
    cliente: 'Luis Pérez',
    servicio: 'Corte + Barba',
    fecha: 'hoy',
    hora: '4:30 PM',
    profesional: 'Carlos',
    negocio: activeTenant.name,
    monto: formatCurrency(850, activeTenant),
  };

  const previewText = renderWhatsAppTemplate(templates[activeKey], sampleVariables);

  const insertToken = (token: string) => {
    setTemplates((prev) => ({
      ...prev,
      [activeKey]: `${prev[activeKey]}${prev[activeKey].endsWith(' ') || prev[activeKey] === '' ? '' : ' '}${token}`,
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const { error: updErr } = await supabase
        .from('tenants')
        .update({ whatsapp_templates: templates })
        .eq('id', activeTenant.id);
      if (updErr) throw updErr;
      await refreshAuth();
      setSavedMsg('Plantillas de WhatsApp actualizadas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar las plantillas.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Selector de plantilla */}
        <div className="space-y-2">
          {TEMPLATE_META.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveKey(item.key)}
              className={cn(
                'w-full rounded-2xl border p-4 text-left transition-all',
                activeKey === item.key
                  ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/50'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
              )}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.description}</p>
            </button>
          ))}
        </div>

        {/* Editor y vista previa */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {TEMPLATE_META.find((t) => t.key === activeKey)?.title}
              </h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Haz clic en una variable para insertarla:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {WHATSAPP_TEMPLATE_VARIABLES.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => insertToken(v.token)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {v.token}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={4}
              value={templates[activeKey]}
              onChange={(e) =>
                setTemplates((prev) => ({ ...prev, [activeKey]: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />

            {/* Burbuja de vista previa estilo WhatsApp */}
            <div className="space-y-2 rounded-2xl bg-emerald-50/70 p-4 dark:bg-emerald-950/30">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Vista previa en vivo
              </p>
              <div className="rounded-xl bg-white p-3.5 text-sm text-slate-800 shadow-sm dark:bg-slate-900 dark:text-slate-200">
                {previewText}
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-end">
              <Input
                label="Probar envío por WhatsApp (wa.me)"
                placeholder="18095551234"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <a
                href={buildWhatsAppUrl(testPhone, previewText)}
                target="_blank"
                rel="noreferrer"
                className="shrink-0"
              >
                <Button type="button" variant="outline">
                  <ExternalLink className="h-4 w-4" />
                  Probar en WhatsApp
                </Button>
              </a>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          Guardar plantillas de WhatsApp
        </Button>
      </div>
    </form>
  );
}
