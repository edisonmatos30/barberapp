import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase/client';
import type { Client } from '@/services/supabase/types';
import { normalizeWhatsAppPhone } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface Props {
  open: boolean;
  client: Client | null;
  onClose: () => void;
  onSaved: (saved: Client) => void;
}

export function ClientFormModal({ open, client, onClose, onSaved }: Props) {
  const { activeTenant } = useAuth();

  const [fullName, setFullName] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [preferencesNotes, setPreferencesNotes] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (client) {
      setFullName(client.full_name);
      setWhatsappPhone(client.whatsapp_phone || '');
      setPhone(client.phone || '');
      setEmail(client.email || '');
      setBirthDate(client.birth_date || '');
      setPreferencesNotes(client.preferences_notes || '');
      setTagsText((client.tags || []).join(', '));
    } else {
      setFullName('');
      setWhatsappPhone('');
      setPhone('');
      setEmail('');
      setBirthDate('');
      setPreferencesNotes('');
      setTagsText('');
    }
  }, [open, client]);

  if (!activeTenant) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('El nombre del cliente es obligatorio.');
      return;
    }

    const cleanWa = normalizeWhatsAppPhone(whatsappPhone);
    const parsedTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const payload = {
        tenant_id: activeTenant.id,
        full_name: fullName.trim(),
        whatsapp_phone: cleanWa || null,
        phone: phone.trim() || cleanWa || null,
        email: email.trim() || null,
        birth_date: birthDate || null,
        preferences_notes: preferencesNotes.trim() || null,
        tags: parsedTags,
      };

      if (client) {
        const { data, error: updErr } = await supabase
          .from('clients')
          .update(payload)
          .eq('id', client.id)
          .eq('tenant_id', activeTenant.id)
          .select('*')
          .single();
        if (updErr) throw updErr;
        onSaved(data as Client);
      } else {
        const { data, error: insErr } = await supabase
          .from('clients')
          .insert(payload)
          .select('*')
          .single();
        if (insErr) throw insErr;
        onSaved(data as Client);
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el cliente.';
      if (msg.includes('idx_clients_tenant_whatsapp_unique') || msg.includes('23505')) {
        setError('Ya existe otro cliente registrado con ese número de WhatsApp.');
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? `Editar cliente: ${client.full_name}` : 'Nuevo Cliente'}
      description="Guarda datos de contacto, preferencias de corte/servicio y alergias."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <Input
          label="Nombre completo"
          required
          placeholder="Ej. Luis Rodríguez"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="WhatsApp (con código de país)"
            type="tel"
            placeholder="Ej. 18095551234"
            value={whatsappPhone}
            onChange={(e) => setWhatsappPhone(e.target.value)}
          />
          <Input
            label="Teléfono alternativo"
            type="tel"
            placeholder="809-555-0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Correo electrónico"
            type="email"
            placeholder="cliente@correo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Fecha de nacimiento"
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Preferencias, estilo y alergias
          </label>
          <textarea
            rows={3}
            value={preferencesNotes}
            onChange={(e) => setPreferencesNotes(e.target.value)}
            placeholder="Ej. Corte degradado con la #1, piel sensible, alergia a tinte X..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <Input
          label="Etiquetas (separadas por coma)"
          placeholder="VIP, Frecuente, Barba"
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
        />

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            {client ? 'Guardar cambios' : 'Crear cliente'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
