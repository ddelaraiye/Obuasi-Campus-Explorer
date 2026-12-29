import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { trackEvent } from '../utils/analytics';

export const JOTFORM_FEEDBACK_URL = 'https://form.jotform.com/263625032078051';

interface FeedbackViewProps {
  contextLabel?: string | null;
  onClearContext?: () => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const FEEDBACK_PATHS = [
  "Something isn't working",
  'Information is incorrect or outdated',
  "I can't find something I need",
  'I have an idea for a new feature',
  'Something else',
];

export function FeedbackView({
  contextLabel,
  onClearContext,
  onNotify,
}: FeedbackViewProps) {
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [copiedContext, setCopiedContext] = useState(false);

  useEffect(() => {
    trackEvent('feedback_opened', {
      hasContext: Boolean(contextLabel),
    });
  }, [contextLabel]);

  const handleCopyContext = async () => {
    if (!contextLabel || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(contextLabel);
      setCopiedContext(true);
      onNotify?.('Copied page reference so you can paste it into the form.', 'success');
      window.setTimeout(() => setCopiedContext(false), 2500);
    } catch {
      onNotify?.('Could not copy automatically — select the text above.', 'info');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto atlas-scroll pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Header */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0F766E]">
            <MessageSquarePlus className="w-4 h-4" />
            <span>Feedback & Ideas</span>
          </div>
          <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#1C2421] leading-tight">
            Help us make the Student Map more useful
          </h1>
          <p className="text-[14.5px] text-[#56635E] leading-relaxed max-w-2xl">
            Report broken features, flag outdated campus or hostel information, request missing places around Obuasi, or suggest improvements. Every submission is reviewed manually before any data changes.
          </p>
        </section>

        {/* Contextual reference helper (never invents Jotform prefill field IDs) */}
        {contextLabel && (
          <div className="p-4 rounded-xl bg-[#E9F2EC] border border-[#BBD6C3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11.5px] font-semibold text-[#14532D]">
                Reference for your report (copy and paste into the form)
              </div>
              <div className="text-[13.5px] font-mono text-[#1C2421] break-words">
                {contextLabel}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyContext()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532D] text-[#FAF9F6] text-[12px] font-semibold cursor-pointer"
              >
                {copiedContext ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedContext ? 'Copied' : 'Copy reference'}</span>
              </button>
              {onClearContext && (
                <button
                  type="button"
                  onClick={onClearContext}
                  aria-label="Clear report reference"
                  className="p-1.5 rounded-lg text-[#56635E] hover:bg-white/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Privacy & hosting transparency notice */}
        <section className="p-4 rounded-xl bg-[#F2F0EA] border border-[#E2DFD7] grid grid-cols-1 md:grid-cols-12 gap-4 text-[12.5px] text-[#56635E]">
          <div className="md:col-span-7 space-y-1.5">
            <div className="font-bold text-[#1C2421] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
              <span>Privacy & external hosting</span>
            </div>
            <p className="leading-relaxed">
              This form is hosted externally by <strong>Jotform</strong> (not an official KNUST system). No account is required, anonymous submissions are welcome, and email is optional. Do not include student IDs, passwords, or private phone numbers.
            </p>
            <p className="leading-relaxed">
              Suggestions are reviewed regularly, though implementation is not guaranteed. Corrections never alter published listings automatically.
            </p>
          </div>
          <div className="md:col-span-5 space-y-1.5 md:border-l md:border-[#DDD9CE] md:pl-4">
            <div className="font-bold text-[#1C2421]">What you can send</div>
            <ul className="space-y-1 text-[12px]">
              {FEEDBACK_PATHS.map((path) => (
                <li key={path} className="flex items-start gap-1.5">
                  <span aria-hidden="true" className="text-[#0F766E] font-bold">·</span>
                  <span>{path}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Direct fallback link bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <span className="text-[#56635E]">
            On slow data or if the embedded form does not load smoothly:
          </span>
          <a
            href={JOTFORM_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent('feedback_opened', { target: 'external_fallback' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2DFD7] bg-white hover:bg-[#F2F0EA] font-semibold text-[#14532D] transition-colors"
          >
            <span>Open form directly on Jotform</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Embedded Jotform iframe with loading state */}
        <section className="relative rounded-2xl border border-[#E2DFD7] bg-white overflow-hidden">
          {!iframeLoaded && (
            <div
              role="status"
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-white px-6 text-center min-h-[320px]"
            >
              <Loader2 className="w-5 h-5 animate-spin text-[#0F766E]" />
              <p className="text-[13.5px] font-semibold text-[#1C2421]">
                Loading feedback form from Jotform...
              </p>
              <p className="text-[12px] text-[#56635E] max-w-sm">
                Taking too long on mobile data? Use “Open form directly on Jotform” above.
              </p>
            </div>
          )}

          <iframe
            src={JOTFORM_FEEDBACK_URL}
            title="Help us make the Student Map more useful — Jotform feedback form"
            onLoad={() => setIframeLoaded(true)}
            allow="geolocation"
            style={{ width: '100%', minHeight: '680px', height: '760px', border: 'none' }}
            className="block w-full bg-white"
          />
        </section>

        <p className="text-[11.5px] text-[#56635E] leading-relaxed">
          Submission confirmation is provided directly by Jotform inside the form above. This app does not store your form responses in browser memory or claim receipt before Jotform confirms it.
        </p>
      </div>
    </div>
  );
}
