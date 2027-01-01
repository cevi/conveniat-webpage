/** The start page of the app, which needs no login. */
const APP_HOME = '/app/dashboard';

/** A file, most pages of the app and the entrypoint itself ask for the login again. */
const ASKS_FOR_LOGIN = /^\/(api|app|entrypoint)(?=[/?#]|$)/;

/**
 * Where somebody goes on who cannot log in.
 *
 * @param returnPath the page that asked for the login
 * @returns that page if it is one of the website, otherwise the start page of the app
 */
export const pageWithoutLogin = (returnPath: string | undefined): string =>
  returnPath === undefined || ASKS_FOR_LOGIN.test(returnPath) ? APP_HOME : returnPath;
