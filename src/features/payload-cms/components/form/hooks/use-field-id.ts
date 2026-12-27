import { createContext, useContext } from 'react';

/** What the ids of a form's fields start with, where a page may hold two forms. */
export const FieldIdPrefixContext = createContext('');

/** The id of a field: its name, told apart from a field of the same name in another form. */
export const useFieldId = (name: string): string => `${useContext(FieldIdPrefixContext)}${name}`;
