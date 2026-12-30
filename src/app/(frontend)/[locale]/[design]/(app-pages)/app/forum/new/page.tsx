import { NewForumPost } from '@/features/chat/components/forum/new-forum-post';
import type React from 'react';
import { Suspense } from 'react';

/** A new post; the map hands over a place through the URL. */
const NewForumPostPage: React.FC = () => (
  <Suspense>
    <NewForumPost />
  </Suspense>
);

export default NewForumPostPage;
