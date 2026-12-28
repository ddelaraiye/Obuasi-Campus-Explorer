import { ArrowRight, Check } from 'lucide-react';
import guideImage from '../assets/images/guide_student_campus_1798424365648.jpg';
import { CAMPUS_GUIDE_SECTIONS, GuideLinkAction } from '../data/campusGuideContent';

interface CampusGuideViewProps {
  onAction: (action: GuideLinkAction) => void;
}

export function CampusGuideView({ onAction }: CampusGuideViewProps) {
  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-20 md:pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-10">
        {/* Editorial Intro */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          <div className="md:col-span-7 flex flex-col justify-center space-y-3">
            <p className="text-[12.5px] font-semibold text-[#0F766E]">
              Fresher Orientation & Practical Handbook
            </p>
            <h1 className="text-[28px] sm:text-[34px] font-extrabold text-[#1C2421] leading-tight text-balance">
              Campus Guide for KNUST Obuasi Students
            </h1>
            <p className="text-[15px] text-[#56635E] leading-relaxed">
              Plain-English guidance for finding your way around campus, checking student accommodation carefully, and locating everyday services across Obuasi. Every chapter links straight into the live map.
            </p>
            <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]">
              {CAMPUS_GUIDE_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="text-[#14532D] font-semibold hover:underline"
                >
                  {sec.chapterNumber}. {sec.title.split(' ').slice(0, 2).join(' ')}
                </a>
              ))}
            </div>
          </div>

          <div className="md:col-span-5 rounded-2xl overflow-hidden border border-[#E2DFD7] bg-[#F2F0EA] min-h-[200px]">
            <img
              src={guideImage}
              alt="Illustrative shaded outdoor university courtyard representing student study life in Ghana"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        {/* Chapters */}
        <div className="divide-y divide-[#E2DFD7] border-t border-[#E2DFD7]">
          {CAMPUS_GUIDE_SECTIONS.map((sec) => (
            <article key={sec.id} id={sec.id} className="py-8 space-y-4 scroll-mt-4">
              <div className="space-y-1">
                <p className="font-mono text-[12px] text-[#56635E] font-tabular">
                  Chapter {sec.chapterNumber}
                </p>
                <h2 className="text-[20px] sm:text-[22px] font-bold text-[#1C2421]">
                  {sec.title}
                </h2>
                <p className="text-[14px] text-[#56635E]">{sec.summary}</p>
              </div>

              <div className="space-y-2.5 max-w-3xl text-[14.5px] text-[#1C2421] leading-relaxed">
                {sec.bodyParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>

              {sec.checklist.length > 0 && (
                <ul className="space-y-2 max-w-3xl pt-1">
                  {sec.checklist.map((item, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[13.5px] text-[#1C2421]">
                      <Check className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}

              {sec.note && (
                <p className="max-w-3xl p-3.5 rounded-xl bg-[#F7F1E3] border border-[#E5D6B2] text-[12.5px] text-[#6E521C] leading-relaxed">
                  {sec.note}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {sec.actions.map((act, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onAction(act)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] text-[12.5px] font-semibold text-[#14532D] transition-colors cursor-pointer"
                  >
                    <span>{act.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
