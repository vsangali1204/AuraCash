import { useQuery } from "@apollo/client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { CALENDAR_EVENTS_QUERY } from "@/graphql/queries/transactions";
import { formatCurrency } from "@/lib/utils";
import type { CalendarEvent } from "@/types";
import { calendarEventColor, tokenRgb } from "@/lib/theme";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];
const WEEKDAYS_FULL = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const EVENT_TYPE_LABELS: Record<string, string> = {
  transaction: "Lançamento",
  invoice_due: "Vencimento de fatura",
  recurrence: "Recorrência",
  receivable: "A receber",
};

export function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const { data, loading, error } = useQuery<{ calendarEvents: CalendarEvent[] }>(CALENDAR_EVENTS_QUERY, {
    variables: { year, month },
  });

  const events = data?.calendarEvents ?? [];

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  }

  function nextMonth() {
    if (month === 12) { setMonth(1); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  }

  // Build calendar grid
  const firstDay = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const eventsByDate: Record<string, CalendarEvent[]> = {};
  events.forEach((e) => {
    const day = e.date.split("-")[2];
    if (!eventsByDate[day]) eventsByDate[day] = [];
    eventsByDate[day].push(e);
  });

  const selectedEvents = selectedDate
    ? eventsByDate[selectedDate.padStart(2, "0")] ?? []
    : [];

  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">Calendário Financeiro</h1>
        <p className="mt-1 text-sm text-fg-secondary">Eventos financeiros do mês</p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Calendar */}
        <Card className="xl:col-span-2">
          {/* Navigation */}
          <div className="mb-4 flex items-center justify-between">
            <button onClick={prevMonth} aria-label="Mês anterior" className="tap-target rounded-lg p-2 text-fg-secondary hover:bg-hover hover:text-fg transition-colors">
              <ChevronLeft size={18} />
            </button>
            <h2 className="text-base font-semibold text-fg">
              {MONTHS[month - 1]} {year}
            </h2>
            <button onClick={nextMonth} aria-label="Próximo mês" className="tap-target rounded-lg p-2 text-fg-secondary hover:bg-hover hover:text-fg transition-colors">
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="mb-2 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((d, i) => (
              <div key={i} className="text-center text-xs font-medium text-fg-muted py-1">
                <span className="sm:hidden">{d}</span>
                <span className="hidden sm:inline">{WEEKDAYS_FULL[i]}</span>
              </div>
            ))}
          </div>

          {/* Days grid */}
          {loading ? (
            <div className="h-64 animate-pulse rounded-lg bg-line" />
          ) : error ? (
            <p className="py-12 text-center text-sm text-negative">Erro ao carregar eventos. Tente recarregar a página.</p>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, idx) => {
                if (!day) return <div key={idx} />;
                const dayStr = String(day).padStart(2, "0");
                const dateStr = `${year}-${String(month).padStart(2, "0")}-${dayStr}`;
                const dayEvents = eventsByDate[dayStr] ?? [];
                const isToday = dateStr === today;
                const isSelected = selectedDate === dayStr;

                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedDate(isSelected ? null : dayStr)}
                    aria-label={`Dia ${day}${dayEvents.length > 0 ? `, ${dayEvents.length} evento${dayEvents.length !== 1 ? "s" : ""}` : ""}`}
                    className={`relative flex min-h-[48px] sm:min-h-[60px] flex-col items-center rounded-lg p-1 sm:p-1.5 text-xs transition-colors ${
                      isSelected
                        ? "bg-brand-muted/60 border border-brand-soft/25"
                        : isToday
                        ? "bg-brand-muted border border-brand-soft/60"
                        : "hover:bg-hover"
                    }`}
                  >
                    <span className={`font-medium ${isToday ? "text-brand-soft" : "text-fg-secondary"}`}>{day}</span>
                    {dayEvents.length > 0 && (
                      <div className="mt-1 flex flex-wrap justify-center gap-0.5">
                        {dayEvents.slice(0, 3).map((e, i) => (
                          <div key={i} title={e.title} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: calendarEventColor(e.color) }} />
                        ))}
                        {dayEvents.length > 3 && (
                          <span className="text-fg-secondary text-[10px]">+{dayEvents.length - 3}</span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="mt-4 flex flex-wrap gap-3">
            {[
              { color: tokenRgb("positive"), label: "Receita" },
              { color: tokenRgb("negative"), label: "Despesa" },
              { color: tokenRgb("warning"), label: "Venc. fatura" },
              { color: tokenRgb("brand-soft"), label: "Recorrência" },
              { color: tokenRgb("info"), label: "Transferência" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                <span className="text-xs text-fg-muted">{item.label}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Side panel */}
        <Card>
          <h3 className="mb-4 text-sm font-semibold text-fg">
            {selectedDate
              ? `Dia ${parseInt(selectedDate)}/${month}/${year}`
              : "Selecione um dia"}
          </h3>

          {!selectedDate ? (
            <div className="space-y-2">
              <p className="text-xs text-fg-muted mb-3">Próximos eventos do mês:</p>
              {events.slice(0, 8).map((e, i) => (
                <div key={i} className="flex items-start gap-2 rounded-lg p-2 hover:bg-hover">
                  <div className="mt-0.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: calendarEventColor(e.color) }} />
                  <div>
                    <p className="text-xs text-fg">{e.title}</p>
                    <p className="text-xs text-fg-muted">
                      Dia {parseInt(e.date.split("-")[2])} · {EVENT_TYPE_LABELS[e.eventType] ?? e.eventType}
                      {e.amount != null && ` · ${formatCurrency(e.amount)}`}
                    </p>
                  </div>
                </div>
              ))}
              {error && <p className="text-sm text-negative">Erro ao carregar eventos.</p>}
              {events.length === 0 && !loading && !error && (
                <p className="text-sm text-fg-muted">Nenhum evento este mês.</p>
              )}
            </div>
          ) : selectedEvents.length === 0 ? (
            <p className="text-sm text-fg-muted">Nenhum evento neste dia.</p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((e, i) => (
                <div key={i} className="rounded-lg border border-line p-3">
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: calendarEventColor(e.color) }} />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-fg">{e.title}</p>
                      <p className="text-xs text-fg-muted">{EVENT_TYPE_LABELS[e.eventType] ?? e.eventType}</p>
                    </div>
                  </div>
                  {e.amount != null && (
                    <p className="mt-2 text-right text-sm font-semibold" style={{ color: calendarEventColor(e.color) }}>
                      {formatCurrency(e.amount)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
