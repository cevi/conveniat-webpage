'use client';

import type { JobWithQuota } from '@/features/payload-cms/components/form/actions/get-jobs';
import { getJobs } from '@/features/payload-cms/components/form/actions/get-jobs';
import { DateSlotSelection } from '@/features/payload-cms/components/form/date-slot-selection';
import { Required } from '@/features/payload-cms/components/form/required';
import type { JobSelectionBlock } from '@/features/payload-cms/components/form/types';
import { formatDayCount } from '@/features/payload-cms/components/form/utils/date-slot-format';
import {
  getJobPeriodFieldName,
  getJobSelectableDays,
} from '@/features/payload-cms/components/form/utils/job-period';
import {
  HELPER_AREA_LABELS,
  RESSORT_OPTIONS,
} from '@/features/payload-cms/constants/ressort-options';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Loader2, Search, X } from 'lucide-react';
import type React from 'react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Control, FieldValues } from 'react-hook-form';
import { Controller, useFormContext, useWatch } from 'react-hook-form';

// Context to share search/filter state between sidebar and main cards
interface JobSelectionFieldState {
  searchTerm: string;
  selectedRessorts: Set<string>;
  isSearchOpen: boolean;
}

interface JobSelectionContextType {
  states: Record<string, JobSelectionFieldState>;
  defaultFieldState: JobSelectionFieldState;
  setSearchTerm: (name: string, s: string) => void;
  setSelectedRessorts: (name: string, s: Set<string>) => void;
  setIsSearchOpen: (name: string, b: boolean) => void;
}

const JobSelectionContext = createContext<JobSelectionContextType | undefined>(undefined);

const emptyRessorts: ReadonlySet<string> = new Set();

/**
 * Keeps the search and the Ressort filter of every job selection of one form.
 *
 * `initialRessorts` preselects the filter of every job selection that has none yet, so a
 * link can lead straight to the jobs of one area while the helper can still see the others.
 */
export const JobSelectionProvider: React.FC<{
  children: React.ReactNode;
  initialRessorts?: ReadonlySet<string>;
}> = ({ children, initialRessorts = emptyRessorts }) => {
  const [states, setStates] = useState<Record<string, JobSelectionFieldState>>({});
  // A new starting filter, as when the helper asks for all jobs, replaces what was searched
  // and filtered since: the old area would otherwise stay selected.
  const [statesStartedFrom, setStatesStartedFrom] = useState(initialRessorts);
  if (statesStartedFrom !== initialRessorts) {
    setStatesStartedFrom(initialRessorts);
    setStates({});
  }
  const defaultFieldState = useMemo(
    (): JobSelectionFieldState => ({
      searchTerm: '',
      selectedRessorts: new Set(initialRessorts),
      isSearchOpen: false,
    }),
    [initialRessorts],
  );

  const setSearchTerm = useCallback(
    (name: string, searchTerm: string): void => {
      setStates((previous) => ({
        ...previous,
        [name]: { ...(previous[name] ?? defaultFieldState), searchTerm },
      }));
    },
    [defaultFieldState],
  );

  const setSelectedRessorts = useCallback(
    (name: string, selectedRessorts: Set<string>): void => {
      setStates((previous) => ({
        ...previous,
        [name]: { ...(previous[name] ?? defaultFieldState), selectedRessorts },
      }));
    },
    [defaultFieldState],
  );

  const setIsSearchOpen = useCallback(
    (name: string, isSearchOpen: boolean): void => {
      setStates((previous) => ({
        ...previous,
        [name]: { ...(previous[name] ?? defaultFieldState), isSearchOpen },
      }));
    },
    [defaultFieldState],
  );

  const value = useMemo(() => {
    return {
      states,
      defaultFieldState,
      setSearchTerm,
      setSelectedRessorts,
      setIsSearchOpen,
    };
  }, [states, defaultFieldState, setSearchTerm, setSelectedRessorts, setIsSearchOpen]);

  return <JobSelectionContext.Provider value={value}>{children}</JobSelectionContext.Provider>;
};

const useJobSelection = (
  name: string,
): {
  searchTerm: string;
  setSearchTerm: (s: string) => void;
  selectedRessorts: Set<string>;
  setSelectedRessorts: (s: Set<string>) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (b: boolean) => void;
} => {
  const context = useContext(JobSelectionContext);
  if (!context) {
    throw new Error('useJobSelection must be used within a JobSelectionProvider');
  }

  const state = context.states[name] ?? context.defaultFieldState;

  return useMemo(
    () => ({
      searchTerm: state.searchTerm,
      setSearchTerm: (s: string): void => {
        context.setSearchTerm(name, s);
      },
      selectedRessorts: state.selectedRessorts,
      setSelectedRessorts: (s: Set<string>): void => {
        context.setSelectedRessorts(name, s);
      },
      isSearchOpen: state.isSearchOpen,
      setIsSearchOpen: (b: boolean): void => {
        context.setIsSearchOpen(name, b);
      },
    }),
    [state, context, name],
  );
};

