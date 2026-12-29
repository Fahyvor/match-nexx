import { db } from "../db/db";
import { applicants, experiences, educations, skills, projects, cvs, users } from "../db/schema";
import { eq } from "drizzle-orm";
import { AIService } from "../services/AIService";
import { extractTextFromFile } from "../utils/fileTextExtractor";
import { buildCvDocx, type CvDocxInput } from "../utils/docxGenerator";
import { DOCX_PAYMENT_AMOUNT, recordDownloadEvent } from "./paymentController";

interface ExperienceInput {
  company: string;
  role: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  description?: string;
}

interface EducationInput {
  institution: string;
  degree?: string;
  department?: string;
  startDate?: string;
  endDate?: string;
}

interface ProjectInput {
  name: string;
  description?: string;
  technologies?: string[];
  link?: string;
}

interface LinksInput {
  portfolio?: string;
  linkedIn?: string;
  github?: string;
  twitter?: string;
  facebook?: string;
}

interface PersonalInfoInput {
  phone: string;
  position?: string;
  firstName?: string;
  lastName?: string;
  address?: string;
}

export interface ReferenceEntry {
  name: string;
  position?: string;
  company?: string;
  email?: string;
  phone?: string;
  relationship?: string;
}

interface CreateCVBody {
  personalInfo: PersonalInfoInput;
  skills: string[];
  educations?: EducationInput[];
  experiences?: ExperienceInput[];
  projects?: ProjectInput[];
  references?: ReferenceEntry[];
  links?: LinksInput;
  professionalSummary?: string;
}

