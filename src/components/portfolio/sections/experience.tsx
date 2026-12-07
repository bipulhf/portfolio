import { SectionHeader } from '../section-header'
import { SectionShell } from '../section-shell'
import { TimelineList } from '../timeline-list'
import { EXPERIENCE_ITEMS, TEAMWORK_NOTE } from '../lib/content'

export function Experience() {
  return (
    <SectionShell accent="experience" id="experience">
      <SectionHeader
        description={`Three concurrent roles: a university platform team, a German SaaS company and a product group, plus where it started. ${TEAMWORK_NOTE}`}
        kicker="02 - experience"
        title="Where I&apos;ve worked"
        underlineColor="var(--color-mint)"
      />
      <TimelineList items={EXPERIENCE_ITEMS} />
    </SectionShell>
  )
}
