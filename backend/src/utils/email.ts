import nodemailer from "nodemailer";
import path from "node:path";
import fs from "node:fs";
import { db } from "../db/db";
import { resolveEmailBanner } from "./emailBanners";

/**
 * Email Service Module - Handles all email sending functionality
 *
 * This module is modular and supports:
 * - Individual emails
 * - Bulk announcements
 * - Holiday/seasonal messages
 * - Password reset emails
 *
 * Features:
 * - Configurable SMTP connection
 * - Batch processing with rate limiting
 * - HTML and text email templates
 * - Error handling and retry logic
 */

// ==================== CONFIGURATION ====================

function stripQuotes(value: string): string {
  return value.replace(/^"|"$/g, "").trim();
}

const SMTP_HOST = stripQuotes(process.env.SMTP_HOST || "smtp.gmail.com");
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_USER = stripQuotes(process.env.SMTP_USER || "");
const SMTP_PASSWORD = stripQuotes(process.env.SMTP_PASSWORD || "");
const EMAIL_FROM = process.env.EMAIL_FROM || SMTP_USER;
// const CONTACT_EMAIL = stripQuotes(process.env.CONTACT_EMAIL || "admin@match-nexx.com");

export const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_PORT === 465,
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASSWORD,
  },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

// ==================== TYPES ====================

export type EmailOptions = {
  email: string;
  firstName?: string;
  subject: string;
  message: string;
  heading?: string;
  buttonText?: string;
  buttonUrl?: string;
  bannerPath?: string;
};

export type BulkEmailOptions = Omit<EmailOptions, "email">;

// ==================== SERVICE FUNCTIONS ====================

/**
 * Send Individual Email - Send a single email to one recipient
 */
export async function sendIndividualEmail({
  email,
  subject,
  body,
}: {
  email: string;
  subject: string;
  body: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: `${subject} | MatchNexx`,
      html: body,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send individual email",
    };
  }
}

/**
 * Send Announcement Email - Send formatted announcement emails to users
 */
export async function sendAnnouncementEmail({
  email,
  firstName,
  subject,
  message,
  heading,
  buttonText,
  buttonUrl,
  bannerPath,
}: EmailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const safeName = escapeHtml(firstName || "there");
    const safeHeading = escapeHtml(heading || subject);
    const safeMessage = escapeHtml(message);

    let safeButton = "";
    if (buttonText && buttonUrl) {
      const parsedUrl = new URL(buttonUrl);
      if (!["https:", "http:"].includes(parsedUrl.protocol)) {
        throw new Error("Invalid announcement button URL");
      }

      safeButton = `
        <div style="text-align:center;margin:28px 0;">
          <a
            href="${escapeHtml(parsedUrl.toString())}"
            style="background:#d1a966;color:#050b1b;padding:14px 34px;border-radius:6px;text-decoration:none;font-weight:700;font-size:15px;display:inline-block;"
          >
            ${escapeHtml(buttonText)}
          </a>
        </div>`;
    }

    const resolvedBannerPath = bannerPath || "";
    const hasBanner = Boolean(resolvedBannerPath) && fs.existsSync(resolvedBannerPath);
    const bannerCid = "match-nexx-holiday-banner";

    const headerHtml = hasBanner
      ? `<img
            src="cid:${bannerCid}"
            alt="${escapeHtml(heading || subject)}"
            style="display:block;width:100%;height:auto;border:0;"
          />`
      : `<div style="background:#050b1b;padding:26px 24px;text-align:center;border-bottom:1px solid #deba75;">
           <strong style="font-size:20px;letter-spacing:5px;color:#deba75;font-family:Arial,sans-serif;">MATCH.NEXX</strong>
         </div>`;

    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: `${subject} | MatchNexx`,
      ...(hasBanner
        ? {
            attachments: [
              {
                filename: path.basename(resolvedBannerPath),
                path: resolvedBannerPath,
                cid: bannerCid,
              },
            ],
          }
        : {}),
      html: `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;background:#050b1b;color:#d7dde7;border-radius:12px;overflow:hidden;">
          ${headerHtml}
          <div style="padding:32px 28px 30px;">
            <h2 style="margin:0 0 20px;color:#deba75;font-size:24px;line-height:1.3;font-weight:700;">${safeHeading}</h2>
            <p style="margin:0 0 18px;color:#d7dde7;font-size:15px;line-height:1.7;">Hi ${safeName},</p>
            <p style="margin:0 0 20px;color:#d7dde7;font-size:15px;line-height:1.75;white-space:pre-line;">${safeMessage}</p>
            ${safeButton}
            <p style="margin:26px 0 0;color:#bac2d0;font-size:15px;line-height:1.7;">
              Best regards,<br />
              <strong style="color:#f2ebdb;">The MatchNexx Team</strong><br />
              <a href="https://www.match-nexx.com" style="color:#deba75;text-decoration:none;">www.match-nexx.com</a>
            </p>
          </div>
        </div>
      `,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send announcement email",
    };
  }
}

/**
 * Send Bulk Announcement - Send announcement emails to all users with batching
 */
