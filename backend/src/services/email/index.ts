import { Elysia } from "elysia";
import { bearer } from "@elysiajs/bearer";
import emailService, { transporter, type BulkEmailOptions } from "../../utils/email";

/**
 * Email Service Module - Centralized email handling service
 * 
 * Provides modular, reusable functions for sending emails:
 * - Individual emails to single recipients
 * - Bulk announcements to all users
 * - Holiday/seasonal messages with banner support
 * - Password reset emails
 * - Contact form submissions
 * - Newsletters
 */

const emailServiceRoutes = new Elysia({ prefix: "/api/email" }).use(bearer());

// ==================== EMAIL TYPES ====================

export type SendEmailRequest = {
  email: string;
  firstName?: string;
  subject: string;
  message: string;
  heading?: string;
  buttonText?: string;
  buttonUrl?: string;
};

export type BulkEmailRequest = Omit<SendEmailRequest, "email">;

export type EmailResult = {
  success: boolean;
  messageId?: string;
  error?: string;
};

export type BulkEmailResult = {
  success: boolean;
  total: number;
  sent: number;
  failed: number;
};

/**
 * Individual Send Email - Send email to a single user
 */
emailServiceRoutes.post("/send", async ({ body, set }) => {
  try {
    const request = body as unknown as SendEmailRequest;
    
    if (!request.email || !request.subject) {
      return { success: false, error: "Missing required fields" };
    }

    const result = await emailService.sendAnnouncementEmail({
      email: request.email,
      subject: request.subject,
      message: request.message,
      firstName: request.firstName,
      heading: request.heading,
      buttonText: request.buttonText,
      buttonUrl: request.buttonUrl,
    });

    return { success: result.success, messageId: result.messageId, error: result.error };
  } catch (error) {
    return { success: false, error: "Failed to send email" };
  }
});

/**
 * Bulk Send Email - Send email to all users with batch processing
 */
emailServiceRoutes.post("/bulk-send", async ({ body, set }) => {
  try {
    const request = body as unknown as BulkEmailRequest;
    
    if (!request.subject || !request.message) {
      return { success: false, error: "Missing required fields" };
    }

    const result = await emailService.sendBulkAnnouncement(request);

    return { success: result.success, total: result.total, sent: result.sent, failed: result.failed };
  } catch (error) {
    return { success: false, error: "Failed to send bulk emails" };
  }
});

/**
 * Holiday Announcement Email - Send holiday-themed emails with banner support
 */
emailServiceRoutes.post(
  "/holiday-announcement",
  async ({ body }) => {
    try {
      const result = await emailService.sendHolidayAnnouncement(
        body as BulkEmailOptions
      );
      return { success: result.success, total: result.total, sent: result.sent, failed: result.failed };
    } catch {
      return { success: false, error: "Failed to send holiday announcement" };
    }
  }
);

/**
 * Newsletter Send - Send general newsletter emails
 */
emailServiceRoutes.post("/newsletter", async ({ body }) => {
  try {
    const result = await emailService.sendNewsletter(
      body as BulkEmailOptions
    );
    return { success: result.success, total: result.total, sent: result.sent, failed: result.failed };
  } catch {
    return { success: false, error: "Failed to send newsletter" };
  }
});

/**
 * Password Reset Email - Send password reset instructions
 */
emailServiceRoutes.post("/password-reset", async ({ body }) => {
  try {
    const result = await emailService.sendPasswordResetEmail(
      body as { email: string; firstName?: string; resetUrl: string }
    );
    return { success: result.success, messageId: result.messageId, error: result.error };
  } catch {
    return { success: false, error: "Failed to send password reset" };
  }
});

/**
 * Verify SMTP Connection - Check email server status
 */
emailServiceRoutes.post("/verify", async ({ set }) => {
  try {
    await transporter.verify();
    console.log("Email server verified successfully");
    return { success: true, status: "ready", message: "SMTP connection verified" };
  } catch (error) {
    set.status = 500;
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to verify SMTP connection",
    };
  }
});

export default emailServiceRoutes;