interface JobSelectionProperties extends JobSelectionBlock {
  control: Control<FieldValues>;
  renderMode?: 'all' | 'sidebar' | 'main';
}

const requiredFieldMessage: StaticTranslationString = {
  de: 'Dieses Feld ist erforderlich',
  en: 'This field is required',
  fr: 'Ce champ est obligatoire',
};

const loadingJobsMessage: StaticTranslationString = {
  de: 'Jobs werden geladen...',
  en: 'Loading jobs...',
  fr: 'Chargement des jobs...',
};

const searchPlaceholderText: StaticTranslationString = {
  de: 'Jobs durchsuchen...',
  en: 'Search jobs...',
  fr: 'Rechercher des jobs...',
};

const searchTitleText: StaticTranslationString = {
  de: 'Suche',
  en: 'Search',
  fr: 'Rechercher',
};

const spotsLeftSuffixSingular: StaticTranslationString = {
  de: 'Spot übrig',
  en: 'Spot left',
  fr: 'Place restante',
};

const spotsLeftSuffixPlural: StaticTranslationString = {
  de: 'Spots übrig',
  en: 'Spots left',
  fr: 'Places restantes',
};

const minimumDurationPrefix: StaticTranslationString = {
  de: 'mind.',
  en: 'min.',
  fr: 'min.',
};

const prerequisitesLabel: StaticTranslationString = {
  de: 'Voraussetzung',
  en: 'Requirement',
  fr: 'Prérequis',
};

const periodLabelText: StaticTranslationString = {
  de: 'Wann bist du für diesen Job dabei?',
  en: 'When are you there for this job?',
  fr: 'Quand es-tu là pour ce job ?',
};

const noJobsFoundText: StaticTranslationString = {
  de: 'Keine Jobs gefunden',
  en: 'No jobs found',
  fr: 'Aucun job trouvé',
};

const noJobsFoundDescriptionText: StaticTranslationString = {
  de: 'Versuche es mit einem anderen Suchbegriff oder passe deine Filter an.',
  en: 'Try adjusting your search or filters to find what you are looking for.',
  fr: "Essayez d'ajuster votre recherche ou vos filtres pour trouver ce que vous cherchez.",
};

