/** The part of a tRPC client error the material views read. */
export interface MaterialQueryErrorLike {
  message: string;
  data?: { code?: string | undefined; httpStatus?: number | undefined } | null | undefined;
}

export type MaterialErrorKind = 'signedOut' | 'forbidden' | 'notFound' | 'other';

/** Which message a failed query deserves. */
export const getMaterialErrorKind = (
  error: Pick<MaterialQueryErrorLike, 'data'> | null | undefined,
): MaterialErrorKind => {
  switch (error?.data?.code) {
    case 'UNAUTHORIZED': {
      return 'signedOut';
    }
    case 'FORBIDDEN': {
      return 'forbidden';
    }
    case 'NOT_FOUND': {
      return 'notFound';
    }
    default: {
      return 'other';
    }
  }
};
