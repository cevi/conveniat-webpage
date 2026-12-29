/** The component that leaves a field out when two versions are compared. */
export const noDiffComponent =
  '@/features/payload-cms/payload-cms/components/multi-lang-publishing/no-diff';

/**
 * The `admin` of a field that only keeps track of publishing. Editors see it neither in the form
 * nor when they compare two versions, where Payload shows disabled fields too.
 */
export const bookkeepingAdmin = {
  disabled: true,
  components: { Diff: noDiffComponent },
} as const;
