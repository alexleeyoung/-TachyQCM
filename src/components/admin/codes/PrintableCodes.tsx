import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { lastDayText, printPages } from "@/lib/admin/codes";
import type { FacultyRef } from "@/types/faculty";

export interface PrintCard {
  code: string;
  /** "3ème année" */
  yearName: string;
  validUntil: string;
}

interface PrintableCodesProps {
  faculty: FacultyRef;
  cards: PrintCard[];
  /** "tachyqcm.com/oran" */
  host: string;
}

/**
 * A4 pages of 10 cards (2 × 5, 105 × 59.4 mm each) with dashed cut lines. Each page is one
 * block that never breaks, so no card is cut across pages. White paper in any theme.
 */
export function PrintableCodes({ faculty, cards, host }: PrintableCodesProps) {
  return (
    <div data-print-cards className="grid justify-center gap-6 overflow-x-auto pb-6">
      {printPages(cards).map((page, i) => (
        <section
          key={i}
          data-print-page
          aria-label={`Page ${i + 1}`}
          className="grid h-[297mm] w-[210mm] shrink-0 grid-cols-2 grid-rows-5 theme-preview-light bg-white text-neutral-900 shadow-card ring-1 ring-black/5"
        >
          {page.map((card) => (
            <CodeCard key={card.code} faculty={faculty} card={card} host={host} />
          ))}
        </section>
      ))}
    </div>
  );
}

function CodeCard({ faculty, card, host }: { faculty: FacultyRef; card: PrintCard; host: string }) {
  return (
    <article className="flex flex-col justify-between border border-dashed border-neutral-300 px-[7mm] py-[5mm]">
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 32 24" className="h-4 w-5 text-brand" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 13h6l3-8 4 15 3-9h4l3 4 7-9" />
          </svg>
          <span className="leading-none">
            <span className="block text-sm font-bold tracking-tight">
              Tachy<span className="text-brand">QCM</span>
            </span>
            <span className="block text-[9pt] font-semibold tracking-wide text-faculty [font-variant-caps:all-small-caps]">{faculty.name}</span>
          </span>
        </div>
        <FacultyEmblem faculty={faculty} size="sm" />
      </header>

      <div className="grid gap-1 text-center">
        <p className="text-[9pt] font-medium text-neutral-600">
          {card.yearName} · {faculty.name}
        </p>
        <p className="font-mono text-[17pt] font-bold tracking-[0.06em]">{card.code}</p>
      </div>

      <footer className="grid gap-0.5 text-[7.5pt] leading-snug text-neutral-600">
        <p>
          Active ton année sur <span className="font-semibold text-neutral-900">{host}</span> → Abonnement → Activer un code
        </p>
        <p>
          À activer avant le <span className="font-semibold text-neutral-900">{lastDayText(card.validUntil)}</span> · 1 an d&apos;accès dès
          l&apos;activation
        </p>
      </footer>
    </article>
  );
}
