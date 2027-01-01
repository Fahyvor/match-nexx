import { Elysia, t } from "elysia";
import { eq, desc, sql, and, or, ilike, gte } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { authMiddleware } from "../middlewares/auth";
import { db } from "../db/db";
import {
  users,
  jobs,
  applications,
  cvs,
  coverLetters,
  downloadLogs,
  transactions,
  announcements,
  applicants,
} from "../db/schema";
import { verifyPassword } from "../modules/auth";
import { createToken } from "../utils/jwt";
import {
  sendAnnouncementEmail,
  sendBulkAnnouncement,
  sendHolidayAnnouncement,
} from "../utils/email";
import { resolveEmailBanner } from "../utils/emailBanners";

/**
 * Admin API Routes
 * Handles Admin Auth, Users Management, Download & Revenue Monitoring, and Announcements.
 * Mounted inside `/api` in `index.ts`, so prefix is `/admin` -> `/api/admin/*`.
 */
const adminRoutes = new Elysia({ prefix: "/admin" });

// ==================== AUTHENTICATION ====================

adminRoutes.post(
  "/auth/login",
  async ({ body, set }) => {
    const user = await db.query.users.findFirst({
      where: eq(users.email, body.email),
    });

    if (!user || user.role !== "admin") {
      set.status = 401;
      return { success: false, error: "Access restricted to administrators" };
    }

    const isPasswordValid = verifyPassword(body.password, user.password);
    if (!isPasswordValid) {
      set.status = 401;
      return { success: false, error: "Invalid email or password" };
    }

    const token = createToken(user.id, user.email, user.role);
    const safeUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
    };

    return {
      success: true,
      token,
      user: safeUser,
      data: { token, user: safeUser },
    };
  },
  {
    body: t.Object({
      email: t.String(),
      password: t.String(),
    }),
  }
);

adminRoutes.post("/auth/logout", async () => {
  return { success: true, message: "Logged out successfully" };
});

// ==================== PROTECTED ADMIN ROUTES ====================

