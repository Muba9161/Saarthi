import * as React from 'react';
import type { StepDescriptor, StepStatus } from '@/components/ui/stepper';
import { useT } from '@/features/i18n';

/** "Step 1 of 5" read in the middle of a sentence. Scripts without case are unchanged. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The top of a wizard that is the whole page: where you are, the step's
 * question as the page's heading, and one bar for each step.
 *
 * Moving to another step scrolls back to the top and puts focus on the new
 * heading, so a phone never lands halfway down a step and a screen reader
 * hears that the page has changed.
 */
export function WizardPageHeader({
  title,
  steps,
  current,
  statusOf,
}: {
  /** What the steps add up to: "Create your account". */
  title: React.ReactNode;
  steps: readonly StepDescriptor[];
  current: number;
  statusOf: (index: number) => StepStatus;
}) {
  const t = useT();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const step = steps[current];
  const stepId = step?.id;

  const shownStepRef = React.useRef(stepId);
  React.useEffect(() => {
    if (shownStepRef.current === stepId) return;
    shownStepRef.current = stepId;
    window.scrollTo({ top: 0, behavior: 'instant' });
    headingRef.current?.focus({ preventScroll: true });
  }, [stepId]);

  if (!step) return null;

  return (
    <div>
      <p className="text-[15px] font-semibold text-primary">
        {title},{' '}
        {lowerFirst(t('Step {current} of {total}', { current: current + 1, total: steps.length }))}
      </p>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="display-title mb-2 mt-1.5 focus-visible:ring-0 focus-visible:ring-offset-0"
      >
        {step.title}
      </h1>
      {step.description ? (
        <p className="text-[17px] leading-relaxed text-muted-foreground">{step.description}</p>
      ) : null}
      <ol className="step-bars mb-1 mt-[22px]" aria-hidden>
        {steps.map((candidate, index) => (
          <li
            key={candidate.id}
            data-reached={index <= current || undefined}
            data-error={statusOf(index) === 'error' || undefined}
          />
        ))}
      </ol>
    </div>
  );
}
