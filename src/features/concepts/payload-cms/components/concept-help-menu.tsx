'use client';

import { usePopupButton } from '@/features/payload-cms/payload-cms/hooks/use-popup-button';
import { Button, Popup, PopupList } from '@payloadcms/ui';
import { ExternalLinkIcon } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

export interface ConceptHelpEntry {
  url: string;
  pageName: string;
  title: string;
}

/** The button of `ConceptHelpLink` for a user with more than one topic to choose from. */
export const ConceptHelpMenu: React.FC<{ label: React.ReactNode; entries: ConceptHelpEntry[] }> = ({
  label,
  entries,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const { labelReference, focusButton } = usePopupButton(isOpen);

  return (
    <Popup
      caret={false}
      size="large"
      onToggleOpen={setIsOpen}
      onToggleClose={() => setIsOpen(false)}
      button={
        <Button
          ref={labelReference}
          el="span"
          buttonStyle="pill"
          size="small"
          margin={false}
          icon="chevron"
        >
          {label}
        </Button>
      }
    >
      <PopupList.ButtonGroup>
        {entries.map(({ url, pageName, title }) => (
          // Payload's own entry of a popup cannot open a new tab
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            // the entry disappears with the popup, and the focus with it
            onClick={focusButton}
            className="popup-button-list__button flex min-h-11 items-center justify-between gap-4"
          >
            <span>
              <strong className="block">{pageName}</strong>
              <span className="block text-(--theme-elevation-600)">{title}</span>
            </span>
            <ExternalLinkIcon className="size-4 shrink-0" aria-hidden />
          </a>
        ))}
      </PopupList.ButtonGroup>
    </Popup>
  );
};
