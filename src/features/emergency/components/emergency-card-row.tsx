'use client';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/buttons/button';
import { ListRow, listRowClassName } from '@/components/ui/list-row';
import type { EmergencyCardDto } from '@/features/emergency/api/emergency-card-dto';
import type { EmergencyTone } from '@/features/emergency/components/emergency-row';
import {
  CallButton,
  EMERGENCY_ROW_CLASS,
  EmergencyRowBody,
} from '@/features/emergency/components/emergency-row';
import type { CachedEmergencyCard } from '@/features/emergency/utils/emergency-sections';
import { sectionOf } from '@/features/emergency/utils/emergency-sections';
import { LexicalRichTextSection } from '@/features/payload-cms/components/content-blocks/lexical-rich-text-section';
import { withLocaleParameter } from '@/features/payload-cms/payload-cms/utils/document-download-name';
import { phoneNumberToTelHref } from '@/features/payload-cms/utils/phone-number';
import type { Locale, StaticTranslationString } from '@/types/types';
import { asOfflineFile } from '@/utils/offline-file';
import { cn } from '@/utils/tailwindcss-override';
import type { LucideIcon } from 'lucide-react';
import {
  BriefcaseMedical,
  Car,
  ChevronRight,
  FileText,
  Flame,
  HeartHandshake,
  Info,
  Luggage,
  Phone,
  Ruler,
  Scale,
  ScrollText,
  TriangleAlert,
  Wine,
} from 'lucide-react';
import type React from 'react';
import { useRef, useState } from 'react';

const callText: StaticTranslationString = {
  de: 'Anrufen',
  en: 'Call',
  fr: 'Appeler',
};

const openPdfText: StaticTranslationString = {
  de: 'PDF öffnen',
  en: 'Open PDF',
  fr: 'Ouvrir le PDF',
};

const CARD_ICONS: Record<EmergencyCardDto['icon'], LucideIcon> = {
  Info,
  Phone,
  HeartHandshake,
  BriefcaseMedical,
  Luggage,
  TriangleAlert,
  ScrollText,
  Flame,
  Ruler,
  Wine,
  Scale,
  Car,
};

const toneOf = (card: CachedEmergencyCard): EmergencyTone => {
  if (card.icon === 'HeartHandshake') return 'care';
  return sectionOf(card) === 'guide' ? 'danger' : 'neutral';
};

/** What a link that dials is called, e.g. "Feuerwehr, 118: Anrufen". */
const callLabel = (name: string, number: string, locale: Locale): string =>
  `${name}, ${number}: ${callText[locale]}`;

/** A number inside an opened card. The whole row dials, so a shaking thumb hits it. */
const PhoneNumberRow: React.FC<{
  label: string | undefined;
  /** names the number for screen readers where it has no label of its own */
  cardTitle: string;
  number: string;
  tone: EmergencyTone;
  locale: Locale;
}> = ({ label, cardTitle, number, tone, locale }) => (
  <a
    href={phoneNumberToTelHref(number)}
    aria-label={callLabel(label ?? cardTitle, number, locale)}
    className={cn(listRowClassName(), 'min-h-[60px] rounded-xl px-0')}
  >
    <span className="min-w-0 flex-1 text-base font-semibold text-green-900">
      {label ?? callText[locale]}
    </span>
    <span
      className={cn(
        'font-heading shrink-0 text-xl font-extrabold',
        tone === 'care' ? 'text-[#7A1F8A]' : 'text-danger',
      )}
    >
      {number}
    </span>
    <span
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        tone === 'care' ? 'bg-[#F6EBF8] text-[#7A1F8A]' : 'bg-danger-soft text-danger',
      )}
    >
      <Phone className="h-5 w-5" aria-hidden="true" />
    </span>
  </a>
);

