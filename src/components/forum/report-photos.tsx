'use client';

import { isChatImageContentType } from '@/lib/chat-images';
import { FORUM_POST_MAX_IMAGES } from '@/lib/forum-shared';
import { problemReportText } from '@/lib/problem-report-texts';
import type { Locale } from '@/types/types';
import { isHeicFile } from '@/utils/image-file';
import { cn } from '@/utils/tailwindcss-override';
import { Camera, ImageIcon, Images, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';

/** A photo picked for a report, uploaded once it is sent. */
export interface PickedPhoto {
  id: string;
  file: File;
}

const PhotoPreview: React.FC<{ photo: PickedPhoto; onRemove: () => void; locale: Locale }> = ({
  photo,
  onRemove,
  locale,
}) => {
  // a HEIC outside Safari has no preview until it is converted on sending
  const [isBroken, setIsBroken] = useState(false);
  const [preview, setPreview] = useState<string | undefined>();

  // the address keeps the photo in memory, so it lives only as long as the preview is shown
  useEffect(() => {
    const address = URL.createObjectURL(photo.file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- made and released together
    setPreview(address);
    return (): void => URL.revokeObjectURL(address);
  }, [photo.file]);

  return (
    <li className="relative h-[72px] w-[72px] overflow-hidden rounded-[14px]">
      {isBroken || preview === undefined ? (
        <div className="bg-quiet flex h-full w-full items-center justify-center text-green-700">
          <ImageIcon className="h-7 w-7" aria-hidden="true" />
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a local preview blob
        <img
          src={preview}
          alt=""
          onError={() => setIsBroken(true)}
          className="h-full w-full object-cover"
        />
      )}
      {/* the touch area is larger than the circle */}
      <button
        type="button"
        onClick={onRemove}
        aria-label={problemReportText.removePhoto[locale]}
        className="focus-visible:focus-surface absolute top-0 right-0 flex h-11 w-11 cursor-pointer items-start justify-end p-1"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-green-900">
          <X className="h-4 w-4" aria-hidden="true" />
        </span>
      </button>
    </li>
  );
};

/** One way to a photo: the camera at once, or the photos already on the phone. */
const PhotoSource: React.FC<{
  source: 'camera' | 'gallery';
  isTile: boolean;
  onPick: (files: File[]) => void;
  locale: Locale;
}> = ({ source, isTile, onPick, locale }) => {
  const Icon = source === 'camera' ? Camera : Images;
  const label = problemReportText[source][locale];
  return (
    <label
      className={cn(
        'border-line focus-within:ring-conveniat-green hover:bg-quiet flex cursor-pointer items-center justify-center gap-2 border bg-white text-[14px] font-semibold text-green-900 focus-within:ring-2',
        isTile ? 'h-[72px] w-[72px] rounded-[14px]' : 'min-h-12 flex-1 rounded-xl px-3',
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <span className={cn(isTile && 'sr-only')}>{label}</span>
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        {...(source === 'camera' ? { capture: 'environment' as const } : { multiple: true })}
        onChange={(event) => {
          onPick([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
    </label>
  );
};

/** The photos of a report: two buttons as long as there is none, then small tiles in a row. */
export const ReportPhotos: React.FC<{
  photos: readonly PickedPhoto[];
  onChange: (photos: PickedPhoto[]) => void;
  /** a picked file is no photo the forum can show */
  onRefused: () => void;
  /** tiles from the start, where there is little room */
  compact?: boolean;
  locale: Locale;
}> = ({ photos, onChange, onRefused, compact = false, locale }) => {
  const add = (files: File[]): void => {
    // HEIC is converted on sending
    const usable = files.filter((file) => isChatImageContentType(file.type) || isHeicFile(file));
    if (usable.length < files.length) onRefused();
    const added = usable
      .slice(0, FORUM_POST_MAX_IMAGES - photos.length)
      .map((file) => ({ id: crypto.randomUUID(), file }));
    if (added.length > 0) onChange([...photos, ...added]);
  };
  const isTile = compact || photos.length > 0;

  return (
    <div className="flex flex-wrap gap-2">
      {photos.length > 0 && (
        <ul className="contents">
          {photos.map((photo) => (
            <PhotoPreview
              key={photo.id}
              photo={photo}
              locale={locale}
              onRemove={() => onChange(photos.filter((other) => other !== photo))}
            />
          ))}
        </ul>
      )}
      {photos.length < FORUM_POST_MAX_IMAGES &&
        (['camera', 'gallery'] as const).map((source) => (
          <PhotoSource key={source} source={source} isTile={isTile} onPick={add} locale={locale} />
        ))}
    </div>
  );
};
