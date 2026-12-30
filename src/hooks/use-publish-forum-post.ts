import { CHAT_IMAGE_MAX_BYTES, isChatImageContentType } from '@/lib/chat-images';
import { useTRPC } from '@/trpc/client';
import type { AppRouter } from '@/trpc/routers/_app';
import { prepareChatImage } from '@/utils/prepare-chat-image';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { inferProcedureInput, inferProcedureOutput } from '@trpc/server';

type CreatePostInput = inferProcedureInput<AppRouter['forum']['createForumPost']>;

/** A post to publish, with its photos as they were picked. */
export type ForumPostDraft = Omit<CreatePostInput, 'images' | 'private'> & { photos: File[] };

/**
 * Publishes a post: uploads its photos into the topic it goes to, then creates it. The same
 * `postId` again is the same post, so a failed attempt can be repeated.
 *
 * Each photo goes as the JPEG the chat sends, see `prepareChatImage`: the URL is signed for an
 * exact type and length, and the bucket refused the photos iPad Safari handed over as picked with
 * 403 every time, while the encoded copy is a blob in memory whose length is the one signed. It
 * is also a few hundred kilobytes instead of a full-size photo, and carries no location.
 */
export const usePublishForumPost = (): ((
  draft: ForumPostDraft,
) => Promise<inferProcedureOutput<AppRouter['forum']['createForumPost']>>) => {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const uploadUrl = useMutation(trpc.chat.getUploadUrl.mutationOptions());
  const create = useMutation(trpc.forum.createForumPost.mutationOptions());

  const upload = async (photo: File, chatId: string): Promise<string> => {
    const image = await prepareChatImage(photo);
    if (!isChatImageContentType(image.type) || image.size > CHAT_IMAGE_MAX_BYTES) {
      throw new Error(`Image not uploadable: ${image.type}, ${String(image.size)} bytes`);
    }
    const { url, key } = await uploadUrl.mutateAsync({
      chatId,
      contentType: image.type,
      contentLength: image.size,
    });
    const response = await fetch(url, {
      method: 'PUT',
      body: image,
      headers: { 'Content-Type': image.type },
    });
    if (!response.ok) throw new Error(`Upload to S3 failed with ${String(response.status)}`);
    return key;
  };

  return async ({ photos, ...post }) => {
    const images: string[] = [];
    for (const photo of photos) images.push(await upload(photo, post.topicId));
    const created = await create.mutateAsync({ ...post, images });
    void queryClient.invalidateQueries(trpc.forum.pathFilter());
    return created;
  };
};
