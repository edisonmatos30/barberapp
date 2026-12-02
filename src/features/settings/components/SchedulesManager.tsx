import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, Check, Clock, Copy, Plus, Trash2, UserCheck } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type {
  BusinessHour,
  Profile,
  ScheduleException,
  StaffSchedule,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/utils/cn';

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function trimTime(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  return value.slice(0, 5);
}

function buildDefaultBusinessHours(): BusinessHour[] {
  return Array.from({ length: 7 }, (_, day) => ({
    day_of_week: day,
    is_closed: day === 0,
    open_time: day === 0 ? null : '09:00',
    close_time: day === 0 ? null : '19:00',
    break_start: null,
    break_end: null,
  }));
}

function buildStaffScheduleFromBusiness(staffId: string, bh: BusinessHour[]): StaffSchedule[] {
  return bh.map((day) => ({
    staff_id: staffId,
    day_of_week: day.day_of_week,
    is_working: !day.is_closed,
    start_time: day.is_closed ? null : trimTime(day.open_time, '09:00'),
    end_time: day.is_closed ? null : trimTime(day.close_time, '19:00'),
    break_start: day.is_closed || !day.break_start ? null : trimTime(day.break_start, '12:00'),
    break_end: day.is_closed || !day.break_end ? null : trimTime(day.break_end, '13:00'),
  }));
}

export function SchedulesManager() {
  const { activeTenant, user } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = activeTenant?.id;

  const [businessHours, setBusinessHours] = useState<BusinessHour[]>(buildDefaultBusinessHours);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [staffSchedules, setStaffSchedules] = useState<StaffSchedule[]>([]);

  const [savingBusiness, setSavingBusiness] = useState(false);
  const [savingStaff, setSavingStaff] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form estado de nueva excepción / bloqueo
  const [excStaffId, setExcStaffId] = useState<string>('all');
  const [excStart, setExcStart] = useState('');
  const [excEnd, setExcEnd] = useState('');
  const [excReason, setExcReason] = useState('');
  const [addingExc, setAddingExc] = useState(false);

  const { data: fetchedHours = [], isLoading: loadingHours } = useQuery({
    queryKey: ['settings', 'business-hours', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('business_hours')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('day_of_week', { ascending: true });
      if (err) throw err;
      return (data as BusinessHour[]) || [];
    },
  });

  const { data: bookableStaff = [] } = useQuery({
    queryKey: ['settings', 'bookable-staff', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('profiles')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('is_active', true)
        .eq('is_bookable', true)
        .order('full_name', { ascending: true });
      if (err) throw err;
      return (data as Profile[]) || [];
    },
  });

  const { data: fetchedStaffSchedules = [] } = useQuery({
    queryKey: ['settings', 'staff-schedules', tenantId, selectedStaffId],
    enabled: Boolean(tenantId && selectedStaffId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('staff_schedules')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('staff_id', selectedStaffId)
        .order('day_of_week', { ascending: true });
      if (err) throw err;
      return (data as StaffSchedule[]) || [];
    },
  });

  const { data: exceptions = [] } = useQuery({
    queryKey: ['settings', 'schedule-exceptions', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('schedule_exceptions')
        .select('*, staff:profiles!schedule_exceptions_staff_id_fkey(full_name)')
        .eq('tenant_id', tenantId!)
        .gte('end_at', new Date(Date.now() - 86400000).toISOString())
        .order('start_at', { ascending: true });
      if (err) throw err;
      return (data as unknown as ScheduleException[]) || [];
    },
  });

  useEffect(() => {
    if (fetchedHours.length === 7) {
      setBusinessHours(
        fetchedHours.map((h) => ({
          ...h,
          open_time: h.open_time ? trimTime(h.open_time, '09:00') : '09:00',
          close_time: h.close_time ? trimTime(h.close_time, '19:00') : '19:00',
          break_start: h.break_start ? trimTime(h.break_start, '12:00') : null,
          break_end: h.break_end ? trimTime(h.break_end, '13:00') : null,
        }))
      );
    }
  }, [fetchedHours]);

  useEffect(() => {
    if (!selectedStaffId && bookableStaff.length > 0) {
      setSelectedStaffId(bookableStaff[0].id);
    }
  }, [bookableStaff, selectedStaffId]);

  useEffect(() => {
    if (!selectedStaffId) return;
    if (fetchedStaffSchedules.length > 0) {
      const byDay = new Map(fetchedStaffSchedules.map((s) => [s.day_of_week, s]));
      setStaffSchedules(
        Array.from({ length: 7 }, (_, day) => {
          const existing = byDay.get(day);
          if (existing) {
            return {
              ...existing,
              start_time: existing.start_time ? trimTime(existing.start_time, '09:00') : '09:00',
              end_time: existing.end_time ? trimTime(existing.end_time, '19:00') : '19:00',
              break_start: existing.break_start ? trimTime(existing.break_start, '12:00') : null,
              break_end: existing.break_end ? trimTime(existing.break_end, '13:00') : null,
            };
          }
          const bh = businessHours.find((b) => b.day_of_week === day);
          return {
            staff_id: selectedStaffId,
            day_of_week: day,
            is_working: bh ? !bh.is_closed : day !== 0,
            start_time: bh?.open_time || '09:00',
            end_time: bh?.close_time || '19:00',
            break_start: bh?.break_start || null,
            break_end: bh?.break_end || null,
          };
        })
      );
    } else {
      setStaffSchedules(buildStaffScheduleFromBusiness(selectedStaffId, businessHours));
    }
  }, [selectedStaffId, fetchedStaffSchedules, businessHours]);

  if (!activeTenant) return null;

  const updateBusinessDay = (day: number, patch: Partial<BusinessHour>) => {
    setBusinessHours((prev) =>
      prev.map((d) => (d.day_of_week === day ? { ...d, ...patch } : d))
    );
  };

  const updateStaffDay = (day: number, patch: Partial<StaffSchedule>) => {
    setStaffSchedules((prev) =>
      prev.map((d) => (d.day_of_week === day ? { ...d, ...patch } : d))
    );
  };

  const validateTimeRange = (
    dayName: string,
    openTime: string | null,
    closeTime: string | null,
    breakStart: string | null,
    breakEnd: string | null
  ): string | null => {
    if (!openTime || !closeTime || openTime >= closeTime) {
      return `${dayName}: la hora de apertura debe ser menor que la de cierre.`;
    }
    if ((breakStart && !breakEnd) || (!breakStart && breakEnd)) {
      return `${dayName}: completa inicio y fin del descanso/almuerzo.`;
    }
    if (breakStart && breakEnd) {
      if (breakStart >= breakEnd || breakStart < openTime || breakEnd > closeTime) {
        return `${dayName}: el descanso/almuerzo debe estar dentro del horario laboral.`;
      }
    }
    return null;
  };

  const handleSaveBusinessHours = async () => {
    setError(null);
    setFeedback(null);

    for (const day of businessHours) {
      if (!day.is_closed) {
        const msg = validateTimeRange(
          DAY_NAMES[day.day_of_week],
          day.open_time,
          day.close_time,
          day.break_start,
          day.break_end
        );
        if (msg) {
          setError(msg);
          return;
        }
      }
    }

    setSavingBusiness(true);
    try {
      const rows = businessHours.map((d) => ({
        tenant_id: activeTenant.id,
        day_of_week: d.day_of_week,
        is_closed: d.is_closed,
        open_time: d.is_closed ? null : d.open_time,
        close_time: d.is_closed ? null : d.close_time,
        break_start: d.is_closed ? null : d.break_start,
        break_end: d.is_closed ? null : d.break_end,
      }));

      const { error: upsErr } = await supabase
        .from('business_hours')
        .upsert(rows, { onConflict: 'tenant_id,day_of_week' });
      if (upsErr) throw upsErr;

      await queryClient.invalidateQueries({
        queryKey: ['settings', 'business-hours', activeTenant.id],
      });
      setFeedback('Horario semanal del negocio actualizado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar horarios del negocio.');
    } finally {
      setSavingBusiness(false);
    }
  };

  const handleSaveStaffSchedule = async () => {
    if (!selectedStaffId) return;
    setError(null);
    setFeedback(null);

    for (const day of staffSchedules) {
      if (day.is_working) {
        const msg = validateTimeRange(
          DAY_NAMES[day.day_of_week],
          day.start_time,
          day.end_time,
          day.break_start,
          day.break_end
        );
        if (msg) {
          setError(msg);
          return;
        }
      }
    }

    setSavingStaff(true);
    try {
      const rows = staffSchedules.map((d) => ({
        tenant_id: activeTenant.id,
        staff_id: selectedStaffId,
        day_of_week: d.day_of_week,
        is_working: d.is_working,
        start_time: d.is_working ? d.start_time : null,
        end_time: d.is_working ? d.end_time : null,
        break_start: d.is_working ? d.break_start : null,
        break_end: d.is_working ? d.break_end : null,
      }));

      const { error: upsErr } = await supabase
        .from('staff_schedules')
        .upsert(rows, { onConflict: 'tenant_id,staff_id,day_of_week' });
      if (upsErr) throw upsErr;

      await queryClient.invalidateQueries({
        queryKey: ['settings', 'staff-schedules', activeTenant.id, selectedStaffId],
      });
      setFeedback('Horario individual del profesional guardado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar horario del profesional.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleAddException = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!excStart || !excEnd) {
      setError('Selecciona fecha/hora de inicio y fin para el bloqueo.');
      return;
    }

    const startIso = new Date(excStart).toISOString();
    const endIso = new Date(excEnd).toISOString();
    if (endIso <= startIso) {
      setError('La fecha/hora de fin debe ser posterior a la de inicio.');
      return;
    }

    setAddingExc(true);
    try {
      const { error: insErr } = await supabase.from('schedule_exceptions').insert({
        tenant_id: activeTenant.id,
        staff_id: excStaffId === 'all' ? null : excStaffId,
        start_at: startIso,
        end_at: endIso,
        reason: excReason.trim() || null,
        created_by: user?.id || null,
      });
      if (insErr) throw insErr;

      setExcStart('');
      setExcEnd('');
      setExcReason('');
      await queryClient.invalidateQueries({
        queryKey: ['settings', 'schedule-exceptions', activeTenant.id],
      });
      setFeedback('Bloqueo / excepción registrada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el bloqueo.');
    } finally {
      setAddingExc(false);
    }
  };

  const handleDeleteException = async (id: string) => {
    setError(null);
    const { error: delErr } = await supabase
      .from('schedule_exceptions')
      .delete()
      .eq('id', id)
      .eq('tenant_id', activeTenant.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    await queryClient.invalidateQueries({
      queryKey: ['settings', 'schedule-exceptions', activeTenant.id],
    });
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}
      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          {feedback}
        </div>
      )}

      {/* 1. Horario del Negocio */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Horario General del Negocio
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Soporta días cerrados y horario partido (descanso / almuerzo).
                </p>
              </div>
            </div>
            <Button size="sm" loading={savingBusiness} onClick={() => void handleSaveBusinessHours()}>
              Guardar horario del negocio
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loadingHours ? (
            <div className="flex justify-center py-6">
              <Spinner className="text-brand-600" />
            </div>
          ) : (
            businessHours.map((day) => {
              const hasBreak = Boolean(day.break_start && day.break_end);
              return (
                <div
                  key={day.day_of_week}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex items-center justify-between gap-3 lg:w-44">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">
                      {DAY_NAMES[day.day_of_week]}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateBusinessDay(day.day_of_week, { is_closed: !day.is_closed })}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-xs font-medium',
                        day.is_closed
                          ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      )}
                    >
                      {day.is_closed ? 'Cerrado' : 'Abierto'}
                    </button>
                  </div>

                  {!day.is_closed && (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5 text-xs">
                        <input
                          type="time"
                          value={day.open_time || '09:00'}
                          onChange={(e) =>
                            updateBusinessDay(day.day_of_week, { open_time: e.target.value })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                        <span className="text-slate-400">a</span>
                        <input
                          type="time"
                          value={day.close_time || '19:00'}
                          onChange={(e) =>
                            updateBusinessDay(day.day_of_week, { close_time: e.target.value })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={hasBreak}
                          onChange={(e) =>
                            updateBusinessDay(day.day_of_week, {
                              break_start: e.target.checked ? '12:00' : null,
                              break_end: e.target.checked ? '13:00' : null,
                            })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                        />
                        Almuerzo / descanso
                      </label>

                      {hasBreak && (
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="time"
                            value={day.break_start || '12:00'}
                            onChange={(e) =>
                              updateBusinessDay(day.day_of_week, { break_start: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                          <span className="text-slate-400">a</span>
                          <input
                            type="time"
                            value={day.break_end || '13:00'}
                            onChange={(e) =>
                              updateBusinessDay(day.day_of_week, { break_end: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* 2. Horarios Individuales por Profesional */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-brand-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Horarios Individuales por Profesional
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  El motor de disponibilidad cruza este horario con el del negocio.
                </p>
              </div>
            </div>
            {bookableStaff.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setStaffSchedules(buildStaffScheduleFromBusiness(selectedStaffId, businessHours))
                  }
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar del negocio
                </Button>
                <Button size="sm" loading={savingStaff} onClick={() => void handleSaveStaffSchedule()}>
                  Guardar horario
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {bookableStaff.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No hay profesionales agendables activos todavía. Agrégalos en la pestaña Equipo.
            </p>
          ) : (
            <>
              <Select
                label="Seleccionar profesional"
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
              >
                {bookableStaff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.full_name} {member.specialty ? `(${member.specialty})` : ''}
                  </option>
                ))}
              </Select>

              <div className="space-y-2">
                {staffSchedules.map((day) => {
                  const hasBreak = Boolean(day.break_start && day.break_end);
                  return (
                    <div
                      key={day.day_of_week}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex items-center justify-between gap-3 lg:w-44">
                        <span className="text-sm font-medium text-slate-900 dark:text-white">
                          {DAY_NAMES[day.day_of_week]}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateStaffDay(day.day_of_week, { is_working: !day.is_working })
                          }
                          className={cn(
                            'rounded-lg px-2.5 py-1 text-xs font-medium',
                            !day.is_working
                              ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                              : 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                          )}
                        >
                          {day.is_working ? 'Trabaja' : 'Libre'}
                        </button>
                      </div>

                      {day.is_working && (
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1.5 text-xs">
                            <input
                              type="time"
                              value={day.start_time || '09:00'}
                              onChange={(e) =>
                                updateStaffDay(day.day_of_week, { start_time: e.target.value })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                            />
                            <span className="text-slate-400">a</span>
                            <input
                              type="time"
                              value={day.end_time || '19:00'}
                              onChange={(e) =>
                                updateStaffDay(day.day_of_week, { end_time: e.target.value })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                            />
                          </div>

                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={hasBreak}
                              onChange={(e) =>
                                updateStaffDay(day.day_of_week, {
                                  break_start: e.target.checked ? '12:00' : null,
                                  break_end: e.target.checked ? '13:00' : null,
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                            />
                            Descanso
                          </label>

                          {hasBreak && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <input
                                type="time"
                                value={day.break_start || '12:00'}
                                onChange={(e) =>
                                  updateStaffDay(day.day_of_week, { break_start: e.target.value })
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                              <span className="text-slate-400">a</span>
                              <input
                                type="time"
                                value={day.break_end || '13:00'}
                                onChange={(e) =>
                                  updateStaffDay(day.day_of_week, { break_end: e.target.value })
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 3. Excepciones / Bloqueos (Feriados, Vacaciones, Permisos) */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarOff className="h-4 w-4 text-brand-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Bloqueos, Feriados y Vacaciones
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Impide reservas en fechas u horas específicas para todo el local o un profesional.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddException} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Aplica a"
              value={excStaffId}
              onChange={(e) => setExcStaffId(e.target.value)}
            >
              <option value="all">Todo el negocio</option>
              {bookableStaff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </Select>
            <Input
              label="Desde"
              type="datetime-local"
              required
              value={excStart}
              onChange={(e) => setExcStart(e.target.value)}
            />
            <Input
              label="Hasta"
              type="datetime-local"
              required
              value={excEnd}
              onChange={(e) => setExcEnd(e.target.value)}
            />
            <Input
              label="Motivo (opcional)"
              placeholder="Ej. Feriado nacional"
              value={excReason}
              onChange={(e) => setExcReason(e.target.value)}
            />
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
              <Button type="submit" size="sm" loading={addingExc}>
                <Plus className="h-4 w-4" />
                Agregar bloqueo
              </Button>
            </div>
          </form>

          {exceptions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No hay bloqueos programados próximamente.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {exceptions.map((exc) => (
                <div
                  key={exc.id}
                  className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={exc.staff_id ? 'info' : 'warning'}>
                        {exc.staff?.full_name || 'Todo el negocio'}
                      </Badge>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {exc.reason || 'Bloqueo de agenda'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(exc.start_at).toLocaleString('es-DO')} —{' '}
                      {new Date(exc.end_at).toLocaleString('es-DO')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void handleDeleteException(exc.id)}
                    className="self-start text-rose-600 hover:bg-rose-50 sm:self-auto"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
