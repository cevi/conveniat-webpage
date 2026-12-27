'use client';
import '@/features/payload-cms/components/content-blocks/lokalhelden-widget.css';
import { isLokalheldenUrl } from '@/features/payload-cms/payload-cms/utils/lokalhelden-validation';
import type { Locale, StaticTranslationString } from '@/types/types';
import { ArrowRight } from 'lucide-react';
import Script from 'next/script';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

export interface LokalheldenWidgetType {
  projectId?: number | null | undefined;
  projectUrl?: string | null | undefined;
}

const WIDGET_SCRIPT_URL = 'https://www.lokalhelden.ch/projects/default/dist/js/widget.js';

const supportLabel: StaticTranslationString = {
  de: 'Jetzt spenden',
  en: 'Donate now',
  fr: 'Faire un don',
};

type WidgetStatus = 'loading' | 'ready' | 'failed';

/**
 * Renders the widget into a container of its own.
 *
 * The lokalhelden script only starts itself on DOMContentLoaded, which has
 * always passed when we load it, so `loadWidget` is called by hand.
 * It renders every widget container in the document, so a second block on the
 * same page would render the first one again; one block per page is all we use.
 */
const renderWidget = (
  host: HTMLElement,
  projectId: number,
  projectUrl: string,
  locale: Locale,
): HTMLElement | undefined => {
  const { loadWidget } = globalThis as { loadWidget?: unknown };
  if (typeof loadWidget !== 'function') return;

  // The same markup lokalhelden hands out: the widget moves the button into its card.
  const container = document.createElement('div');
  container.className = 'cf-project-widget';
  container.dataset['id'] = String(projectId);
  container.dataset['lang'] = locale;
  const button = document.createElement('div');
  button.className = 'widget-article-card__button js-support-button';
  const link = document.createElement('a');
  link.href = projectUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  link.className = 'widget-btn';
  link.textContent = supportLabel[locale];
  button.append(link);
  container.append(button);

  host.append(container);
  (loadWidget as () => void)();
  return container;
};

/**
 * Mounts the lokalhelden widget into `host` once its script is ready, and
 * removes it again when the block unmounts or its project changes.
 */
const useLokalheldenWidget = (
  host: React.RefObject<HTMLDivElement | null>,
  status: WidgetStatus,
  projectId: number,
  projectUrl: string,
  locale: Locale,
): void => {
  useEffect(() => {
    if (status !== 'ready' || host.current === null) return;
    const container = renderWidget(host.current, projectId, projectUrl, locale);
    return (): void => container?.remove();
  }, [host, status, projectId, projectUrl, locale]);
};

const LokalheldenWidgetEmbed: React.FC<{
  projectId: number;
  projectUrl: string;
  locale: Locale;
}> = ({ projectId, projectUrl, locale }) => {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<WidgetStatus>('loading');
  useLokalheldenWidget(host, status, projectId, projectUrl, locale);

  return (
    <>
      {/* Not before the page has loaded: the block can hydrate while the HTML still streams in, and a
          script that arrives then renders every widget once more on DOMContentLoaded. */}
      <Script
        src={WIDGET_SCRIPT_URL}
        strategy="lazyOnload"
        onReady={() => setStatus('ready')}
        onError={() => setStatus('failed')}
      />
      <div ref={host} className="lokalhelden-widget flex justify-center" />
      {/* Offline or behind a blocker the script never arrives; the project is still one tap away. */}
      {status === 'failed' && (
        <a
          href={projectUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-conveniat-green font-heading group inline-flex items-center gap-2 font-bold"
        >
          {supportLabel[locale]}
          <ArrowRight className="size-5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </a>
      )}
    </>
  );
};

/**
 * Shows the project widget of a lokalhelden.ch crowdfunding project.
 *
 * Drafts skip field validation, so a block without a valid project renders nothing.
 */
export const LokalheldenWidget: React.FC<LokalheldenWidgetType & { locale: Locale }> = ({
  projectId,
  projectUrl,
  locale,
}) => {
  if (typeof projectId !== 'number' || !Number.isInteger(projectId) || projectId < 1) return;
  if (typeof projectUrl !== 'string' || !isLokalheldenUrl(projectUrl)) return;

  return <LokalheldenWidgetEmbed projectId={projectId} projectUrl={projectUrl} locale={locale} />;
};
