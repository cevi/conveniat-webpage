import {
  canManageCourseEnrolments,
  courseCollectionOf,
} from '@/features/payload-cms/payload-cms/endpoints/course-access';
import {
  describeHoefe,
  getHofDirectory,
} from '@/features/payload-cms/payload-cms/utils/hof-directory';
import { toHofIds } from '@/features/payload-cms/payload-cms/utils/hof-membership';
import prisma from '@/lib/db/prisma';
import { readFeatureFlag } from '@/lib/read-feature-flags';
import ExcelJS from 'exceljs';
import type { PayloadHandler } from 'payload';

interface PDFDocumentWithTables extends Omit<InstanceType<typeof import('pdfkit')>, 'table'> {
  table: (tableData: { title?: string; headers?: string[]; rows?: string[][] }) => void;
}
interface PDFDocumentConstructor {
  new (options?: Record<string, unknown>): PDFDocumentWithTables;
}

export const courseParticipantsExportHandler: PayloadHandler = async (request) => {
  try {
    const hasAccess = canManageCourseEnrolments(request, courseCollectionOf(request.url));
    if (!hasAccess) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { url, routeParams } = request;
    const courseId = (routeParams as { id?: string }).id;
    if (!courseId) {
      return Response.json({ error: 'Missing course ID' }, { status: 400 });
    }

    const parsedUrl = new URL(url || '', 'http://localhost');
    const format = parsedUrl.searchParams.get('format') || 'json';

    // Infer courseType from the collection path, matching the logic in course-participants-manager
    const courseType =
      typeof url === 'string' && url.includes('camp-schedule-entry') ? 'PROGRAM' : 'SHIFT';

    const enrollments = await prisma.enrollment.findMany({
      where: { courseId, courseType },
      include: {
        user: true, // Includes full Prisma User (name, uuid)
      },
    });

    const userUuids = enrollments.map((enrollment) => enrollment.userId);

    // Fetch Payload users to get extended Hitobito details (nickname, email, groups, hof, quartier, etc.)
    const payloadUsersResult = await request.payload.find({
      collection: 'users',
      where: {
        id: { in: userUuids },
      },
      limit: 1000,
      depth: 0,
    });

    const payloadUsersById = new Map(payloadUsersResult.docs.map((u) => [u.id, u]));

    const hideHofAndQuartier = await readFeatureFlag('hideHofAndQuartier');
    const hofDirectory = await getHofDirectory(request.payload);

    const participantData = enrollments.map((enrollment) => {
      const payloadUser = payloadUsersById.get(enrollment.userId);
      const { hoefe, quartiere } = describeHoefe(toHofIds(payloadUser?.hoefe), hofDirectory);
      return {
        uuid: enrollment.userId,
        fullName: payloadUser?.fullName || enrollment.user.name || 'Unbekannt',
        nickname: payloadUser?.nickname || '',
        email: payloadUser?.email || '',
        hof: hoefe.join(', '),
        quartier: quartiere.join(', '),
      };
    });

    if (format === 'json') {
      // the list in the admin panel; the email is only in the files
      const participants = participantData.map(({ uuid, fullName, nickname, hof, quartier }) => ({
        uuid,
        fullName,
        nickname,
        hof,
        quartier,
      }));
      return Response.json({ participants });
    }

    if (format === 'csv') {
      // Escape a CSV field value: wrap in double-quotes, doubling any embedded double-quotes
      const escapeCsvValue = (value: string): string => `"${value.replaceAll('"', '""')}"`;

      let header = ['FullName', 'Nickname', 'Email'].join(';');
      if (!hideHofAndQuartier) {
        header += ';Hof;Quartier';
      }

      const escapeRow = (p: (typeof participantData)[number]): string => {
        return hideHofAndQuartier
          ? [escapeCsvValue(p.fullName), escapeCsvValue(p.nickname), escapeCsvValue(p.email)].join(
              ';',
            )
          : [
              escapeCsvValue(p.fullName),
              escapeCsvValue(p.nickname),
              escapeCsvValue(p.email),
              escapeCsvValue(p.hof),
              escapeCsvValue(p.quartier),
            ].join(';');
      };

      const rows = participantData.map((p) => escapeRow(p));

      const csvContent = [header, ...rows].join('\n');
      return new Response(csvContent, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="Teilnehmer_${courseId}.csv"`,
        },
      });
    }

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Teilnehmer');

      const columns = hideHofAndQuartier
        ? ['uuid', 'fullName', 'nickname', 'email']
        : ['uuid', 'fullName', 'nickname', 'email', 'hof', 'quartier'];

      worksheet.columns = columns.map((key) => ({ header: key, key }));

      for (const participant of participantData) {
        worksheet.addRow(participant);
      }

      const buffer = await workbook.xlsx.writeBuffer();

      return new Response(buffer, {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="Teilnehmer_${courseId}.xlsx"`,
        },
      });
    }

    if (format === 'pdf') {
      const PDFDocumentModule = await import('pdfkit-table');
      const PDFDocument = ((PDFDocumentModule as { default?: unknown }).default ||
        PDFDocumentModule) as PDFDocumentConstructor;

      const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
        try {
          const document_ = new PDFDocument({ margin: 30, size: 'A4' });
          const buffers: Buffer[] = [];

          document_.on('data', buffers.push.bind(buffers));
          document_.on('end', () => resolve(Buffer.concat(buffers)));
          document_.on('error', (error: Error) => reject(error));

          document_.fontSize(20).text(`Teilnehmerliste für ${courseId}`, { align: 'center' });
          document_.moveDown();

          const mapRow = (p: (typeof participantData)[number]): string[] => {
            return hideHofAndQuartier
              ? [p.fullName, p.nickname, p.email]
              : [p.fullName, p.nickname, p.email, p.hof, p.quartier];
          };

          const rows = participantData.map((p) => mapRow(p));

          if (rows.length > 0) {
            document_.table({
              title: 'Teilnehmer',
              headers: hideHofAndQuartier
                ? ['Name', 'Ceviname', 'Email']
                : ['Name', 'Ceviname', 'Email', 'Hof', 'Quartier'],
              rows: rows,
            });
          } else {
            document_.fontSize(12).text('Keine Teilnehmer angemeldet.');
          }

          document_.end();
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });

      return new Response(new Uint8Array(pdfBuffer), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="Teilnehmer_${courseId}.pdf"`,
        },
      });
    }

    return Response.json({ error: 'Unsupported format' }, { status: 400 });
  } catch (error) {
    request.payload.logger.error({ err: error }, 'Failed to export participants');
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
};
