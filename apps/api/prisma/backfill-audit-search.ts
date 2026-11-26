import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { buildAuditSearchText } from '../src/audit/audit-search';

const prisma = new PrismaClient();
const BATCH_SIZE = 500;

async function main() {
  let lastId = 0;
  let processed = 0;

  for (;;) {
    const logs = await prisma.auditLog.findMany({
      where: {
        id: { gt: lastId },
        detailsSearch: null,
      },
      select: {
        id: true,
        subject: true,
        details: true,
      },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });

    if (logs.length === 0) break;

    lastId = logs[logs.length - 1].id;
    await prisma.$transaction(
      logs.map((log) =>
        prisma.auditLog.update({
          where: { id: log.id },
          data: {
            detailsSearch: buildAuditSearchText(log.subject, log.details) ?? '',
          },
        }),
      ),
    );

    processed += logs.length;
    console.log(`Backfilled ${processed} audit logs...`);
  }

  console.log(`Done. Backfilled ${processed} audit logs.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
