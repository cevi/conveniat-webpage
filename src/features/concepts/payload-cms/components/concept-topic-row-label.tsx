'use client';

import { useRowLabel } from '@payloadcms/ui';
import type React from 'react';

/** Names a topic in the list by the title its text starts with, or by its key while it has none. */
const ConceptTopicRowLabel: React.FC = () => {
  const { data, rowNumber } = useRowLabel<{ key?: string; markdown?: string }>();
  const title = /^##\s+(.+)$/m.exec(data.markdown ?? '')?.[1];
  return <span>{title ?? data.key ?? (rowNumber ?? 0) + 1}</span>;
};

export default ConceptTopicRowLabel;
