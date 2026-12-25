import { FormEvent, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { DEFAULT_GLOSSARY, GlossaryTerm } from "../types/translator";

interface GlossaryPanelProps {
  terms: GlossaryTerm[];
  onChange: (next: GlossaryTerm[]) => void;
}

export function GlossaryPanel({ terms, onChange }: GlossaryPanelProps) {
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const s = source.trim();
    const t = target.trim();
    if (!s || !t) return;
    onChange([
      { id: `g-${Date.now().toString(36)}`, source: s, target: t },
      ...terms,
    ]);
    setSource("");
    setTarget("");
  };

  const handleRemove = (id: string) => {
    onChange(terms.filter((item) => item.id !== id));
  };

  const handleReset = () => {
    onChange(DEFAULT_GLOSSARY);
  };

  return (
    <div className="mx-auto max-w-[920px] px-6 py-8">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
            Glosario gamer EN ↔ ES
          </h1>
          <p className="mt-1.5 text-sm text-[#93A0B4]">
            Añade callouts o jerga de tu juego para que el traductor respete cómo se dicen en tu equipo. Los cambios se aplican al iniciar un canal.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1F2735] bg-[#121721] px-3.5 py-2 text-sm font-medium text-[#93A0B4] hover:text-[#E6ECF5] hover:border-[#2C374B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Restaurar base</span>
        </button>
      </div>

      {/* Add term form */}
      <form
        onSubmit={handleAdd}
        className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-[#1F2735] bg-[#121721] p-4 sm:grid-cols-[1fr_1fr_auto]"
      >
        <input
          type="text"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Término en inglés (ej. rush B)"
          maxLength={40}
          className="rounded-lg border border-[#1F2735] bg-[#0B0E14] px-3 py-2 text-sm text-[#E6ECF5] placeholder:text-[#64748B] focus:border-emerald-500 focus:outline-none"
        />
        <input
          type="text"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="Traducción en español (ej. rápido a B)"
          maxLength={40}
          className="rounded-lg border border-[#1F2735] bg-[#0B0E14] px-3 py-2 text-sm text-[#E6ECF5] placeholder:text-[#64748B] focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!source.trim() || !target.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-[#06120D] hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Añadir</span>
        </button>
      </form>

      {/* Term table */}
      <section className="overflow-hidden rounded-xl border border-[#1F2735] bg-[#121721]">
        <div className="grid grid-cols-[1fr_1fr_52px] border-b border-[#1F2735] px-5 py-2.5 text-xs font-medium text-[#93A0B4]">
          <span>Inglés</span>
          <span>Español</span>
          <span className="sr-only">Eliminar</span>
        </div>

        {terms.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-[#93A0B4]">
            No hay términos guardados. Añade arriba expresiones frecuentes de tus partidas.
          </div>
        ) : (
          <div className="divide-y divide-[#1A2130]">
            {terms.map((term) => (
              <div
                key={term.id}
                className="grid grid-cols-[1fr_1fr_52px] items-center px-5 py-2.5 text-sm hover:bg-[#171D29]/60"
              >
                <span className="font-medium text-[#E6ECF5]">{term.source}</span>
                <span className="text-[#93A0B4]">{term.target}</span>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRemove(term.id)}
                    aria-label={`Eliminar ${term.source}`}
                    className="rounded-md p-1.5 text-[#64748B] hover:bg-rose-500/10 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="mt-3 text-right font-mono text-xs text-[#64748B] tabular-nums">
        {terms.length} / 30 términos activos
      </p>
    </div>
  );
}
