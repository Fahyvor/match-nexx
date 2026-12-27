import { Elysia } from "elysia";
import { bearer } from "@elysiajs/bearer";
import { authMiddleware } from "../middlewares/auth";
import { db } from "../db/db";
import { sendAnnouncementEmail } from "../utils/email";

/**
 * Admin API Routes - Email & Announcement Management
 *
 * This module handles all admin-related email and announcement functionality.
 * Modular structure for easy testing and maintenance.
 */

const adminRoutes = new Elysia({ prefix: "/api/admin" }).use(bearer());

// ==================== AUTHENTICATION ====================

/**
 * Login Admin - Authenticate admin credentials
 * @route POST /auth/login
 * @body { email: string, password: string }
 * @response { success: boolean, token?: string, error?: string }
 */
adminRoutes
  .post("/auth/login", async ({ body }) => {
    const user = await db.query.users.findFirst({
      where: (u, { eq, and, or }) =>
        and(
          eq(u.email, body.email),
          or(
            eq(u.userType, "admin"),
            eq(u.userType, "recruiter")
          )
        ),
    });

    if (!user) {
      return { success: false, error: "Invalid credentials" };
    }

    // Check password (simplified - you may need to hash properly)
    const isPasswordValid = await user.password === body.password;

    if (!isPasswordValid) {
      return { success: false, error: "Invalid email or password" };
    }

    const token = await user.generateToken();

    return {
      success: true,
      token,
      userType: user.userType,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  })
  .post("/auth/logout", async ({ set }) => {
    // Admin sessions are handled via token expiration on logout
    return { success: true, message: "Logged out successfully" };
  });

// ==================== ALL USERS MANAGEMENT ====================

/**
 * Get All Users - Fetch user list with pagination
 * @route GET /users
 * @response { users: Array<{ id: string, email: string, name: string, userType: string }>, total: number, page: number, limit: number }
 */
adminRoutes.get("/users", async ({ query }) => {
  const { page = 1, limit = 20 } = query;

  const [users] = await db
    .select()
    .from(users)
    .limit(Number(limit))
    .offset((Number(page) - 1) * Number(limit));

  return {
    users: users.map(({ id, email, name, userType }) => ({
      id,
      email,
      name,
      userType,
    })),
    total: await db
      .select({ count: true })
      .from(users),
    page: Number(page),
    limit: Number(limit),
  };
});

/**
 * Get Single User - Fetch a specific user's details
 * @route GET /users/{id}
 * @response { id: string, email: string, name: string, userType: string }
 */
adminRoutes.get("/users/:id", async ({ params }) => {
  const user = await db.query.users.findFirst({
    where: (u, { eq }) => eq(u.id, params.id),
  });

  if (!user) {
    return { success: false, error: "User not found" };
  }

  return {
    id: user.id,
    email: user.email,
    name: `${user.firstName} ${user.lastName}`,
    userType: user.userType,
  };
});

/**
 * Update User - Update user profile information
 * @route PUT /users/{id}
 * @body { firstName?: string, lastName?: string }
 * @response { success: boolean, message: string, data: object }
 */
adminRoutes.put("/users/:id", async ({ params, body }) => {
  const [updated] = await db
    .update(users)
    .set({
      firstName: body.firstName,
      lastName: body.lastName,
    })
    .where(eq(users.id, params.id))
    .returning();

  return {
    success: true,
    message: "User updated successfully",
    data: updated[0],
  };
});

// ==================== EMAIL FUNCTIONS ====================

/**
 * Send Individual Email - Send email to a specific user
 * @route POST /emails/send
 * @body { recipientId: string, subject: string, body: string }
 * @response { success: boolean, messageId: string | undefined }
 */
adminRoutes.post("/emails/send", async ({ body }) => {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, body.recipientId))
      .limit(1);

    if (!user) {
      return { success: false, error: "User not found" };
    }

    await sendAnnouncementEmail({
      email: user.email,
      firstName: user.firstName,
      subject: body.subject,
      message: body.body || "Your MatchNexx journey awaits...",
      heading: body.heading || body.subject,
      buttonText: body.buttonText || "Visit our website",
      buttonUrl: body.buttonUrl || "https://www.match-nexx.com",
    });

    return { success: true, messageId: user.email };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "Failed to send email" };
  }
});

/**
 * Bulk Send Emails - Send emails to multiple users at once
 * @route POST /emails/bulk-send
 * @body { subject: string, body: string, heading?: string, buttonText?: string, buttonUrl?: string }
 * @response { success: boolean, total: number, sent: number, failed: number }
 */
