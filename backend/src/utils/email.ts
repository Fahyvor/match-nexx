import nodemailer from "nodemailer";
import path from "path";
// Strip surrounding quotes that dotenvx may inject (e.g. SMTP_USER="foo" -> foo)
function stripQuotes(value: string): string {
  return value.replace(/^"|"$/g, "").trim();
}

const SMTP_HOST = stripQuotes(process.env.SMTP_HOST || "smtp.gmail.com");
// Default to 465 (SSL) — more reliable than 587 on restricted networks
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_USER = stripQuotes(process.env.SMTP_USER || "");
const SMTP_PASSWORD = stripQuotes(process.env.SMTP_PASSWORD || "");

const EMAIL_FROM =
  process.env.EMAIL_FROM || SMTP_USER;

const CONTACT_EMAIL =
  stripQuotes(process.env.CONTACT_EMAIL || "elreytechnologies@gmail.com");

console.log("SMTP_HOST:", SMTP_HOST);
console.log("SMTP_PORT:", SMTP_PORT);
console.log("SMTP_USER:", SMTP_USER);
console.log("EMAIL_FROM:", EMAIL_FROM);
console.log("CONTACT_EMAIL:", CONTACT_EMAIL);

/**
 * SMTP transporter 07056830587
 *
 * Port 465 uses implicit SSL (secure: true).
 * Port 587 uses STARTTLS (secure: false).
 * Port 465 is preferred when 587 is blocked by ISP/firewall.
 */
const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: SMTP_PORT,
  secure: SMTP_PORT === 465,
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASSWORD,
  },
  // Timeout settings so errors surface quickly
  connectionTimeout: 10_000, // 10 s
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

/**
 * Verify SMTP connection when the application starts.
 */
transporter.verify((error) => {
  if (error) {
    console.error("SMTP CONNECTION ERROR:", error);
  } else {
    console.log("SMTP SERVER READY");
  }
});

