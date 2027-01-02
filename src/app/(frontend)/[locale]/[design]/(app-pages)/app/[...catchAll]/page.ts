import { DesignCodes } from '@/utils/design-codes';
import { notFound } from 'next/navigation';

/**
 * Every address below `/app/` that no other page matches. Without a page here Next.js shows its
 * own 404 page, which has neither the app's menu nor a way back.
 *
 * It calls `notFound()` without waiting for anything, so the prerendered shell is stored with
 * 404, and that is the status every such address is answered with.
 */
const UnknownAppPage = (): never => notFound();

export default UnknownAppPage;

/**
 * Both designs, where the other pages of the app prerender only the app's: a shell that waits
 * for its design never reaches `notFound()` and is stored with 200. The locales come from the
 * layout.
 */
export const generateStaticParams = (): { design: DesignCodes }[] => [
  { design: DesignCodes.APP_DESIGN },
  { design: DesignCodes.WEB_DESIGN },
];