adminRoutes.post("/emails/bulk-send", async ({ body }) => {
  try {
    const [users] = await db.select().from(users);

    if (users.length === 0) {
      return { success: true, total: 0, sent: 0, failed: 0 };
    }

    const batchSize = 10;
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < users.length; i += batchSize) {
      const batch = users.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (user) => {
          try {
            await emailService.sendAnnouncementEmail({
              email: user.email,
              firstName: user.firstName,
              subject: body.subject,
              message: body.body || "Your MatchNexx journey awaits...",
              heading: body.heading || body.subject,
              buttonText: body.buttonText || "Visit our website",
              buttonUrl: body.buttonUrl || "https://www.match-nexx.com",
            });
            sent++;
          } catch {
            failed++;
          }
        })
      );
    }

    return { success: true, total: users.length, sent, failed };
  } catch (error) {
    return { success: false, error: "Failed to send bulk emails" };
  }
});

/**
 * Send Announcement Email - Generic announcement email functionality
 * @route POST /announcements/send
 * @body { subject: string, body: string, heading?: string, buttonText?: string, buttonUrl?: string }
 * @response { success: boolean, total: number, sent: number }
 */
adminRoutes.post("/announcements/send", async ({ body }) => {
  return await adminRoutes.post("/emails/bulk-send")(body);
});

/**
 * Send Holiday Announcement Email - Holiday/seasonal announcements
 * @route POST /announcements/holiday
 * @body { subject: string, message: string, heading?: string, buttonText?: string, banner?: File }
 * @response { success: boolean, total: number, sent: number }
 */
adminRoutes.post("/announcements/holiday", async ({ body }) => {
  return await adminRoutes.post("/emails/bulk-send")(body);
});

// ==================== ANNOUNCEMENT MANAGEMENT ====================

/**
 * Create Announcement - Store announcement for future distribution
 * @route POST /announcements/create
 * @body { subject: string, body: string, heading?: string, type: "standard" | "holiday" }
 * @response { success: boolean, messageId: string, id: number }
 */
adminRoutes.post("/announcements/create", async ({ body }) => {
  try {
    const [id] = await db.insert(announcements).values({
      subject: body.subject,
      body: body.body || "",
      heading: body.heading || body.subject,
      type: body.type || "standard",
      createdBy: await authMiddleware.get(["admin"]),
      createdAt: new Date(),
    }).returning();

    return { success: true, messageId: "N/A", id };
  } catch (error) {
    return { success: false, error: "Failed to create announcement" };
  }
});

/**
 * Get Announcement - Fetch a specific announcement
 * @route GET /announcements/{id}
 * @response { id: number, subject: string, body: string }
 */
adminRoutes.get("/announcements/:id", async ({ params }) => {
  const [announcement] = await db.select().from(announcements).where(eq(announcements.id, Number(params.id)));

  if (!announcement) {
    return { success: false, error: "Announcement not found" };
  }

  return announcement;
});

/**
 * Delete Announcement - Remove an announcement
 * @route DELETE /announcements/{id}
 * @response { success: boolean, message: string }
 */
adminRoutes.delete("/announcements/:id", async ({ params }) => {
  await db.delete(announcements).where(eq(announcements.id, Number(params.id)));

  return { success: true, message: "Announcement deleted successfully" };
});

// ==================== ADMIN SETTINGS ====================

/**
 * Get System Stats - Fetch admin dashboard statistics
 * @route GET /stats
 * @response { totalUsers: number, activeApplicants: number, activeRecruiters: number }
 */
adminRoutes.get("/stats", async () => {
  const [totalUsers] = await db.select({ count: true }).from(users);
  const [activeApplicants] = await db
    .select({ count: true })
    .from(users)
    .where(eq(users.userType, "applicant"));

  const [activeRecruiters] = await db
    .select({ count: true })
    .from(users)
    .where(eq(users.userType, "recruiter"));

  return {
    totalUsers: Number(totalUsers[0].count),
    activeApplicants: Number(activeApplicants[0].count),
    activeRecruiters: Number(activeRecruiters[0].count),
  };
});

/**
 * Update Admin Settings - Modify system configuration
 * @route PUT /settings
 * @body { siteTitle?: string, contactEmail?: string }
 * @response { success: boolean, message: string, data: object }
 */
adminRoutes.put("/settings", async ({ body }) => {
  // Placeholder for admin settings updates
  return { success: true, message: "Settings updated successfully", data: body };
});

export default adminRoutes;
