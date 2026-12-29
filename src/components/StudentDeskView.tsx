import { useState } from 'react';
import {
  ArrowRight,
  CheckSquare,
  ExternalLink,
  Mail,
  MessageSquarePlus,
  Phone,
  ShieldAlert,
  Square,
} from 'lucide-react';
import {
  ACCOMMODATION_SAFETY_RULES,
  FRESHER_CHECKLIST_ITEMS,
  OFFICIAL_CONTACTS,
  OFFICIAL_RESOURCES,
  ResourceGroupId,
  loadChecklistState,
  saveChecklistState,
} from '../data/studentDeskResources';
import { StudentRoute } from '../types/atlas';

interface StudentDeskViewProps {
  onNavigate: (route: StudentRoute, options?: { feedbackContext?: string }) => void;
}

const GROUP_LABELS: Record<ResourceGroupId, string> = {
  portals: 'Core Student Portals',
  accommodation: 'Official Accommodation',
  support: 'IT & Student Welfare',
  admissions: 'Admissions',
};

export function StudentDeskView({ onNavigate }: StudentDeskViewProps) {
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadChecklistState());

  const toggleItem = (id: string) => {
    setCompletedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveChecklistState(next);
      return next;
    });
  };

  const groups: ResourceGroupId[] = ['portals', 'accommodation', 'support', 'admissions'];

  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-24 md:pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-10">
        {/* Intro */}
        <section className="space-y-2.5">
          <p className="text-[12.5px] font-semibold text-[#1E3A5F]">
            Student Desk · Authoritative Links
          </p>
          <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#1C2421] leading-tight">
            Official KNUST Resources in One Place
          </h1>
          <p className="text-[14.5px] text-[#56635E] leading-relaxed max-w-2xl">
            Direct links to verified KNUST portals and public support contacts — designed to help you reach the right official system quickly without duplicating logins or registration tools.
          </p>
        </section>

        {/* Grouped Authoritative Resources */}
        <div className="space-y-8">
          {groups.map((groupId) => {
            const items = OFFICIAL_RESOURCES.filter((r) => r.group === groupId);
            if (items.length === 0) return null;
            return (
              <section key={groupId} className="space-y-3">
                <h2 className="text-[17px] font-bold text-[#1C2421]">{GROUP_LABELS[groupId]}</h2>
                <div className="divide-y divide-[#EAE7DF] border-t border-b border-[#E2DFD7]">
                  {items.map((res) => (
                    <div
                      key={res.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="font-bold text-[15px] text-[#1C2421]">{res.title}</div>
                        <p className="text-[13px] text-[#56635E] leading-relaxed">
                          {res.description}
                        </p>
                        <div className="text-[11.5px] text-[#64716C] flex flex-wrap gap-x-1.5">
                          <span>{res.organization}</span>
                          <span aria-hidden="true">·</span>
                          <span>Link checked {res.lastChecked}</span>
                        </div>
                        {res.note && (
                          <p className="text-[12px] text-[#6E521C] bg-[#F7F1E3] border border-[#E5D6B2] rounded-lg px-3 py-1.5 mt-1.5 inline-block">
                            {res.note}
                          </p>
                        )}
                      </div>
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#14532D] whitespace-nowrap shrink-0 self-start"
                      >
                        <span>Open official site</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* DoSA / KOSASS Payment Safety Notice */}
        <section className="p-5 rounded-2xl bg-[#F7F1E3] border border-[#E5D6B2] space-y-3">
          <div className="flex items-center gap-2 text-[#6E521C] font-bold text-[15px]">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span>Accommodation Safety Reminder (DoSA / KOSASS)</span>
          </div>
          <ul className="space-y-2 text-[13px] text-[#4E3B16] list-disc pl-5 leading-relaxed">
            {ACCOMMODATION_SAFETY_RULES.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('hostels')}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#14532D] hover:underline cursor-pointer"
          >
            <span>Open Hostel Finder</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Local Fresher Checklist */}
        <section className="space-y-3 pt-2 border-t border-[#E2DFD7]">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-[#1C2421]">Fresher First-Week Checklist</h2>
              <p className="text-[12.5px] text-[#56635E]">
                Saved locally in this browser only ({completedIds.length}/{FRESHER_CHECKLIST_ITEMS.length} checked)
              </p>
            </div>
          </div>

          <ul className="divide-y divide-[#EAE7DF] border border-[#E2DFD7] rounded-xl bg-white overflow-hidden">
            {FRESHER_CHECKLIST_ITEMS.map((item) => {
              const checked = completedIds.includes(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-4 py-3 text-left flex items-start gap-3 hover:bg-[#FAF9F6] cursor-pointer"
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[#8B9792] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-[13.5px] font-semibold ${
                          checked ? 'line-through text-[#64716C]' : 'text-[#1C2421]'
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-[12px] text-[#56635E]">{item.hint}</div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Public Contacts */}
        <section className="space-y-3 pt-2 border-t border-[#E2DFD7]">
          <h2 className="text-[17px] font-bold text-[#1C2421]">Published General KNUST Contacts</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OFFICIAL_CONTACTS.map((c) => (
              <a
                key={c.id}
                href={c.href}
                className="p-4 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#14532D] transition-colors flex items-start gap-3"
              >
                {c.href.startsWith('mailto:') ? (
                  <Mail className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                ) : (
                  <Phone className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[12.5px] font-semibold text-[#56635E]">{c.label}</div>
                  <div className="text-[14px] font-bold font-mono text-[#1C2421] break-all">
                    {c.value}
                  </div>
                  <div className="text-[11.5px] text-[#64716C]">
                    {c.note} Checked {c.lastChecked}.
                  </div>
                </div>
              </a>
            ))}
          </div>
          <p className="text-[11.5px] text-[#56635E]">
            Always confirm department-specific extensions directly on obuasicampus.knust.edu.gh.
          </p>
        </section>

        {/* Report broken link / missing resource */}
        <div className="pt-4 border-t border-[#E2DFD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
          <p className="text-[#56635E]">
            Spotted a broken official link or missing KNUST Obuasi student resource?
          </p>
          <button
            type="button"
            onClick={() =>
              onNavigate('feedback', { feedbackContext: 'Student Desk: official links or resources' })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] font-semibold text-[#14532D] cursor-pointer self-start sm:self-auto"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Send Feedback</span>
          </button>
        </div>
      </div>
    </div>
  );
}
