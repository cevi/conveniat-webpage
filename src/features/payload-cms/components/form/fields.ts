import { CeviDatabaseLogin } from '@/features/payload-cms/components/form/cevi-db-login';
import { Checkbox } from '@/features/payload-cms/components/form/checkbox';
import { Country } from '@/features/payload-cms/components/form/country';
import { Date } from '@/features/payload-cms/components/form/date';
import { DateSlotSelection } from '@/features/payload-cms/components/form/date-slot-selection';
import { EarlierAnswers } from '@/features/payload-cms/components/form/earlier-answers';
import { Email } from '@/features/payload-cms/components/form/email';
import { FileUpload } from '@/features/payload-cms/components/form/file-upload';
import { HofSelection } from '@/features/payload-cms/components/form/hof-selection';
import { JobSelection } from '@/features/payload-cms/components/form/job-selection';
import { MaterialList } from '@/features/payload-cms/components/form/material-list';
import { Message } from '@/features/payload-cms/components/form/message';
import { Number } from '@/features/payload-cms/components/form/number';
import { Phone } from '@/features/payload-cms/components/form/phone';
import { Select } from '@/features/payload-cms/components/form/select';
import { Text } from '@/features/payload-cms/components/form/text';
import { TextArea } from '@/features/payload-cms/components/form/textarea';
import { VisitDaySelection } from '@/features/visit-day/components/visit-day-selection';
import type React from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const fields: Record<string, React.FC<any>> = {
  text: Text,
  email: Email,
  checkbox: Checkbox,
  country: Country,
  number: Number,
  phone: Phone,
  select: Select,
  textarea: TextArea,
  message: Message,
  date: Date,
  ceviDbLogin: CeviDatabaseLogin,
  jobSelection: JobSelection,
  hofSelection: HofSelection,
  dateSlotSelection: DateSlotSelection,
  fileUpload: FileUpload,
  materialList: MaterialList,
  earlierAnswers: EarlierAnswers,
  visitDaySelection: VisitDaySelection,
};