const CardImages: React.FC<{ images: EmergencyCardDto['images']; locale: Locale }> = ({
  images,
  locale,
}) => (
  <div className={cn('grid gap-3', images.length > 1 && 'grid-cols-2')}>
    {images.map((image) => {
      const url = image.url === undefined ? undefined : asOfflineFile(image.url);
      const alt = { de: image.alt_de, en: image.alt_en, fr: image.alt_fr }[locale];
      const caption = {
        de: image.imageCaption_de,
        en: image.imageCaption_en,
        fr: image.imageCaption_fr,
      }[locale];
      return (
        <figure key={image.id} className="border-line overflow-hidden rounded-xl border">
          <a href={url} target="_blank" rel="noopener noreferrer" className="block">
            <img src={url} alt={alt} className="bg-quiet w-full" />
          </a>
          {caption !== undefined && caption !== '' && (
            <figcaption className="border-line border-t px-3 py-1.5 text-[13px] text-green-700">
              {caption}
            </figcaption>
          )}
        </figure>
      );
    })}
  </div>
);

/**
 * One emergency card as a row of its section. Tapping it opens the card's text, numbers, images and
 * PDFs in a sheet; a card with exactly one number also dials it from the row.
 */
export const EmergencyCardRow: React.FC<{ card: CachedEmergencyCard; locale: Locale }> = ({
  card,
  locale,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rowReference = useRef<HTMLLIElement>(null);

  const tone = toneOf(card);
  const icon = (CARD_ICONS as Partial<Record<string, LucideIcon>>)[card.icon ?? 'Info'] ?? Info;
  const { documents, images, phoneNumbers = [] } = card;
  const onlyNumber = phoneNumbers.length === 1 ? phoneNumbers[0]?.number : undefined;

  return (
    <li ref={rowReference} className={EMERGENCY_ROW_CLASS}>
      <ListRow
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        className="min-h-[62px] min-w-0 flex-1 px-3.5"
      >
        <EmergencyRowBody
          icon={icon}
          tone={tone}
          title={card.title}
          sub={onlyNumber ?? card.description}
        />
        {documents.length > 0 && (
          <span className="bg-chip rounded-md px-1.5 py-1 text-xs leading-4 font-semibold text-green-700">
            PDF
          </span>
        )}
        {onlyNumber === undefined && (
          <ChevronRight className="h-5 w-5 shrink-0 text-green-500" aria-hidden="true" />
        )}
      </ListRow>
      {onlyNumber !== undefined && (
        <CallButton
          href={phoneNumberToTelHref(onlyNumber)}
          label={callLabel(card.title, onlyNumber, locale)}
          tone={tone}
        />
      )}

      <BottomSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={card.title}
        anchor={rowReference}
        footer={
          documents.length === 0 ? undefined : (
            <div className="flex flex-col gap-2">
              {documents.map((document_) => (
                <Button
                  key={document_.id}
                  asChild
                  size="touch"
                  variant={documents.length === 1 ? 'primary' : 'outlined'}
                  className="w-full"
                >
                  <a
                    href={
                      document_.url === undefined
                        ? undefined
                        : asOfflineFile(withLocaleParameter(document_.url, locale))
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FileText aria-hidden="true" />
                    <span className="truncate">
                      {documents.length === 1
                        ? openPdfText[locale]
                        : `${openPdfText[locale]}: ${document_.title ?? document_.filename ?? ''}`}
                    </span>
                  </a>
                </Button>
              ))}
            </div>
          )
        }
      >
        <div className="space-y-4 text-[15px] leading-relaxed text-green-900">
          {/* the row shows the number in its place */}
          {onlyNumber !== undefined && <p>{card.description}</p>}
          {/* the converters bring the website's grey and its size */}
          <div className="[&_li]:text-[15px] [&_li]:text-green-900 [&_p]:text-[15px] [&_p]:text-green-900">
            <LexicalRichTextSection richTextSection={card.procedure} locale={locale} />
          </div>
          {phoneNumbers.length > 0 && (
            <div>
              {phoneNumbers.map(({ label, number }, index) => (
                <PhoneNumberRow
                  key={index}
                  label={label}
                  cardTitle={card.title}
                  number={number}
                  tone={tone}
                  locale={locale}
                />
              ))}
            </div>
          )}
          {images.length > 0 && <CardImages images={images} locale={locale} />}
        </div>
      </BottomSheet>
    </li>
  );
};
