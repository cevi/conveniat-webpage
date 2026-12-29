export interface PublishingStatusType {
  [locale: string]: {
    published: boolean;
    pendingChanges: boolean;
    /** Published, but German has changed since. Only for collections that ask for the hint. */
    outdated?: boolean;
  };
}