export const cvController = {
  create: async (userId: string, body: CreateCVBody) => {
    try {
      const {
        personalInfo,
        skills: skillNames,
        educations: educationInput,
        experiences: experienceInput,
        projects: projectInput,
        references: referenceInput,
        links,
        professionalSummary: customSummary,
      } = body;

      if (!personalInfo || !personalInfo.phone) {
        return { success: false, message: "Phone number is required." };
      }

      if (!skillNames || !Array.isArray(skillNames) || skillNames.length === 0) {
        return { success: false, message: "At least one skill is required." };
      }

      let applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      if (!applicant) {
        const created = await db
          .insert(applicants)
          .values({
            userId: userId,
          })
          .returning();
        applicant = created[0];
      }


      const existingCv = await db.query.cvs.findFirst({
        where: eq(cvs.applicantId, applicant.id),
      });

      const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
      if (!user) {
        return { success: false, message: "User not found." };
      }

      const trimmedFirstName = personalInfo.firstName?.trim();
      const trimmedLastName = personalInfo.lastName?.trim();

      if (trimmedFirstName || trimmedLastName || personalInfo.address) {
        const userUpdates: Record<string, unknown> = {};
        if (trimmedFirstName) userUpdates.firstName = trimmedFirstName;
        if (trimmedLastName) userUpdates.lastName = trimmedLastName;
        if (personalInfo.address) {
          const parts = personalInfo.address.split(",").map((s) => s.trim());
          if (parts.length >= 2) {
            userUpdates.state = parts[0];
            userUpdates.country = parts[1];
          } else if (parts.length === 1 && parts[0]) {
            userUpdates.state = parts[0];
          }
        }
        await db.update(users).set(userUpdates).where(eq(users.id, userId));
      }

      await db
        .update(applicants)
        .set({
          phone: personalInfo.phone,
          headline: personalInfo.position || applicant.headline,
          location: personalInfo.address || applicant.location,
          portfolio: links?.portfolio || applicant.portfolio,
          github: links?.github || applicant.github,
          linkedin: links?.linkedIn || applicant.linkedin,
          twitter: links?.twitter || applicant.twitter,
          facebook: links?.facebook || applicant.facebook,
          updatedAt: new Date(),
        })
        .where(eq(applicants.id, applicant.id));

      // Replace experiences
      if (Array.isArray(experienceInput)) {
        await db.delete(experiences).where(eq(experiences.applicantId, applicant.id));
        if (experienceInput.length > 0) {
          await db.insert(experiences).values(
            experienceInput.map((exp) => ({
              applicantId: applicant.id,
              company: exp.company,
              role: exp.role,
              startDate: exp.startDate,
              endDate: exp.isCurrent ? undefined : exp.endDate,
              description: exp.description || "",
            }))
          );
        }
      }

      if (Array.isArray(educationInput)) {
        await db.delete(educations).where(eq(educations.applicantId, applicant.id));
        if (educationInput.length > 0) {
          await db.insert(educations).values(
            educationInput.map((edu) => ({
              applicantId: applicant.id,
              school: edu.institution,
              degree: edu.degree,
              field: edu.department,
              startYear: edu.startDate,
              endYear: edu.endDate,
            }))
          );
        }
      }

      await db.delete(skills).where(eq(skills.applicantId, applicant.id));
      if (skillNames.length > 0) {
        await db.insert(skills).values(
          skillNames.map((name) => ({ applicantId: applicant.id, name }))
        );
      }

      if (Array.isArray(projectInput)) {
        await db.delete(projects).where(eq(projects.applicantId, applicant.id));
        if (projectInput.length > 0) {
          await db.insert(projects).values(
            projectInput.map((proj) => ({
              applicantId: applicant.id,
              name: proj.name,
              description: proj.description || "",
              technologies: proj.technologies || [],
              link: proj.link || "",
            }))
          );
        }
      }

      let professionalSummary = customSummary;
      if (!professionalSummary) {
        const updatedUser = await db.query.users.findFirst({ where: eq(users.id, userId) });
        const fullName = updatedUser ? `${updatedUser.firstName} ${updatedUser.lastName}`.trim() : `${user.firstName} ${user.lastName}`.trim();
        professionalSummary = await AIService.generateProfessionalSummary({
          fullName,
          experience: experienceInput || [],
          skills: skillNames,
          education: educationInput || [],
          role: personalInfo.position,
        });
      }

      const referencesData = Array.isArray(referenceInput) ? referenceInput : [];

      if (existingCv) {
        await db
          .update(cvs)
          .set({
            professionalSummary,
            references: referencesData,
            updatedAt: new Date(),
          })
          .where(eq(cvs.id, existingCv.id));
      } else {
        await db.insert(cvs).values({
          applicantId: applicant.id,
          professionalSummary,
          references: referencesData,
        });
      }

      const fullCv = await db.query.applicants.findFirst({
        where: eq(applicants.id, applicant.id),
        with: {
          user: true,
          experiences: true,
          educations: true,
          skills: true,
          projects: true,
          cv: true,
        },
      });

      return {
        success: true,
        message: existingCv ? "CV updated successfully" : "CV created successfully",
        data: fullCv,
      };
    } catch (e) {
      console.error("cvController.create error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  getByUserId: async (userId: string) => {
    try {
      let applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
        with: {
          user: true,
          experiences: true,
          educations: true,
          skills: true,
          projects: true,
          cv: true,
        },
      });

      if (!applicant) {
        const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
        if (!user) {
          return { success: false, message: "Applicant profile not found." };
        }
        const created = await db.insert(applicants).values({ userId }).returning();
        applicant = {
          ...created[0],
          user,
          experiences: [],
          educations: [],
          skills: [],
          projects: [],
          cv: null,
        } as unknown as typeof applicant;
      }

      return { success: true, data: applicant };
    } catch (e) {
      console.error("cvController.getByUserId error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  generateSummary: async (userId: string, body: CreateCVBody) => {
    try {
      const applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });


      const { personalInfo, skills: skillNames, educations: educationInput, experiences: experienceInput } = body;
      const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
      const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : "Candidate";

      const summary = await AIService.generateProfessionalSummary({
        fullName,
        experience: experienceInput || [],
        skills: skillNames || [],
        education: educationInput || [],
        role: personalInfo?.position,
      });
      console.log("Summary:", summary)
      return { success: true, summary };
    } catch (e) {
      console.error("cvController.generateSummary error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to generate summary",
      };
    }
  },

  parseCV: async (file: File) => {
    try {
      if (!file) {
        return { success: false, message: "No CV file provided." };
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const rawText = await extractTextFromFile(buffer, file.name || "", file.type || "");

      if (!rawText || rawText.trim().length < 20) {
        return {
          success: false,
          message: "Could not extract readable text from the document. Please ensure it is a valid PDF, Word (DOCX), or text file.",
        };
      }

      const parsedData = await AIService.extractCVData(rawText);

      return {
        success: true,
        message: "CV parsed successfully!",
        data: parsedData,
      };
    } catch (e: unknown) {
      console.error("cvController.parseCV error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to parse CV",
      };
    }
  },

  improveExperience: async (body: {
    role?: string;
    company?: string;
    description: string;
  }) => {
    try {
      if (!body.description || !body.description.trim()) {
        return {
          success: false,
          message: "Please enter your responsibilities or draft notes to improve.",
        };
      }

      const improved = await AIService.improveExperience(body);

      return {
        success: true,
        data: improved,
        message: "Work experience achievements enhanced for ATS!",
      };
    } catch (e: unknown) {
      console.error("cvController.improveExperience error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to improve work experience",
      };
    }
  },

  exportDocx: async (userId: string, body: CvDocxInput): Promise<Response> => {
    try {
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

      const templateCategory =
        body.templateType === "academic" ? "academic" : "professional";
      const buffer = buildCvDocx(body);

      await recordDownloadEvent({
        userId,
        applicantId: applicant.id,
        documentType: "cv",
        format: "docx",
        category: templateCategory,
        isFree: false,
        accessTier: "docx_paid",
      });

      const first = body.personalInfo?.firstName || "";
      const last = body.personalInfo?.lastName || "resume";
      const slug = `${first}-${last}`.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "resume";
      const filename = `${slug}-${templateCategory === "academic" ? "Academic" : "Industry"}-CV.docx`;

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    } catch (e: unknown) {
      console.error("cvController.exportDocx error:", e);
      return new Response(
        JSON.stringify({
          success: false,
          message:
            e instanceof Error ? e.message : "Failed to generate CV .docx file",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  },
};