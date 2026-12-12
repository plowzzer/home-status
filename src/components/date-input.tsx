"use client";

import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker,
  DatePickerContent,
  DatePickerInput,
  DatePickerTrigger,
} from "@ui-sdk/react/date-picker";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DateString } from "@/lib/domain/dates";

// O UI SDK traz estas duas mensagens de validação fixas em inglês.
const MESSAGES: Record<string, string> = {
  "Enter a valid date.": "Digite uma data válida, no formato dd/mm/aaaa.",
  "This date isn't available.": "Essa data não pode ser escolhida.",
};

/**
 * Campo de data: digita-se dd/mm/aaaa ou escolhe-se no calendário do UI SDK.
 * O formulário recebe AAAA-MM-DD (ou vazio), como recebia do <input type="date">.
 */
export function DateInput({
  name,
  value,
  defaultValue,
  onChange,
  min,
  required,
  className,
  "aria-label": ariaLabel,
}: {
  name: string;
  value?: DateString;
  defaultValue?: DateString;
  onChange?: (value: DateString) => void;
  min?: DateString;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <DatePicker
      name={name}
      value={value === undefined ? undefined : value || null}
      defaultValue={defaultValue || undefined}
      onValueChange={onChange && ((v) => onChange(typeof v === "string" ? v : ""))}
      min={min}
      required={required}
      locale="pt-BR"
      weekStartsOn={1}
      weekdayFormat="short"
      fixedWeeks
      className={cn("relative w-full", className)}
    >
      <DatePickerInput
        aria-label={ariaLabel}
        placeholder="dd/mm/aaaa"
        onInvalid={(e) => {
          const input = e.currentTarget;
          const original = input.validationMessage;
          if (!MESSAGES[original]) return;
          // Troca só enquanto o balão é montado: o UI SDK só limpa a validação se reconhecer a própria mensagem.
          input.setCustomValidity(MESSAGES[original]);
          setTimeout(() => input.setCustomValidity(original));
        }}
        className="border-input bg-card focus-visible:ring-ring/40 data-invalid:border-destructive h-11 w-full rounded-md border pr-11 pl-3.5 text-sm font-normal outline-none focus-visible:ring-4"
      />
      <DatePickerTrigger aria-label="Escolher data" className={buttonVariants({ variant: "ghost", size: "icon", className: "absolute top-1/2 right-1.5 -translate-y-1/2" })}>
        <CalendarDays aria-hidden />
      </DatePickerTrigger>
      <DatePickerContent aria-label="Calendário" sideOffset={4} align="start" className="bg-card z-50 rounded-xl border p-3 text-sm font-normal shadow-xl outline-none">
        <div className="mb-2 flex items-center justify-between gap-2">
          <CalendarPrevious aria-label="Mês anterior" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ChevronLeft aria-hidden />
          </CalendarPrevious>
          <CalendarHeading className="font-bold first-letter:uppercase" />
          <CalendarNext aria-label="Próximo mês" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ChevronRight aria-hidden />
          </CalendarNext>
        </div>
        <CalendarGrid className="border-separate border-spacing-0.5">
          <CalendarWeekdays>{(index) => <CalendarWeekday index={index} className="text-muted-foreground size-9 text-xs font-semibold capitalize" />}</CalendarWeekdays>
          <CalendarWeeks>
            {(cell) => (
              <CalendarDay
                value={cell.date}
                className="hover:bg-secondary focus-visible:ring-ring/60 data-outside:text-muted-foreground data-today:border-primary data-today:text-primary data-selected:bg-primary data-selected:text-primary-foreground data-disabled:text-muted-foreground size-9 cursor-pointer rounded-md border border-transparent text-center outline-none select-none focus-visible:ring-2 data-disabled:cursor-default data-disabled:opacity-40 data-disabled:hover:bg-transparent data-today:font-bold"
              />
            )}
          </CalendarWeeks>
        </CalendarGrid>
      </DatePickerContent>
    </DatePicker>
  );
}