export async function sendBulkAnnouncement({
  subject,
  message,
  heading,
  buttonText,
  buttonUrl,
  bannerPath,
}: BulkEmailOptions): Promise<{ success: boolean; total: number; sent: number; failed: number; error?: string }> {
  try {
    const recipients = await db.query.users.findMany({
      where: (u, { and, isNotNull, ne }) =>
        and(isNotNull(u.email), ne(u.email, "")),
    });

    if (recipients.length === 0) {
      return { success: true, total: 0, sent: 0, failed: 0 };
    }

    const batchSize = 10;
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < recipients.length; i += batchSize) {
      const batch = recipients.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map((user) =>
          sendAnnouncementEmail({
            email: user.email,
            firstName: user.firstName ?? undefined,
            subject,
            message,
            heading,
            buttonText,
            buttonUrl,
            bannerPath,
          })
        )
      );
      for (const res of results) {
        if (res.success) sent++;
        else failed++;
      }
    }

    return { success: true, total: recipients.length, sent, failed };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send bulk announcements",
      total: 0,
      sent: 0,
      failed: 0,
    };
  }
}

/**
 * Send Holiday Announcement - Special holiday/seasonal announcements with banner support
 */
export async function sendHolidayAnnouncement({
  subject,
  message,
  heading,
  buttonText,
  buttonUrl,
  bannerPath,
}: BulkEmailOptions): Promise<{ success: boolean; total: number; sent: number; failed: number }> {
  const resolvedBannerPath =
    bannerPath === undefined
      ? resolveEmailBanner("christmas")
      : bannerPath === "none"
        ? undefined
        : bannerPath;

  return await sendBulkAnnouncement({
    subject,
    message,
    heading,
    buttonText,
    buttonUrl,
    bannerPath: resolvedBannerPath,
  });
}

/**
 * Send Password Reset Email - Sent when user requests password reset
 */
export async function sendPasswordResetEmail({
  email,
  firstName,
  resetUrl,
}: {
  email: string;
  firstName?: string;
  resetUrl: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: email,
      subject: "Reset your MatchNexx password",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#f4ebd9;padding:28px 24px;">
          <h1 style="margin-top:0;margin-bottom:20px;color:#0a0a0c;font-weight:700;">Reset Your Password</h1>
          <p style="margin:0; line-height:1.6;">Hi ${escapeHtml(firstName || "there")},</p>
          <p style="margin:0 0 14px;line-height:1.6;">We received a request to reset your MatchNexx password.</p>
          <p style="margin:0 0 14px;line-height:1.6;">Click the button below to create a new password.</p>
          <a href="${resetUrl}" style="display:inline-block;padding:14px 24px;background:#06b6d4;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;margin:30px 0;">Reset Password</a>
          <hr style="margin:30px 0;border:none;border-top:1px solid #eeeeee" />
          <p style="margin:0 0 14px;line-height:1.6;color:#0a0a0c;">This link will expire in <strong>30 minutes</strong>.</p>
          <p style="margin:0;line-height:1.6;color:#555;">If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      `,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send password reset email",
    };
  }
}

/**
 * Send Contact Form Email - Sent when contact form is submitted
 */
export async function sendContactEmail({
  name,
  email: recipientEmail,
  subject,
  message,
}: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const info = await transporter.sendMail({
      from: EMAIL_FROM,
      to: recipientEmail,
      replyTo: name.includes("@") ? name : undefined,
      subject: `MatchNexx Contact ${subject}`,
      text: `New MatchNexx Contact Form Submission\n\nName: ${name}\nEmail: ${recipientEmail}\nSubject: ${subject}\n\nMessage:\n${message}\n--------------------------------This message was submitted through the MatchNexx contact form.`,
      html: `
        <div style="max-width:650px;margin:auto;background:#ffffff;padding:30px;border-radius:10px;border:1px solid #eeeeee;box-shadow:0 2px 4px rgba(0,0,0,0.1)">
          <h2 style="margin-top:0;margin-bottom:24px;">New Contact Form Submission</h2>
          <div style="margin-bottom:20px;"><strong>Name:</strong><p style="margin:5px 0;white-space:pre-wrap;">${escapeHtml(name)}</p></div>
          <div style="margin-bottom:20px;"><strong>Email:</strong><p style="margin:5px 0;white-space:pre-wrap;">${escapeHtml(recipientEmail)}</p></div>
          <div style="margin-bottom:20px;"><strong>Subject:</strong><p style="margin:5px 0;white-space:pre-wrap;">${escapeHtml(subject)}</p></div>
          <div style="margin-bottom:20px;"><strong>Message:</strong><p style="margin:5px 0;white-space:pre-wrap;">${escapeHtml(message)}</p></div>
          <hr style="margin:30px 0;border:none;border-top:1px solid #eeeeee" />
          <p style="font-size:12px;color:#777;margin:0;">This message was submitted through the MatchNexx contact form.</p>
        </div>
      `,
    });

    return { success: true, messageId: info.messageId };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send contact email",
    };
  }
}

/**
 * Send Newsletter - General newsletter functionality
 */
export async function sendNewsletter({
  subject,
  message,
}: BulkEmailOptions): Promise<{ success: boolean; total: number; sent: number; failed: number }> {
  return await sendBulkAnnouncement({
    subject,
    message,
    heading: "MatchNexx Newsletter",
    buttonText: "Learn More",
    buttonUrl: "https://www.match-nexx.com",
  });
}

// ==================== UTILITY FUNCTIONS ====================

/**
 * Escape HTML content to prevent XSS attacks
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Check if email is valid and format is correct
 */
function isValidEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(String(email).toLowerCase());
}

export default {
  sendIndividualEmail,
  sendAnnouncementEmail,
  sendBulkAnnouncement,
  sendHolidayAnnouncement,
  sendPasswordResetEmail,
  sendContactEmail,
  sendNewsletter,
};