export const emailService = {
  /**
   * Send contact form submission to admin.
   */
  sendContactEmail: async ({
    name,
    email,
    subject,
    message,
  }: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }) => {
    try {
      const info = await transporter.sendMail({
        from: EMAIL_FROM,

        // Where the contact message should arrive
        to: CONTACT_EMAIL,

        // Clicking Reply in your email client replies directly
        // to the person who submitted the form.
        replyTo: email,

        subject: `MatchNexx Contact ${subject}`,

        text: `
            New MatchNexx Contact Form Submission

            Name: ${name}
            Email: ${email}
            Subject: ${subject}

            Message:
            ${message}

        --------------------------------
        This message was submitted through the MatchNexx contact form.
        `.trim(),

        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="UTF-8" />
              <title>MatchNexx Contact</title>
            </head>

            <body
              style="
                margin: 0;
                padding: 0;
                background: #f5f5f5;
                font-family: Arial, sans-serif;
                line-height: 1.6;
                color: #222;
              "
            >
              <div
                style="
                  max-width: 650px;
                  margin: 40px auto;
                  background: #ffffff;
                  padding: 30px;
                  border-radius: 10px;
                  border: 1px solid #eeeeee;
                "
              >

                <h2 style="margin-top: 0; margin-bottom: 24px;">
                  New Contact Form Submission
                </h2>

                <div style="margin-bottom: 20px;">
                  <strong>Name:</strong>
                  <p style="margin: 5px 0;">
                    ${escapeHtml(name)}
                  </p>
                </div>

                <div style="margin-bottom: 20px;">
                  <strong>Email:</strong>
                  <p style="margin: 5px 0;">
                    ${escapeHtml(email)}
                  </p>
                </div>

                <div style="margin-bottom: 20px;">
                  <strong>Subject:</strong>
                  <p style="margin: 5px 0;">
                    ${escapeHtml(subject)}
                  </p>
                </div>

                <div style="margin-bottom: 20px;">
                  <strong>Message:</strong>

                  <p
                    style="
                      margin: 5px 0;
                      white-space: pre-wrap;
                    "
                  >
                    ${escapeHtml(message)}
                  </p>
                </div>

                <hr
                  style="
                    margin: 30px 0;
                    border: none;
                    border-top: 1px solid #eeeeee;
                  "
                />

                <p
                  style="
                    margin: 0;
                    font-size: 12px;
                    color: #777;
                  "
                >
                  This message was submitted through the
                  MatchNexx contact form.
                </p>

              </div>
            </body>
          </html>
        `,
      });

      console.log(
        "CONTACT EMAIL SENT:",
        info.messageId
      );

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      console.error(
        "SMTP CONTACT EMAIL ERROR:",
        error
      );

      throw new Error(
        error instanceof Error
          ? error.message
          : "Failed to send contact email"
      );
    }
  },

  /**
   * Send password reset email.
   */
  sendPasswordResetEmail: async ({
    email,
    firstName,
    resetUrl,
  }: {
    email: string;
    firstName?: string;
    resetUrl: string;
  }) => {
    try {
      const info = await transporter.sendMail({
        from: EMAIL_FROM,

        to: email,

        subject: "Reset your MatchNexx password",

        text: `
Hi ${firstName || "there"},

We received a request to reset your MatchNexx password.

Reset your password here:

${resetUrl}

This link will expire in 30 minutes.

If you did not request this password reset, you can safely ignore this email.

MatchNexx
        `.trim(),

        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="UTF-8" />
              <title>Reset your MatchNexx password</title>
            </head>

            <body
              style="
                margin: 0;
                padding: 0;
                background: #f5f5f5;
                font-family: Arial, sans-serif;
              "
            >

              <div
                style="
                  max-width: 600px;
                  margin: 40px auto;
                  background: #ffffff;
                  padding: 40px;
                  border-radius: 10px;
                  border: 1px solid #eeeeee;
                "
              >

                <h1
                  style="
                    margin-top: 0;
                    margin-bottom: 20px;
                  "
                >
                  Reset Your Password
                </h1>

                <p>
                  Hi ${escapeHtml(firstName || "there")},
                </p>

                <p>
                  We received a request to reset your
                  MatchNexx password.
                </p>

                <p>
                  Click the button below to create a new password.
                </p>

                <div style="margin: 30px 0;">

                  <a
                    href="${escapeHtml(resetUrl)}"
                    style="
                      display: inline-block;
                      padding: 14px 24px;
                      background: #06b6d4;
                      color: #ffffff;
                      text-decoration: none;
                      border-radius: 6px;
                      font-weight: bold;
                    "
                  >
                    Reset Password
                  </a>

                </div>

                <p>
                  This link will expire in
                  <strong>30 minutes</strong>.
                </p>

                <p>
                  If you did not request a password reset,
                  you can safely ignore this email.
                </p>

                <hr
                  style="
                    margin: 30px 0;
                    border: none;
                    border-top: 1px solid #eeeeee;
                  "
                />

                <p
                  style="
                    margin: 0;
                    font-size: 12px;
                    color: #777;
                  "
                >
                  MatchNexx
                </p>

              </div>

            </body>
          </html>
        `,
      });

      console.log(
        "PASSWORD RESET EMAIL SENT:",
        info.messageId
      );

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      console.error(
        "SMTP PASSWORD RESET EMAIL ERROR:",
        error
      );

      throw new Error(
        error instanceof Error
          ? error.message
          : "Failed to send password reset email"
      );
    }
  },

  sendAnnouncementEmail: async ({
    email,
    firstName,
    subject,
    message,
    heading,
    buttonText,
    buttonUrl,
    bannerPath,
  }: {
    email: string;
    firstName?: string;
    subject: string;
    message: string;
    heading?: string;
    buttonText?: string;
    buttonUrl?: string;
    bannerPath?: string;
  }) => {
    try {
      const safeName = escapeHtml(firstName || "there");
      const safeSubject = escapeHtml(subject);
      const safeHeading = escapeHtml(heading || subject);
      const safeMessage = escapeHtml(message);

      // Only allow normal web URLs for email buttons.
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
              style="
                background:#d9a75a;
                color:#040b1c;
                padding:14px 26px;
                border-radius:8px;
                text-decoration:none;
                font-weight:bold;
                display:inline-block;
              "
            >
              ${escapeHtml(buttonText)}
            </a>
          </div>
        `;
      }

      const resolvedBannerPath =
        bannerPath || path.join(process.cwd(), "public/assets/match-nexx-holiday-banner.jpg");
      const bannerCid = "matchnexx-holiday-banner";

      const info = await transporter.sendMail({
        from: EMAIL_FROM,
        to: email,
        subject: `${subject} | MatchNexx`,
        attachments: [
          {
            filename: "match-nexx-holiday-banner.jpg",
            path: resolvedBannerPath,
            cid: bannerCid,
          },
        ],
        text: `Hi ${firstName || "there"},

  ${message}

  Visit https://www.match-nexx.com

  Best regards,
  The MatchNexx Team`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;background:#040b1c;color:#f4ebd9;border-radius:12px;overflow:hidden;">
            <img
              src="cid:${bannerCid}"
              alt="Merry Christmas and Happy New Year from MatchNexx"
              style="display:block;width:100%;height:auto;border:0;"
            />

            <div style="padding:28px 24px;">
              <h2 style="margin:0 0 14px;color:#e5b869;font-weight:600;">${safeHeading}</h2>

              <p style="margin:0 0 14px;color:#f4ebd9;">Hi ${safeName},</p>

              <p style="margin:0 0 18px;line-height:1.7;white-space:pre-line;color:#d6dde8;">
                ${safeMessage}
              </p>

              ${safeButton}

              <p style="margin:24px 0 0;color:#b8c2d1;font-size:14px;">
                Best regards,<br />
                <strong style="color:#f4ebd9;">The MatchNexx Team</strong><br />
                <a href="https://www.match-nexx.com" style="color:#e5b869;text-decoration:none;">www.match-nexx.com</a>
              </p>
            </div>
          </div>
        `,
      });

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      console.error(`Announcement email failed for ${email}:`, error);
      throw error;
    }
  },

};

/**
 * Escape user-controlled content before
 * putting it into HTML.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}