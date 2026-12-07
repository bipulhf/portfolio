import {
  EDUCATION_ITEMS,
  EXPERIENCE_ITEMS,
  TEAMWORK_NOTE,
} from "~/components/portfolio/lib/content";
import { pageContainerClass } from "~/components/portfolio/lib/styles";
import { MinimalWindowControls } from "~/components/public/minimal-window-controls";

const charcoalStrong = "text-[#3a342e]";
const charcoalSoft = "text-[#3a342e]/72";
const charcoalFaint = "text-[#3a342e]/46";

type Entry = {
  bullets: readonly string[];
  place: string;
  role: string;
  when: string;
};

function EntryRow({ entry }: Readonly<{ entry: Entry }>) {
  return (
    <li className="border-t border-[#3a342e]/8 py-5 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between md:gap-6">
        <h3 className={`text-[0.98rem] font-semibold ${charcoalStrong}`}>
          {entry.role}
          <span className={`font-normal ${charcoalSoft}`}> · {entry.place}</span>
        </h3>
        <span
          className={`shrink-0 text-[11px] [font-family:var(--minimal-mono)] ${charcoalFaint}`}
        >
          {entry.when}
        </span>
      </div>
      <ul
        className={`mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed ${charcoalSoft}`}
      >
        {entry.bullets.map((bullet) => (
          <li key={bullet}>{bullet}</li>
        ))}
      </ul>
    </li>
  );
}

export function MinimalExperience() {
  return (
    <section
      className={`${pageContainerClass} minimal-stack-item minimal-stack-item--static scroll-mt-28 md:scroll-mt-36`}
      data-reveal-item
      id="experience"
    >
      <div className="coding-border overflow-hidden rounded-xl">
        <div
          className={`flex items-center justify-between border-b border-[#3a342e]/8 px-6 py-4 text-[11px] [font-family:var(--minimal-mono)] ${charcoalFaint}`}
        >
          <div className="flex items-center gap-3">
            <MinimalWindowControls />
            <span>/src/experience.ts</span>
          </div>
          <span>experience</span>
        </div>
        <div className="px-5 py-6 md:px-6 md:py-7">
          <p className={`mb-6 text-sm leading-7 ${charcoalFaint}`}>{`// ${TEAMWORK_NOTE}`}</p>
          <ul>
            {EXPERIENCE_ITEMS.map((entry) => (
              <EntryRow entry={entry} key={entry.role + entry.place} />
            ))}
          </ul>
          <div
            className={`mb-4 mt-8 text-[10px] uppercase tracking-[0.18em] [font-family:var(--minimal-mono)] ${charcoalFaint}`}
          >
            Education
          </div>
          <ul>
            {EDUCATION_ITEMS.map((entry) => (
              <EntryRow entry={entry} key={entry.role} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
