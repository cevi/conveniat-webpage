'use client';

import {
  deleteMaterialCategory,
  importMaterialCatalogue,
  saveMaterialCategory,
} from '@/features/material/payload-cms/material-setup-actions';
import {
  setupMessages,
  type SetupResult,
} from '@/features/material/payload-cms/material-setup-messages';
import type { Locale, StaticTranslationString } from '@/types/types';
import {
  Banner,
  Button,
  ConfirmationModal,
  Drawer,
  Table,
  TextareaInput,
  TextInput,
  toast,
  useModal,
} from '@payloadcms/ui';
import { useRouter } from 'next/navigation';
import type { Column } from 'payload';
import type React from 'react';
import { useState, useTransition } from 'react';

export interface SetupCategory {
  id: string;
  name: string;
  sortOrder: number;
  itemCount: number;
}

const text = {
  categories: { de: 'Kategorien', en: 'Categories', fr: 'Catégories' },
  noCategories: {
    de: 'Noch keine Kategorien. Füge eine hinzu oder importiere den Katalog.',
    en: 'No categories yet. Add one or import the catalogue.',
    fr: 'Pas encore de catégories. Ajoute-en une ou importe le catalogue.',
  },
  catalogue: { de: 'Katalog importieren', en: 'Import catalogue', fr: 'Importer le catalogue' },
  name: { de: 'Name', en: 'Name', fr: 'Nom' },
  order: { de: 'Reihenfolge', en: 'Order', fr: 'Ordre' },
  items: { de: 'Artikel', en: 'Items', fr: 'Articles' },
  add: { de: 'Kategorie hinzufügen', en: 'Add category', fr: 'Ajouter une catégorie' },
  edit: { de: 'Ändern', en: 'Edit', fr: 'Modifier' },
  editTitle: { de: 'Kategorie ändern', en: 'Edit category', fr: 'Modifier la catégorie' },
  save: { de: 'Speichern', en: 'Save', fr: 'Enregistrer' },
  remove: { de: 'Löschen', en: 'Delete', fr: 'Supprimer' },
  confirmRemove: {
    de: '«{name}» wirklich löschen?',
    en: 'Really delete “{name}”?',
    fr: 'Vraiment supprimer « {name} » ?',
  },
  removeIsFinal: {
    de: 'Das lässt sich nicht rückgängig machen.',
    en: 'This cannot be undone.',
    fr: 'Cette action est irréversible.',
  },
  rows: { de: 'Zeilen', en: 'Rows', fr: 'Lignes' },
  importHint: {
    de: 'Zeilen aus einer Tabelle einfügen, getrennt durch Tabulator oder Semikolon. Ein bestehender Code wird aktualisiert, Schäden und Reparaturen bleiben erhalten. Fehlende Kategorien werden angelegt.',
    en: 'Paste rows from a spreadsheet, separated by tabs or semicolons. An existing code is updated, damage and repairs are kept. Missing categories are created.',
    fr: 'Colle des lignes d’un tableur, séparées par tabulation ou point-virgule. Un code existant est mis à jour, dégâts et réparations sont conservés. Les catégories manquantes sont créées.',
  },
  columns: {
    de: 'Spalten, in dieser Reihenfolge',
    en: 'Columns, in this order',
    fr: 'Colonnes, dans cet ordre',
  },
  runImport: { de: 'Importieren', en: 'Import', fr: 'Importer' },
} satisfies Record<string, StaticTranslationString>;

const yesOrNo: StaticTranslationString = { de: 'ja/nein', en: 'yes/no', fr: 'oui/non' };

/** The columns of a pasted row, in the order the import reads them. */
const importColumns: { name: string; note?: StaticTranslationString }[] = [
  { name: 'code' },
  { name: 'name' },
  { name: 'category' },
  { name: 'total' },
  { name: 'max' },
  { name: 'unit' },
  { name: 'consumable', note: yesOrNo },
  { name: 'reservable', note: yesOrNo },
  { name: 'description' },
  { name: 'returnInstructions' },
  { name: 'imageUrl' },
  {
    name: 'step',
    note: {
      de: 'Bestellschritt, z. B. 10',
      en: 'order step, e.g. 10',
      fr: 'pas de commande, p. ex. 10',
    },
  },
];

const fill = (template: string, values: Record<string, string | number> = {}): string =>
  Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    template,
  );

/**
 * Runs a setup action and reloads the server-rendered lists, which come in as props of this
 * admin view. A plain success is a toast; an error, and an import that skipped rows, stay on
 * the page as a banner.
 */
