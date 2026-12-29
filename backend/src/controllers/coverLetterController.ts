import { db } from "../db/db";
import { applicants, coverLetters } from "../db/schema";
import { eq, and, desc } from "drizzle-orm";
import { AIService } from "../services/AIService";
import { buildCoverLetterDocx } from "../utils/docxGenerator";
import {
  DOCX_PAYMENT_AMOUNT,
  recordDownloadEvent,
} from "./paymentController";

export interface CoverLetterPayload {
  category: "job" | "scholarship";
  title?: string;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  senderAddress?: string;
  recipientName?: string;
  recipientTitle?: string;
  organization?: string;
  targetRoleOrProgram?: string;
  contextInput?: string;
  tone?: string;
  subjectLine?: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface GenerateCoverLetterPayload {
  category: "job" | "scholarship";
  applicantName: string;
  recipientName?: string;
  recipientTitle?: string;
  organization: string;
  targetRoleOrProgram: string;
  contextInput?: string;
  tone?: string;
  skills?: string[];
  experienceSummary?: string;
  educationSummary?: string;
  academicBackground?: string;
  researchInterests?: string;
  keyAchievements?: string;
}

async function ensureApplicant(userId: string) {
  let applicant = await db.query.applicants.findFirst({
    where: eq(applicants.userId, userId),
  });
  if (!applicant) {
    const [created] = await db
      .insert(applicants)
      .values({ userId })
      .returning();
    applicant = created;
  }
  return applicant;
}

export const coverLetterController = {
  listByUser: async (userId: string) => {
    try {
      const items = await db
        .select()
        .from(coverLetters)
        .where(eq(coverLetters.userId, userId))
        .orderBy(desc(coverLetters.updatedAt));

      return { success: true, data: items };
    } catch (e) {
      console.error("coverLetterController.listByUser error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to fetch cover letters",
      };
    }
  },

  getById: async (userId: string, id: string) => {
    try {
      const item = await db.query.coverLetters.findFirst({
        where: and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)),
      });
      if (!item) {
        return { success: false, message: "Cover letter not found." };
      }
      return { success: true, data: item };
    } catch (e) {
      console.error("coverLetterController.getById error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to load cover letter",
      };
    }
  },

  create: async (userId: string, body: CoverLetterPayload) => {
    try {
      if (!body.senderName?.trim() || !body.content?.trim()) {
        return {
          success: false,
          message: "Sender name and cover letter content are required.",
        };
      }

      const applicant = await ensureApplicant(userId);
      const defaultTitle =
        body.title?.trim() ||
        [body.organization, body.targetRoleOrProgram]
          .filter(Boolean)
          .join(" – ") ||
        (body.category === "scholarship"
          ? "Scholarship Cover Letter"
          : "Job Cover Letter");

      const [created] = await db
        .insert(coverLetters)
        .values({
          applicantId: applicant.id,
          userId,
          category: body.category === "scholarship" ? "scholarship" : "job",
          title: defaultTitle,
          senderName: body.senderName.trim(),
          senderEmail: body.senderEmail?.trim() || "",
          senderPhone: body.senderPhone?.trim() || "",
          senderAddress: body.senderAddress?.trim() || "",
          recipientName: body.recipientName?.trim() || "",
          recipientTitle: body.recipientTitle?.trim() || "",
          organization: body.organization?.trim() || "",
          targetRoleOrProgram: body.targetRoleOrProgram?.trim() || "",
          contextInput: body.contextInput || "",
          tone: body.tone || "professional",
          subjectLine: body.subjectLine?.trim() || "",
          content: body.content,
          metadata: body.metadata || {},
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      return {
        success: true,
        message: "Cover letter saved successfully!",
        data: created,
      };
    } catch (e) {
      console.error("coverLetterController.create error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to save cover letter",
      };
    }
  },

  update: async (
    userId: string,
    id: string,
    body: Partial<CoverLetterPayload>
  ) => {
    try {
      const existing = await db.query.coverLetters.findFirst({
        where: and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)),
      });

      if (!existing) {
        return { success: false, message: "Cover letter not found." };
      }

      const [updated] = await db
        .update(coverLetters)
        .set({
          category:
            body.category !== undefined
              ? body.category === "scholarship"
                ? "scholarship"
                : "job"
              : existing.category,
          title: body.title !== undefined ? body.title : existing.title,
          senderName:
            body.senderName !== undefined ? body.senderName : existing.senderName,
          senderEmail:
            body.senderEmail !== undefined
              ? body.senderEmail
              : existing.senderEmail,
          senderPhone:
            body.senderPhone !== undefined
              ? body.senderPhone
              : existing.senderPhone,
          senderAddress:
            body.senderAddress !== undefined
              ? body.senderAddress
              : existing.senderAddress,
          recipientName:
            body.recipientName !== undefined
              ? body.recipientName
              : existing.recipientName,
          recipientTitle:
            body.recipientTitle !== undefined
              ? body.recipientTitle
              : existing.recipientTitle,
          organization:
            body.organization !== undefined
              ? body.organization
              : existing.organization,
          targetRoleOrProgram:
            body.targetRoleOrProgram !== undefined
              ? body.targetRoleOrProgram
              : existing.targetRoleOrProgram,
          contextInput:
            body.contextInput !== undefined
              ? body.contextInput
              : existing.contextInput,
          tone: body.tone !== undefined ? body.tone : existing.tone,
          subjectLine:
            body.subjectLine !== undefined
              ? body.subjectLine
              : existing.subjectLine,
          content: body.content !== undefined ? body.content : existing.content,
          metadata:
            body.metadata !== undefined ? body.metadata : existing.metadata,
          updatedAt: new Date(),
        })
        .where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)))
        .returning();

      return {
        success: true,
        message: "Cover letter updated!",
        data: updated,
      };
    } catch (e) {
      console.error("coverLetterController.update error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to update cover letter",
      };
    }
  },

  remove: async (userId: string, id: string) => {
    try {
      const existing = await db.query.coverLetters.findFirst({
        where: and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)),
      });

      if (!existing) {
        return { success: false, message: "Cover letter not found." };
      }

      await db
        .delete(coverLetters)
        .where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)));

      return { success: true, message: "Cover letter deleted." };
    } catch (e) {
      console.error("coverLetterController.remove error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to delete cover letter",
      };
    }
  },

  generate: async (body: GenerateCoverLetterPayload) => {
    try {
      if (!body.organization?.trim() && !body.targetRoleOrProgram?.trim()) {
        return {
          success: false,
          message:
            body.category === "scholarship"
              ? "Please provide the scholarship/program name or institution."
              : "Please provide the target job role or company name.",
        };
      }

      const generated = await AIService.generateCoverLetter({
        category: body.category === "scholarship" ? "scholarship" : "job",
        applicantName: body.applicantName || "Applicant",
        recipientName: body.recipientName,
        recipientTitle: body.recipientTitle,
        organization: body.organization || "",
        targetRoleOrProgram: body.targetRoleOrProgram || "",
        contextInput: body.contextInput,
        tone: body.tone,
        skills: body.skills,
        experienceSummary: body.experienceSummary,
        educationSummary: body.educationSummary,
        academicBackground: body.academicBackground,
        researchInterests: body.researchInterests,
        keyAchievements: body.keyAchievements,
      });

      return {
        success: true,
        message: "AI cover letter generated! You can freely edit every line.",
        data: generated,
      };
    } catch (e) {
      console.error("coverLetterController.generate error:", e);
      return {
        success: false,
        message:
          e instanceof Error ? e.message : "Failed to generate cover letter",
      };
    }
  },

  improve: async (body: {
    category: "job" | "scholarship";
    currentContent: string;
    instruction?: string;
    targetRoleOrProgram?: string;
    organization?: string;
  }) => {
    try {
      if (!body.currentContent?.trim()) {
        return {
          success: false,
          message: "Please write or generate a cover letter draft first.",
        };
      }

      const improved = await AIService.improveCoverLetter({
        category: body.category === "scholarship" ? "scholarship" : "job",
        currentContent: body.currentContent,
        instruction: body.instruction,
        targetRoleOrProgram: body.targetRoleOrProgram,
        organization: body.organization,
      });

      return {
        success: true,
        data: improved,
        message: "Cover letter refined! Feel free to customize further.",
      };
    } catch (e) {
      console.error("coverLetterController.improve error:", e);
      return {
        success: false,
        message:
          e instanceof Error ? e.message : "Failed to improve cover letter",
      };
    }
  },

  exportDocx: async (
    userId: string,
    body: CoverLetterPayload & { documentId?: string }
  ): Promise<Response> => {
    try {
      const applicant = await ensureApplicant(userId);

      if (applicant.hasPaidDocx !== true) {
        return new Response(
          JSON.stringify({
            success: false,
            requiresPayment: true,
            paymentType: "docx_unlock",
            amount: DOCX_PAYMENT_AMOUNT,
            currency: "NGN",
            message: `Unlock editable .docx downloads for ₦${DOCX_PAYMENT_AMOUNT.toLocaleString()}.`,
          }),
          {
            status: 402,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      const category =
        body.category === "scholarship" ? "scholarship" : "job";

      const buffer = buildCoverLetterDocx({
        category,
        senderName: body.senderName || "Applicant",
        senderEmail: body.senderEmail,
        senderPhone: body.senderPhone,
        senderAddress: body.senderAddress,
        recipientName: body.recipientName,
        recipientTitle: body.recipientTitle,
        organization: body.organization,
        targetRoleOrProgram: body.targetRoleOrProgram,
        subjectLine: body.subjectLine,
        content: body.content || "",
      });

      await recordDownloadEvent({
        userId,
        applicantId: applicant.id,
        documentType: "cover_letter",
        format: "docx",
        category,
        documentId: body.documentId || null,
        isFree: false,
        accessTier: "docx_paid",
      });

      const slug = (body.senderName || "Cover-Letter")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-|-$/g, "");
      const filename = `${slug}-${
        category === "scholarship" ? "Scholarship" : "Job"
      }-Cover-Letter.docx`;

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    } catch (e) {
      console.error("coverLetterController.exportDocx error:", e);
      return new Response(
        JSON.stringify({
          success: false,
          message:
            e instanceof Error ? e.message : "Failed to generate .docx file",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  },
};