adminRoutes.guard({}, (protectedApp) =>
  protectedApp
    .use(authMiddleware(["admin"]))

    // ==================== SYSTEM STATS ====================
    .get("/stats", async () => {
      const [
        totalUsersRes,
        applicantsRes,
        recruitersRes,
        adminsRes,
        jobsRes,
        appsRes,
        cvsRes,
        coverLettersRes,
        downloadsRes,
        revenueRes,
      ] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(users),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, "applicant")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, "recruiter")),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, "admin")),
        db.select({ count: sql<number>`count(*)::int` }).from(jobs),
        db.select({ count: sql<number>`count(*)::int` }).from(applications),
        db.select({ count: sql<number>`count(*)::int` }).from(cvs),
        db.select({ count: sql<number>`count(*)::int` }).from(coverLetters),
        db.select({ count: sql<number>`count(*)::int` }).from(downloadLogs),
        db
          .select({
            total: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
          })
          .from(transactions)
          .where(eq(transactions.status, "successful")),
      ]);

      return {
        success: true,
        totalUsers: totalUsersRes[0]?.count ?? 0,
        activeApplicants: applicantsRes[0]?.count ?? 0,
        activeRecruiters: recruitersRes[0]?.count ?? 0,
        totalAdmins: adminsRes[0]?.count ?? 0,
        totalJobs: jobsRes[0]?.count ?? 0,
        totalApplications: appsRes[0]?.count ?? 0,
        totalCvs: cvsRes[0]?.count ?? 0,
        totalCoverLetters: coverLettersRes[0]?.count ?? 0,
        totalDownloads: downloadsRes[0]?.count ?? 0,
        totalRevenueNgn: Number(revenueRes[0]?.total ?? 0),
      };
    })

    // ==================== DOWNLOAD & REVENUE ANALYTICS ====================
    .get("/analytics/downloads", async ({ query }) => {
      const days = Math.min(Math.max(Number(query.days) || 14, 1), 90);
      const sinceDate = new Date();
      sinceDate.setDate(sinceDate.getDate() - (days - 1));
      sinceDate.setHours(0, 0, 0, 0);

      const allLogs = await db
        .select({
          id: downloadLogs.id,
          userId: downloadLogs.userId,
          documentType: downloadLogs.documentType,
          format: downloadLogs.format,
          category: downloadLogs.category,
          isFree: downloadLogs.isFree,
          accessTier: downloadLogs.accessTier,
          createdAt: downloadLogs.createdAt,
          userEmail: users.email,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(downloadLogs)
        .leftJoin(users, eq(downloadLogs.userId, users.id))
        .orderBy(desc(downloadLogs.createdAt));

      const allCoverLetters = await db
        .select({ category: coverLetters.category })
        .from(coverLetters);

      const allTransactions = await db
        .select({
          id: transactions.id,
          userId: transactions.userId,
          type: transactions.type,
          status: transactions.status,
          amount: transactions.amount,
          currency: transactions.currency,
          paidAt: transactions.paidAt,
          createdAt: transactions.createdAt,
          userEmail: users.email,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(transactions)
        .leftJoin(users, eq(transactions.userId, users.id))
        .orderBy(desc(transactions.createdAt));

      const activeSubsRes = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(applicants)
        .where(gte(applicants.coverLetterPaidUntil, new Date()));

      const totalDownloads = allLogs.length;

      // Primary 4 download channels to compare which download performs better
      const channelSeeds = [
        { key: "cv_pdf", label: "CV PDF", documentType: "cv", format: "pdf" },
        { key: "cv_docx", label: "CV .DOCX", documentType: "cv", format: "docx" },
        {
          key: "cover_letter_pdf",
          label: "Cover Letter PDF",
          documentType: "cover_letter",
          format: "pdf",
        },
        {
          key: "cover_letter_docx",
          label: "Cover Letter .DOCX",
          documentType: "cover_letter",
          format: "docx",
        },
      ];

      const comparisonChannels = channelSeeds
        .map((ch) => {
          const matching = allLogs.filter(
            (l) => l.documentType === ch.documentType && l.format === ch.format
          );
          const count = matching.length;
          const freeCount = matching.filter((l) => l.isFree).length;
          const paidCount = count - freeCount;
          const sharePercent =
            totalDownloads > 0
              ? Number(((count / totalDownloads) * 100).toFixed(1))
              : 0;
          return {
            ...ch,
            count,
            freeCount,
            paidCount,
            sharePercent,
          };
        })
        .sort((a, b) => b.count - a.count);

      const topPerforming =
        comparisonChannels[0] && comparisonChannels[0].count > 0
          ? comparisonChannels[0]
          : null;

      const cvTotal = allLogs.filter((l) => l.documentType === "cv").length;
      const coverLetterTotal = allLogs.filter(
        (l) => l.documentType === "cover_letter"
      ).length;
      const pdfTotal = allLogs.filter((l) => l.format === "pdf").length;
      const docxTotal = allLogs.filter((l) => l.format === "docx").length;
      const freeTotal = allLogs.filter((l) => l.isFree).length;
      const paidTotal = totalDownloads - freeTotal;

      // CV Template breakdown
      const cvTemplates = [
        {
          key: "professional",
          label: "Template 01: Industry / ATS CV",
          count: allLogs.filter(
            (l) => l.documentType === "cv" && l.category === "professional"
          ).length,
        },
        {
          key: "academic",
          label: "Template 02: Academic & Research CV",
          count: allLogs.filter(
            (l) => l.documentType === "cv" && l.category === "academic"
          ).length,
        },
      ];

      // Cover Letter Category breakdown (Job vs Student Scholarship)
      const coverLetterCategories = [
        {
          key: "job",
          label: "Job Application Cover Letters",
          createdCount: allCoverLetters.filter((c) => c.category === "job").length,
          downloadCount: allLogs.filter(
            (l) => l.documentType === "cover_letter" && l.category === "job"
          ).length,
          pdfCount: allLogs.filter(
            (l) =>
              l.documentType === "cover_letter" &&
              l.category === "job" &&
              l.format === "pdf"
          ).length,
          docxCount: allLogs.filter(
            (l) =>
              l.documentType === "cover_letter" &&
              l.category === "job" &&
              l.format === "docx"
          ).length,
        },
        {
          key: "scholarship",
          label: "Student Scholarship Cover Letters",
          createdCount: allCoverLetters.filter((c) => c.category === "scholarship")
            .length,
          downloadCount: allLogs.filter(
            (l) =>
              l.documentType === "cover_letter" && l.category === "scholarship"
          ).length,
          pdfCount: allLogs.filter(
            (l) =>
              l.documentType === "cover_letter" &&
              l.category === "scholarship" &&
              l.format === "pdf"
          ).length,
          docxCount: allLogs.filter(
            (l) =>
              l.documentType === "cover_letter" &&
              l.category === "scholarship" &&
              l.format === "docx"
          ).length,
        },
      ];

      // Revenue breakdown by product type
      const successfulTx = allTransactions.filter((t) => t.status === "successful");
      const pendingTx = allTransactions.filter((t) => t.status === "pending");

      const productSpecs = [
        { key: "cv_builder", label: "CV Unlock (₦2,000)" },
        { key: "cover_letter_monthly", label: "Cover Letter Plan (₦1,000/mo)" },
        { key: "docx_unlock", label: "Editable .DOCX Export (₦5,000)" },
        { key: "recruiter_subscription", label: "Recruiter Subscriptions" },
      ];

      const revenueProducts = productSpecs.map((spec) => {
        const matching = successfulTx.filter((t) => t.type === spec.key);
        const revenueNgn = matching.reduce(
          (sum, t) => sum + Number(t.amount || 0),
          0
        );
        return {
          ...spec,
          count: matching.length,
          revenueNgn,
        };
      });

      const totalRevenueNgn = successfulTx.reduce(
        (sum, t) => sum + Number(t.amount || 0),
        0
      );

      // Daily trend over last `days`
      const trendMap = new Map<
        string,
        {
          date: string;
          cvPdf: number;
          cvDocx: number;
          coverLetterPdf: number;
          coverLetterDocx: number;
          total: number;
        }
      >();

      for (let i = 0; i < days; i++) {
        const d = new Date(sinceDate);
        d.setDate(sinceDate.getDate() + i);
        const iso = d.toISOString().slice(0, 10);
        trendMap.set(iso, {
          date: iso,
          cvPdf: 0,
          cvDocx: 0,
          coverLetterPdf: 0,
          coverLetterDocx: 0,
          total: 0,
        });
      }

      for (const log of allLogs) {
        if (!log.createdAt) continue;
        const iso = new Date(log.createdAt).toISOString().slice(0, 10);
        const bucket = trendMap.get(iso);
        if (!bucket) continue;
        bucket.total++;
        if (log.documentType === "cv" && log.format === "pdf") bucket.cvPdf++;
        else if (log.documentType === "cv" && log.format === "docx")
          bucket.cvDocx++;
        else if (log.documentType === "cover_letter" && log.format === "pdf")
          bucket.coverLetterPdf++;
        else if (log.documentType === "cover_letter" && log.format === "docx")
          bucket.coverLetterDocx++;
      }

      return {
        success: true,
        summary: {
          totalDownloads,
          cvTotal,
          coverLetterTotal,
          pdfTotal,
          docxTotal,
          freeTotal,
          paidTotal,
          activeCoverLetterSubscriptions: activeSubsRes[0]?.count ?? 0,
          totalCoverLettersCreated: allCoverLetters.length,
          topPerforming,
        },
        comparisonChannels,
        cvTemplates,
        coverLetterCategories,
        revenueSummary: {
          totalRevenueNgn,
          successfulTransactions: successfulTx.length,
          pendingTransactions: pendingTx.length,
          products: revenueProducts,
        },
        dailyTrend: Array.from(trendMap.values()),
        recentDownloads: allLogs.slice(0, 25).map((l) => ({
          id: l.id,
          userName:
            `${l.userFirstName || ""} ${l.userLastName || ""}`.trim() ||
            "Unknown User",
          userEmail: l.userEmail || "—",
          documentType: l.documentType,
          format: l.format,
          category: l.category,
          isFree: l.isFree,
          accessTier: l.accessTier,
          createdAt: l.createdAt,
        })),
        recentTransactions: allTransactions.slice(0, 20).map((t) => ({
          id: t.id,
          userName:
            `${t.userFirstName || ""} ${t.userLastName || ""}`.trim() ||
            "Unknown User",
          userEmail: t.userEmail || "—",
          type: t.type,
          status: t.status,
          amount: Number(t.amount || 0),
          currency: t.currency,
          paidAt: t.paidAt,
          createdAt: t.createdAt,
        })),
      };
    })

    // ==================== USERS MANAGEMENT ====================
    .get("/users", async ({ query }) => {
      const page = Math.max(Number(query.page) || 1, 1);
      const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
      const search = (query.search || "").trim();
      const roleFilter = (query.role || "").trim();

      const conditions = [];
      if (roleFilter && roleFilter !== "all") {
        conditions.push(eq(users.role, roleFilter));
      }
      if (search) {
        const pattern = `%${search}%`;
        conditions.push(
          or(
            ilike(users.email, pattern),
            ilike(users.firstName, pattern),
            ilike(users.lastName, pattern)
          )
        );
      }

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      const [rows, countRes] = await Promise.all([
        db
          .select({
            id: users.id,
            email: users.email,
            firstName: users.firstName,
            lastName: users.lastName,
            role: users.role,
            state: users.state,
            country: users.country,
            years_of_experience: users.years_of_experience,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(whereClause)
          .orderBy(desc(users.createdAt))
          .limit(limit)
          .offset((page - 1) * limit),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(whereClause),
      ]);

      const total = countRes[0]?.count ?? 0;

      return {
        success: true,
        users: rows.map((u) => ({
          ...u,
          name: `${u.firstName} ${u.lastName}`.trim(),
          userType: u.role,
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    })

    .get("/users/:id", async ({ params, set }) => {
      const user = await db.query.users.findFirst({
        where: eq(users.id, params.id),
      });

      if (!user) {
        set.status = 404;
        return { success: false, error: "User not found" };
      }

      return {
        success: true,
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        name: `${user.firstName} ${user.lastName}`.trim(),
        role: user.role,
        userType: user.role,
        state: user.state,
        country: user.country,
        years_of_experience: user.years_of_experience,
        createdAt: user.createdAt,
      };
    })

    .put(
      "/users/:id",
      async ({ params, body, set }) => {
        const updateFields: Partial<typeof users.$inferInsert> = {
          updatedAt: new Date(),
        };
        if (body.firstName !== undefined) updateFields.firstName = body.firstName.trim();
        if (body.lastName !== undefined) updateFields.lastName = body.lastName.trim();
        if (body.role !== undefined) updateFields.role = body.role;
        if (body.state !== undefined) updateFields.state = body.state;
        if (body.country !== undefined) updateFields.country = body.country;

        const [updated] = await db
          .update(users)
          .set(updateFields)
          .where(eq(users.id, params.id))
          .returning();

        if (!updated) {
          set.status = 404;
          return { success: false, error: "User not found" };
        }

        return {
          success: true,
          message: "User updated successfully",
          data: {
            id: updated.id,
            email: updated.email,
            firstName: updated.firstName,
            lastName: updated.lastName,
            role: updated.role,
          },
        };
      },
      {
        body: t.Partial(
          t.Object({
            firstName: t.String(),
            lastName: t.String(),
            role: t.Union([
              t.Literal("applicant"),
              t.Literal("recruiter"),
              t.Literal("admin"),
            ]),
            state: t.String(),
            country: t.String(),
          })
        ),
      }
    )

    .delete("/users/:id", async ({ params, user, set }) => {
      if (params.id === user.sub) {
        set.status = 400;
        return { success: false, error: "You cannot delete your own admin account." };
      }

      const [deleted] = await db
        .delete(users)
        .where(eq(users.id, params.id))
        .returning({ id: users.id });

      if (!deleted) {
        set.status = 404;
        return { success: false, error: "User not found" };
      }

      return { success: true, message: "User deleted successfully" };
    })

    // ==================== EMAIL & ANNOUNCEMENTS ====================
    .post(
      "/emails/send",
      async ({ body, set }) => {
        try {
          let targetEmail = body.email?.trim();
          let firstName = body.firstName || "there";

          if (body.recipientId) {
            const targetUser = await db.query.users.findFirst({
              where: eq(users.id, body.recipientId),
            });
            if (!targetUser) {
              set.status = 404;
              return { success: false, error: "Recipient user not found" };
            }
            targetEmail = targetUser.email;
            firstName = targetUser.firstName;
          }

          if (!targetEmail) {
            set.status = 400;
            return { success: false, error: "Recipient email or user ID is required" };
          }

          const messageContent = body.message || body.body || "";
          if (!body.subject?.trim() || !messageContent.trim()) {
            set.status = 400;
            return { success: false, error: "Subject and message body are required" };
          }

          const result = await sendAnnouncementEmail({
            email: targetEmail,
            firstName,
            subject: body.subject.trim(),
            message: messageContent,
            heading: body.heading || body.subject,
            buttonText: body.buttonText || "Visit MatchNexx",
            buttonUrl: body.buttonUrl || "https://www.match-nexx.com",
            bannerPath: resolveEmailBanner(body.banner),
          });

          if (!result.success) {
            set.status = 500;
            return { success: false, error: result.error || "Failed to send email" };
          }

          return { success: true, messageId: result.messageId, email: targetEmail };
        } catch (error) {
          set.status = 500;
          return {
            success: false,
            error: error instanceof Error ? error.message : "Failed to send email",
          };
        }
      },
      {
        body: t.Object({
          recipientId: t.Optional(t.String()),
          email: t.Optional(t.String()),
          firstName: t.Optional(t.String()),
          subject: t.String(),
          body: t.Optional(t.String()),
          message: t.Optional(t.String()),
          heading: t.Optional(t.String()),
          buttonText: t.Optional(t.String()),
          buttonUrl: t.Optional(t.String()),
          banner: t.Optional(t.String()),
        }),
      }
    )

    .post(
      "/emails/bulk-send",
      async ({ body, user, set }) => {
        const messageText = body.message || body.body || "";
        if (!body.subject?.trim() || !messageText.trim()) {
          set.status = 400;
          return { success: false, error: "Subject and message are required" };
        }

        const result = await sendBulkAnnouncement({
          subject: body.subject.trim(),
          message: messageText,
          heading: body.heading || body.subject,
          buttonText: body.buttonText || undefined,
          buttonUrl: body.buttonUrl || undefined,
          bannerPath: resolveEmailBanner(body.banner),
        });

        await db
          .insert(announcements)
          .values({
            subject: body.subject.trim(),
            heading: body.heading || body.subject,
            body: messageText,
            type: "standard",
            buttonText: body.buttonText || null,
            buttonUrl: body.buttonUrl || null,
            sentCount: result.sent,
            failedCount: result.failed,
            createdBy: user.sub,
          })
          .catch(() => {});

        return result;
      },
      {
        body: t.Object({
          subject: t.String(),
          message: t.Optional(t.String()),
          body: t.Optional(t.String()),
          heading: t.Optional(t.String()),
          buttonText: t.Optional(t.String()),
          buttonUrl: t.Optional(t.String()),
          banner: t.Optional(t.String()),
        }),
      }
    )

    .post(
      "/emails/holiday-announcement",
      async ({ body, user, set }) => {
        const messageText = body.message || body.body || "";
        if (!body.subject?.trim() || !messageText.trim()) {
          set.status = 400;
          return { success: false, error: "Subject and message are required" };
        }

        const result = await sendHolidayAnnouncement({
          subject: body.subject.trim(),
          message: messageText,
          heading: body.heading || body.subject,
          buttonText: body.buttonText || undefined,
          buttonUrl: body.buttonUrl || undefined,
          bannerPath:
            body.banner === undefined
              ? undefined
              : (resolveEmailBanner(body.banner) ?? ""),
        });

        await db
          .insert(announcements)
          .values({
            subject: body.subject.trim(),
            heading: body.heading || body.subject,
            body: messageText,
            type: "holiday",
            buttonText: body.buttonText || null,
            buttonUrl: body.buttonUrl || null,
            sentCount: result.sent,
            failedCount: result.failed,
            createdBy: user.sub,
          })
          .catch(() => {});

        return result;
      },
      {
        body: t.Object({
          subject: t.String(),
          message: t.Optional(t.String()),
          body: t.Optional(t.String()),
          heading: t.Optional(t.String()),
          buttonText: t.Optional(t.String()),
          buttonUrl: t.Optional(t.String()),
          banner: t.Optional(t.String()),
        }),
      }
    )

    .post(
      "/emails/banner",
      async ({ body, set }) => {
        try {
          const file = body.banner as File | undefined;
          if (!file || typeof file === "string") {
            set.status = 400;
            return { success: false, error: "Banner image is required" };
          }

          const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
          if (!allowedTypes.includes(file.type)) {
            set.status = 400;
            return {
              success: false,
              error: "Banner must be a JPG, PNG, or WEBP image",
            };
          }

          if (file.size > 5 * 1024 * 1024) {
            set.status = 400;
            return { success: false, error: "Banner must be 5MB or smaller" };
          }

          const extension =
            file.type === "image/png"
              ? "png"
              : file.type === "image/webp"
                ? "webp"
                : "jpg";
          const filename = `${randomUUID()}.${extension}`;
          const uploadDir = path.join(process.cwd(), "public", "assets", "banners");

          await fs.promises.mkdir(uploadDir, { recursive: true });
          await fs.promises.writeFile(
            path.join(uploadDir, filename),
            Buffer.from(await file.arrayBuffer())
          );

          return {
            success: true,
            banner: `upload:${filename}`,
            url: `/assets/banners/${filename}`,
          };
        } catch (error) {
          set.status = 500;
          return {
            success: false,
            error: error instanceof Error ? error.message : "Failed to upload banner",
          };
        }
      },
      {
        body: t.Object({
          banner: t.File(),
        }),
      }
    )

    .post("/announcements/send", async ({ body, user, set }) => {
      const b = body as {
        subject?: string;
        message?: string;
        body?: string;
        heading?: string;
        buttonText?: string;
        buttonUrl?: string;
      };
      const messageText = b.message || b.body || "";
      if (!b.subject?.trim() || !messageText.trim()) {
        set.status = 400;
        return { success: false, error: "Subject and message are required" };
      }
      const result = await sendBulkAnnouncement({
        subject: b.subject.trim(),
        message: messageText,
        heading: b.heading || b.subject,
        buttonText: b.buttonText,
        buttonUrl: b.buttonUrl,
      });
      await db
        .insert(announcements)
        .values({
          subject: b.subject.trim(),
          heading: b.heading || b.subject,
          body: messageText,
          type: "standard",
          buttonText: b.buttonText || null,
          buttonUrl: b.buttonUrl || null,
          sentCount: result.sent,
          failedCount: result.failed,
          createdBy: user.sub,
        })
        .catch(() => {});
      return result;
    })

    .post("/announcements/holiday", async ({ body, user, set }) => {
      const b = body as {
        subject?: string;
        message?: string;
        body?: string;
        heading?: string;
        buttonText?: string;
        buttonUrl?: string;
      };
      const messageText = b.message || b.body || "";
      if (!b.subject?.trim() || !messageText.trim()) {
        set.status = 400;
        return { success: false, error: "Subject and message are required" };
      }
      const result = await sendHolidayAnnouncement({
        subject: b.subject.trim(),
        message: messageText,
        heading: b.heading || b.subject,
        buttonText: b.buttonText,
        buttonUrl: b.buttonUrl,
      });
      await db
        .insert(announcements)
        .values({
          subject: b.subject.trim(),
          heading: b.heading || b.subject,
          body: messageText,
          type: "holiday",
          buttonText: b.buttonText || null,
          buttonUrl: b.buttonUrl || null,
          sentCount: result.sent,
          failedCount: result.failed,
          createdBy: user.sub,
        })
        .catch(() => {});
      return result;
    })

    .get("/announcements", async () => {
      const rows = await db
        .select()
        .from(announcements)
        .orderBy(desc(announcements.createdAt))
        .limit(50);
      return { success: true, data: rows };
    })

    .post(
      "/announcements/create",
      async ({ body, user }) => {
        const [created] = await db
          .insert(announcements)
          .values({
            subject: body.subject,
            body: body.body || "",
            heading: body.heading || body.subject,
            type: body.type || "standard",
            createdBy: user.sub,
          })
          .returning();

        return { success: true, data: created };
      },
      {
        body: t.Object({
          subject: t.String(),
          body: t.Optional(t.String()),
          heading: t.Optional(t.String()),
          type: t.Optional(
            t.Union([t.Literal("standard"), t.Literal("holiday")])
          ),
        }),
      }
    )

    .delete("/announcements/:id", async ({ params }) => {
      await db
        .delete(announcements)
        .where(eq(announcements.id, params.id));
      return { success: true, message: "Announcement deleted successfully" };
    })

    .put("/settings", async ({ body }) => {
      return {
        success: true,
        message: "Settings updated successfully",
        data: body,
      };
    })
);

export default adminRoutes;
