import { renderRegionReportPdf } from '@/features/billing/services/render-region-report';
import type { RegionReport } from '@/features/payload-cms/payload-cms/region-report/region-report';

/**
 * The regional registration report as a file, shared by the weekly mail and the download in the
 * admin panel, like `weekly-report-document`.
 */

/** Renders the report and names the file the way the weekly mail attaches it. */
export async function buildRegionReportAttachment(
  report: RegionReport,
): Promise<{ filename: string; content: Buffer }> {
  return {
    filename: `anmeldestand-regionen-${report.generatedAt.toISOString().slice(0, 10)}.pdf`,
    content: await renderRegionReportPdf(report),
  };
}
