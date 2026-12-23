import { Elysia, t } from "elysia";
import { and, isNotNull, ne } from "drizzle-orm";
import { mkdir, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { authMiddleware } from "../middlewares/auth";
import { emailService } from "../utils/email";
import { db } from "../db/db";

const announcementRoutes = new Elysia({ prefix: "/announcements" })
  .use(authMiddleware(["admin"]))
  .post(
    "/holiday/bulk",
    async ({ body, set }) => {
      let tempBannerPath: string | undefined;

      try {
        if (body.banner) {
          const uploadDir = path.join(tmpdir(), "match-nexx-banners");
          await mkdir(uploadDir, { recursive: true });
          tempBannerPath = path.join(uploadDir, `${crypto.randomUUID()}.jpg`);
          await Bun.write(tempBannerPath, body.banner);
        }

        const recipients = await db.query.users.findMany({
          columns: {
            email: true,
            firstName: true,
          },
          where: (u, { and, isNotNull, ne }) =>
            and(isNotNull(u.email), ne(u.email, "")),
        });

        const batchSize = 10;
        let sent = 0;
        const failed: Array<{ email: string; error: string }> = [];

        for (let i = 0; i < recipients.length; i += batchSize) {
          const batch = recipients.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            batch.map((u) =>
              emailService.sendAnnouncementEmail({
                email: u.email,
                firstName: u.firstName ?? undefined,
                subject: body.subject,
                heading: body.heading,
                message: body.message,
                buttonText: body.buttonText,
                buttonUrl: body.buttonUrl,
                bannerPath: tempBannerPath,
              })
            )
          );

          results.forEach((res, idx) => {
            if (res.status === "fulfilled") {
              sent += 1;
            } else {
              failed.push({
                email: batch[idx].email,
                error: res.reason instanceof Error ? res.reason.message : "Send failed",
              });
            }
          });
        }

        set.status = 200;
        return {
          total: recipients.length,
          sent,
          failedCount: failed.length,
          failed,
        };
      } finally {
        if (tempBannerPath) {
          await unlink(tempBannerPath).catch(() => {});
        }
      }
    },
    {
      body: t.Object({
        subject: t.String({ minLength: 1 }),
        heading: t.Optional(t.String()),
        message: t.String({ minLength: 1 }),
        buttonText: t.Optional(t.String()),
        buttonUrl: t.Optional(t.String()),
        banner: t.Optional(
          t.File({
            type: ["image/jpeg", "image/png", "image/webp"],
            maxSize: "5m",
          })
        ),
      }),
    }
  );

export default announcementRoutes;