export const JobSelection: React.FC<JobSelectionProperties> = (props) => {
  const { control, name, label, required, dateRangeCategory, category, renderMode = 'all' } = props;

  const locale = (useCurrentLocale(i18nConfig) ?? 'de') as Locale;
  const {
    searchTerm,
    setSearchTerm,
    selectedRessorts,
    setSelectedRessorts,
    isSearchOpen,
    setIsSearchOpen,
  } = useJobSelection(name);
  const { setValue } = useFormContext();
  const periodFieldName = getJobPeriodFieldName(name);
  const selectedJobId = useWatch({ control, name }) as unknown;

  const { data: jobs, isLoading } = useQuery<JobWithQuota[]>({
    queryKey: ['helper-jobs', dateRangeCategory, category, locale],
    queryFn: async () => {
      const result = await getJobs(dateRangeCategory, locale, category);
      return result;
    },
    // The free spots change with every sign-up, so each visit asks again instead of showing
    // what the cache restored from the last one.
    staleTime: 0,
    meta: { persist: false },
  });

  // Calculate dynamic ressort options and counts based on available jobs
  const availableRessorts = useMemo(() => {
    if (!jobs) return [];
    const counts: Record<string, number> = {};
    for (const job of jobs) {
      const categoryValue = job.category;
      if (typeof categoryValue === 'string') {
        counts[categoryValue] = (counts[categoryValue] ?? 0) + 1;
      }
    }

    return RESSORT_OPTIONS.filter((opt) => (counts[opt.value] ?? 0) > 0).map((opt) => ({
      value: opt.value,
      label: HELPER_AREA_LABELS[opt.value][locale],
      count: counts[opt.value] ?? 0,
    }));
  }, [jobs, locale]);

  const filteredJobs = useMemo((): JobWithQuota[] => {
    if (!Array.isArray(jobs)) return [];
    return jobs.filter((job) => {
      const searchLower = searchTerm.toLowerCase();
      const title = String(job.title).toLowerCase();
      const description = String(job.description).toLowerCase();
      const matchesSearch = title.includes(searchLower) || description.includes(searchLower);

      const jobCategory = job.category;
      const matchesRessort = selectedRessorts.size === 0 || selectedRessorts.has(jobCategory);

      return matchesSearch && matchesRessort;
    });
  }, [jobs, searchTerm, selectedRessorts]);

  // Sort jobs by start date, putting full jobs at the bottom
  const sortedJobs = useMemo((): JobWithQuota[] => {
    return [...filteredJobs].sort((a, b) => {
      const aIsFull = typeof a.availableQuota === 'number' && a.availableQuota <= 0;
      const bIsFull = typeof b.availableQuota === 'number' && b.availableQuota <= 0;

      if (aIsFull !== bIsFull) {
        return aIsFull ? 1 : -1;
      }

      const startA = new Date(a.dateRange.startDate).getTime();
      const startB = new Date(b.dateRange.startDate).getTime();
      return startA - startB;
    });
  }, [filteredJobs]);

  // A job with a minimum duration asks for the helper's own days within its window.
  const selectedJob = jobs?.find((job) => job.id === selectedJobId);
  const selectedJobPeriod =
    selectedJob === undefined ? undefined : getJobSelectableDays(selectedJob);

  const renderSearch = (): React.ReactElement => (
    <div className="relative flex h-8 w-8 shrink-0 items-center justify-end">
      {isSearchOpen ? (
        <div className="animate-in fade-in slide-in-from-right-2 absolute top-0 right-0 z-10 duration-200">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            autoFocus
            type="text"
            placeholder={searchPlaceholderText[locale]}
            className="w-48 rounded-full border border-gray-200 bg-gray-50 py-1.5 pr-8 pl-9 text-xs shadow-sm transition-all focus:w-64 focus:border-green-500 focus:bg-white focus:ring-2 focus:ring-green-500/20 focus:outline-none"
            value={searchTerm}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
              }
            }}
            onChange={(event) => setSearchTerm(event.target.value)}
            onBlur={(event) => {
              const relatedTarget = event.relatedTarget as HTMLElement | null;
              if (relatedTarget?.closest('.clear-search-button')) {
                return;
              }
              if (searchTerm === '') {
                setIsSearchOpen(false);
              }
            }}
          />
          {searchTerm !== '' && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
              }}
              className="clear-search-button absolute top-1/2 right-2.5 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-600 focus:outline-none"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          title={searchTitleText[locale]}
        >
          <Search className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  const renderFilters = (): React.ReactElement => (
    <div className="flex flex-wrap gap-2">
      {availableRessorts.map((ressort: { value: string; label: string; count: number }) => {
        const isActive = selectedRessorts.has(ressort.value);
        return (
          <button
            key={ressort.value}
            type="button"
            onClick={() => {
              const newSet = new Set(selectedRessorts);
              if (isActive) {
                newSet.delete(ressort.value);
              } else {
                newSet.add(ressort.value);
              }
              setSelectedRessorts(newSet);
            }}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95',
              isActive
                ? 'bg-green-600 text-white shadow-sm hover:bg-green-700'
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-gray-700',
            )}
          >
            <span>{ressort.label}</span>
            <span
              className={cn(
                'flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px]',
                isActive ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-400',
              )}
            >
              {ressort.count}
            </span>
          </button>
        );
      })}
    </div>
  );

  if (renderMode === 'sidebar') {
    return (
      <div className="@container mb-4 w-full">
        <div className="mb-4 flex flex-col gap-4 @lg:flex-row @lg:items-center @lg:justify-between">
          <label className="font-body mb-0 block text-sm font-bold text-gray-900">
            {label}
            {Boolean(required) && <Required />}
          </label>
          <div className="flex items-center justify-end">{renderSearch()}</div>
        </div>
        <div className="mb-6">{renderFilters()}</div>
      </div>
    );
  }

  return (
    <div className="@container mb-4 w-full">
      <div className="flex flex-col gap-4">
        <div className="mb-6">
          <div className="mb-4 flex flex-col gap-4 @lg:flex-row @lg:items-center @lg:justify-between">
            <label className="font-body block text-sm font-bold text-gray-900">
              {label}
              {Boolean(required) && <Required />}
            </label>
            <div className="flex items-center justify-end">{renderSearch()}</div>
          </div>
          {renderFilters()}
        </div>
        {isLoading && (
          <div className="text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{loadingJobsMessage[locale]}</span>
          </div>
        )}
        <Controller
          control={control}
          name={name}
          rules={{ required: required === true ? requiredFieldMessage[locale] : false }}
          render={({ field: { onChange, value }, fieldState: { error } }) => (
            <div className="@container flex flex-col gap-4">
              <div className={cn('grid grid-cols-1 gap-4 @xl:grid-cols-2')}>
                {sortedJobs.length > 0 ? (
                  sortedJobs.map((job: JobWithQuota) => {
                    const isSelected = value === job.id;
                    const quota = job.availableQuota;
                    const isFull = typeof quota === 'number' && quota <= 0;
                    const isDisabled = isFull && !isSelected;
                    const hasError = !!error;

                    return (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => {
                          if (!isDisabled) {
                            // days picked for another job do not fit this one
                            if (value !== job.id) setValue(periodFieldName, '');
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (onChange as (val: any) => void)(job.id);
                          }
                        }}
                        disabled={isDisabled}
                        className={cn(
                          'relative flex flex-col rounded-lg border-2 p-4 text-left transition-all duration-200 focus:ring-2 focus:ring-offset-2 focus:outline-none',
                          {
                            'cursor-pointer': !isDisabled,
                            'cursor-not-allowed border-gray-200 bg-gray-50 opacity-50 grayscale':
                              isDisabled,
                            'border-green-600 bg-green-50 ring-green-600': isSelected && !hasError,
                            'border-red-500 bg-red-50 ring-red-600': isSelected && hasError,
                            'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50 focus:ring-green-600':
                              !isSelected && !hasError && !isDisabled,
                            'border-red-200 bg-white hover:border-red-300 focus:ring-red-500':
                              !isSelected && hasError && !isDisabled,
                          },
                        )}
                      >
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <span className="font-heading text-sm leading-tight font-bold wrap-break-word hyphens-auto text-gray-900">
                            {job.title}
                          </span>
                        </div>
                        <div
                          className={cn(
                            'mb-4 text-xs text-gray-500',
                            isSelected ? 'line-clamp-none' : 'line-clamp-2',
                          )}
                        >
                          {job.description}
                        </div>

                        {typeof job.prerequisites === 'string' &&
                          job.prerequisites.trim() !== '' && (
                            <div className="border-tint-line bg-tint mb-4 flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-snug text-green-800">
                              <BadgeCheck
                                className="mt-px h-4 w-4 shrink-0 text-green-600"
                                aria-hidden="true"
                              />
                              <span>
                                <span className="sr-only">{prerequisitesLabel[locale]}: </span>
                                {job.prerequisites}
                              </span>
                            </div>
                          )}

                        <div className="mt-auto flex items-center justify-between text-[10px] font-medium tracking-tight uppercase">
                          <span className="text-gray-400">
                            {new Date(job.dateRange.startDate).toLocaleDateString(locale)}
                            {' - '}
                            {new Date(job.dateRange.endDate).toLocaleDateString(locale)}
                            {typeof job.minDays === 'number' &&
                              ` · ${minimumDurationPrefix[locale]} ${formatDayCount(job.minDays, locale)}`}
                          </span>
                          {typeof job.availableQuota === 'number' && (
                            <span
                              className={cn(
                                job.availableQuota > 0 ? 'text-green-600' : 'text-red-600',
                              )}
                            >
                              {`${job.availableQuota} ${
                                job.availableQuota === 1
                                  ? spotsLeftSuffixSingular[locale]
                                  : spotsLeftSuffixPlural[locale]
                              }`}
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <div
                            className={cn(
                              'absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full text-white shadow-sm',
                              {
                                'bg-green-600': !hasError,
                                'bg-red-600': hasError,
                              },
                            )}
                          >
                            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </div>
                        )}
                      </button>
                    );
                  })
                ) : (
                  <div className="col-span-full flex flex-col items-center justify-center py-12 text-center">
                    <div className="mb-4 rounded-full bg-gray-50 p-6 text-gray-400">
                      <Search className="mx-auto h-12 w-12 text-gray-400" />
                    </div>
                    <h3 className="font-heading mb-1 text-lg font-bold text-gray-900">
                      {noJobsFoundText[locale]}
                    </h3>
                    <p className="max-w-[280px] text-sm text-gray-500">
                      {noJobsFoundDescriptionText[locale]}
                    </p>
                  </div>
                )}
              </div>
              {error && <p className="mt-1 text-xs text-red-600">{error.message}</p>}
            </div>
          )}
        />
        {selectedJob !== undefined && selectedJobPeriod !== undefined && (
          <div className="mt-4 border-t border-gray-100 pt-6">
            <DateSlotSelection
              key={selectedJob.id}
              blockType="dateSlotSelection"
              control={control}
              name={periodFieldName}
              label={`${periodLabelText[locale]} (${String(selectedJob.title)})`}
              required
              startDate={selectedJobPeriod.firstDay}
              endDate={selectedJobPeriod.lastDay}
              minDays={selectedJobPeriod.minDays}
              maxRanges={1}
            />
          </div>
        )}
      </div>
    </div>
  );
};