const useSetupAction = (
  locale: Locale,
): {
  run: (action: () => Promise<SetupResult>, onSuccess?: () => void) => void;
  pending: boolean;
  banner: React.ReactNode;
} => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<SetupResult | undefined>();
  const describe = ({ message, values }: SetupResult): string =>
    fill(setupMessages[message][locale], values);

  const run = (action: () => Promise<SetupResult>, onSuccess?: () => void): void => {
    startTransition(async () => {
      const outcome = await action();
      const isPlainSuccess = outcome.ok && outcome.message !== 'importPartial';
      setResult(isPlainSuccess ? undefined : outcome);
      if (isPlainSuccess) toast.success(describe(outcome));
      if (!outcome.ok) return;
      onSuccess?.();
      router.refresh();
    });
  };

  const banner =
    result === undefined ? undefined : (
      <Banner type={result.ok ? 'warning' : 'error'}>{describe(result)}</Banner>
    );
  return { run, pending, banner };
};

/** A panel of the page: a bar with its title and main action, and the content under it. */
const SetupPanel: React.FC<{
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, action, children }) => (
  <section className="mt-6 overflow-hidden rounded-(--style-radius-m) border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-0) shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-0 border-b border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-5 py-3">
      <h2 className="m-0 text-xl font-semibold">{title}</h2>
      {action}
    </div>
    <div className="px-5 py-4">{children}</div>
  </section>
);

const CategoryForm: React.FC<{
  /** The category to change; undefined to add one at the end. */
  category: SetupCategory | undefined;
  nextSortOrder: number;
  locale: Locale;
  onDone: () => void;
}> = ({ category, nextSortOrder, locale, onDone }) => {
  const { run, pending, banner } = useSetupAction(locale);
  const [name, setName] = useState(category?.name ?? '');
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? nextSortOrder));
  const path = `material-category-${category?.id ?? 'new'}`;
  return (
    <form
      className="flex max-w-2xl flex-col gap-6 pb-16"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            saveMaterialCategory({
              ...(category === undefined ? {} : { id: category.id }),
              name,
              sortOrder: Number(sortOrder),
            }),
          onDone,
        );
      }}
    >
      <TextInput
        path={`${path}-name`}
        label={text.name[locale]}
        value={name}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
      />
      {category !== undefined && (
        <TextInput
          path={`${path}-order`}
          label={text.order[locale]}
          value={sortOrder}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setSortOrder(event.target.value.replaceAll(/\D/g, ''))
          }
        />
      )}
      {banner}
      <div>
        <Button type="submit" margin={false} disabled={pending || name.trim() === ''}>
          {text.save[locale]}
        </Button>
      </div>
    </form>
  );
};

/** The button that opens the form for one category, or for a new one. */
const CategoryDrawer: React.FC<{
  category?: SetupCategory;
  nextSortOrder: number;
  locale: Locale;
}> = ({ category, nextSortOrder, locale }) => {
  const { closeModal, openModal } = useModal();
  // a fresh form for every opening
  const [opening, setOpening] = useState(0);
  const slug = `material-category-${category?.id ?? 'new'}`;
  return (
    <>
      <Button
        margin={false}
        buttonStyle="icon-label"
        iconPosition="left"
        {...(category === undefined
          ? { icon: 'plus' as const, iconStyle: 'with-border' as const }
          : {
              icon: 'edit' as const,
              'aria-label': `${text.edit[locale]}: ${category.name}`,
            })}
        onClick={() => {
          setOpening((count) => count + 1);
          openModal(slug);
        }}
      >
        {category === undefined ? text.add[locale] : text.edit[locale]}
      </Button>
      <Drawer
        slug={slug}
        title={category === undefined ? text.add[locale] : text.editTitle[locale]}
      >
        <CategoryForm
          key={opening}
          category={category}
          nextSortOrder={nextSortOrder}
          locale={locale}
          onDone={() => closeModal(slug)}
        />
      </Drawer>
    </>
  );
};

