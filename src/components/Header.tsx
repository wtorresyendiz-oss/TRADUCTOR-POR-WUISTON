import { PictureInPicture2 } from "lucide-react";
import { AppView } from "../types/translator";

interface HeaderProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  overlayOpen: boolean;
  onToggleOverlay: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "translator", label: "Traductor" },
  { id: "overlay", label: "Overlay" },
  { id: "glossary", label: "Glosario" },
];

export function Header({
  activeView,
  onSelectView,
  overlayOpen,
  onToggleOverlay,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2735] bg-[#0B0E14]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectView("translator")}
          className="font-display text-lg font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm cursor-pointer"
        >
          SubComms
        </button>

        {/* Zone 2: Clean single-line typography navigation */}
        <nav className="flex items-center gap-6" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm ${
                  active
                    ? "text-[#F1F5F9]"
                    : "text-[#93A0B4] hover:text-[#E6ECF5]"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-emerald-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleOverlay}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              overlayOpen
                ? "bg-[#171D29] text-[#F1F5F9] border border-[#2C374B] hover:bg-[#1E2636]"
                : "bg-emerald-500 text-[#06120D] hover:bg-emerald-400"
            }`}
          >
            <PictureInPicture2 className="h-4 w-4 shrink-0" />
            <span>{overlayOpen ? "Cerrar overlay" : "Abrir overlay"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
