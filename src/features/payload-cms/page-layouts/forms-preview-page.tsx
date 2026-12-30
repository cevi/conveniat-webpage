import { HeadlineH1 } from '@/components/ui/typography/headline-h1';
import { ShowForm } from '@/features/payload-cms/components/content-blocks/show-form';
import type { FormBlockType } from '@/features/payload-cms/components/form';
import { resolveRichTextLinks } from '@/features/payload-cms/payload-cms/utils/resolve-rich-text-links';
import type { LocalizedCollectionPage, StaticTranslationString } from '@/types/types';
import { withSpan } from '@/utils/tracing-helpers';
import config from '@payload-config';
import type { Form } from '@payloadcms/plugin-form-builder/types';
import { notFound } from 'next/navigation';
import { getPayload } from 'payload';
import type React from 'react';

const pageTitle: StaticTranslationString = {
  en: 'Preview of a forms',
  de: 'Vorschau eines Formulars',
  fr: 'Aperçu d’une entrée de formulaire',
};

export const FormsPreviewPage: React.FC<LocalizedCollectionPage> = async ({
  slugs,
  locale,
  renderInPreviewMode,
  previewDocumentId,
}) => {
  return await withSpan('FormsPreviewPage', async () => {
    if (!renderInPreviewMode) notFound();

    const uuid = slugs[0];
    // A shared link shows the form it was minted for and no other.
    if (previewDocumentId !== undefined && uuid !== previewDocumentId) notFound();
    const payload = await getPayload({ config });
    const form = await payload.find({
      collection: 'forms',
      locale: locale,
      draft: renderInPreviewMode,
      where: {
        id: { equals: uuid },
      },
      limit: 1,
    });

    if (form.docs.length === 0) return notFound();
    const formData = form.docs[0] as unknown as Form;
    await resolveRichTextLinks(formData, locale);

    const formBlock: FormBlockType = {
      blockType: 'formBlock',
      blockName: 'Form Block',
      form: { ...formData, _localized_status: { published: true } },
    } as FormBlockType;

    return (
      <article className="mx-auto my-8 w-full max-w-screen-2xl px-8">
        <HeadlineH1>{pageTitle[locale]}</HeadlineH1>
        <ShowForm {...formBlock} isPreviewMode withBorder />
      </article>
    );
  });
};