const DeleteCategoryButton: React.FC<{
  category: SetupCategory;
  locale: Locale;
  run: (action: () => Promise<SetupResult>) => void;
  pending: boolean;
}> = ({ category, locale, run, pending }) => {
  const { openModal } = useModal();
  const slug = `material-category-remove-${category.id}`;
  return (
    <>
      <Button
        margin={false}
        size="small"
        buttonStyle="pill"
        aria-label={`${text.remove[locale]}: ${category.name}`}
        disabled={pending || category.itemCount > 0}
        onClick={() => openModal(slug)}
      >
        {text.remove[locale]}
      </Button>
      <ConfirmationModal
        modalSlug={slug}
        heading={fill(text.confirmRemove[locale], { name: category.name })}
        body={text.removeIsFinal[locale]}
        confirmLabel={text.remove[locale]}
        onConfirm={() => run(() => deleteMaterialCategory(category.id))}
      />
    </>
  );
};

const toColumn = (accessor: string, heading: string, renderedCells: React.ReactNode[]): Column => ({
  accessor,
  active: true,
  field: { name: accessor, type: 'text' },
  Heading: heading,
  renderedCells,
});

const CategorySection: React.FC<{ categories: SetupCategory[]; locale: Locale }> = ({
  categories,
  locale,
}) => {
  const { run, pending, banner } = useSetupAction(locale);
  return (
    <SetupPanel title={text.categories[locale]}>
      {banner}
      {categories.length === 0 ? (
        <p className="mt-0 mb-4 text-(--theme-elevation-600)">{text.noCategories[locale]}</p>
      ) : (
        // Payload's cells are at least 150px wide, which pushes the last one off a phone
        <div className="mb-4 overflow-x-auto [&_.table]:mb-0! [&_td]:min-w-0! [&_td]:align-middle max-sm:[&_td]:px-1.5! [&_th]:min-w-0! max-sm:[&_th]:px-1.5!">
          <Table
            data={categories.map(({ id }) => ({ id }))}
            columns={[
              toColumn(
                'name',
                text.name[locale],
                categories.map(({ name }) => name),
              ),
              toColumn(
                'order',
                text.order[locale],
                categories.map(({ sortOrder }) => sortOrder),
              ),
              toColumn(
                'items',
                text.items[locale],
                categories.map(({ itemCount }) => itemCount),
              ),
              toColumn(
                'actions',
                '',
                categories.map((category) => (
                  <div
                    key={category.id}
                    className="flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-4"
                  >
                    <CategoryDrawer
                      category={category}
                      nextSortOrder={categories.length}
                      locale={locale}
                    />
                    <DeleteCategoryButton
                      category={category}
                      locale={locale}
                      run={run}
                      pending={pending}
                    />
                  </div>
                )),
              ),
            ]}
          />
        </div>
      )}
      <CategoryDrawer nextSortOrder={categories.length} locale={locale} />
    </SetupPanel>
  );
};

const CatalogueImport: React.FC<{ locale: Locale }> = ({ locale }) => {
  const { run, pending, banner } = useSetupAction(locale);
  const [rows, setRows] = useState('');
  return (
    <SetupPanel
      title={text.catalogue[locale]}
      action={
        <Button
          margin={false}
          size="small"
          disabled={pending || rows.trim() === ''}
          onClick={() => run(() => importMaterialCatalogue(rows))}
        >
          {text.runImport[locale]}
        </Button>
      }
    >
      {banner}
      <p className="mt-0 mb-4 max-w-3xl text-(--theme-elevation-600)">{text.importHint[locale]}</p>
      <h3 className="mt-0 mb-2 text-sm font-semibold">{text.columns[locale]}</h3>
      <ol className="mt-0 mb-5 flex list-none flex-wrap gap-1.5 p-0 text-xs">
        {importColumns.map(({ name, note }) => (
          <li
            key={name}
            className="rounded-sm border border-solid border-(--theme-elevation-150) bg-(--theme-elevation-50) px-2 py-0.5"
          >
            <span className="font-mono">{name}</span>
            {note !== undefined && (
              <span className="ml-1.5 text-(--theme-elevation-600)">{note[locale]}</span>
            )}
          </li>
        ))}
      </ol>
      <TextareaInput
        path="material-catalogue"
        label={text.rows[locale]}
        className="[&_textarea]:font-mono"
        placeholder="JS-WOLL;Wolldecke;J+S-Material;300;80;Stück;nein;ja;…"
        rows={8}
        value={rows}
        onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setRows(event.target.value)}
      />
    </SetupPanel>
  );
};

/** The editable parts of the depot setup page; the page itself is a server component. */
export const MaterialSetupForms: React.FC<{
  categories: SetupCategory[];
  locale: Locale;
}> = ({ categories, locale }) => (
  <>
    <CategorySection categories={categories} locale={locale} />
    <CatalogueImport locale={locale} />
  </>
);
