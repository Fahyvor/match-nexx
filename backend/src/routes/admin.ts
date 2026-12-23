import { Elysia, t } from "elysia";
import { mkdir, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { authMiddleware } from "../middlewares/auth";
import { emailService } from "../utils/email";

const announcementRoutes = new Elysia({ prefix: "/announcements" })
  .use(authMiddleware(["admin"]))
  .post(
    "/holiday",
    async ({ body, set }) => {
      let tempBannerPath: string | undefined;

      try {
        if (body.banner) {
          const uploadDir = path.join(tmpdir(), "match-nexx-banners");
          await mkdir(uploadDir, { recursive: true });
          tempBannerPath = path.join(uploadDir, `${crypto.randomUUID()}.jpg`);
          await Bun.write(tempBannerPath, body.banner);
        }

        const result = await emailService.sendAnnouncementEmail({
          email: body.email,
          firstName: body.firstName,
          subject: body.subject,
          heading: body.heading,
          message: body.message,
          buttonText: body.buttonText,
          buttonUrl: body.buttonUrl,
          bannerPath: tempBannerPath,
        });

        set.status = 200;
        return result;
      } finally {
        if (tempBannerPath) {
          await unlink(tempBannerPath).catch(() => {});
        }
      }
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        firstName: t.Optional(t.String()),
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