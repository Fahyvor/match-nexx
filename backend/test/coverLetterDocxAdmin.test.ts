import { describe, it, expect } from "bun:test";
import mammoth from "mammoth";
import { AIService } from "../src/services/AIService";
import { coverLetterController } from "../src/controllers/coverLetterController";
import {
  buildCoverLetterDocx,
  buildCvDocx,
} from "../src/utils/docxGenerator";
import {
  CV_PAYMENT_AMOUNT,
  FREE_CV_DOWNLOAD_LIMIT,
  COVER_LETTER_MONTHLY_AMOUNT,
  FREE_COVER_LETTER_DOWNLOAD_LIMIT,
  DOCX_PAYMENT_AMOUNT,
  hasActiveCoverLetterPlan,
} from "../src/controllers/paymentController";
import adminRoutes from "../src/routes/admin";
import { createToken } from "../src/utils/jwt";
import { Elysia } from "elysia";

describe("AI-Powered Cover Letters (Job & Student Scholarship)", () => {
  it("generates a tailored Job Seeker cover letter", async () => {
    const result = await AIService.generateCoverLetter({
      category: "job",
      applicantName: "Chidi Okafor",
      recipientName: "Hiring Manager",
      organization: "Paystack",
      targetRoleOrProgram: "Senior Frontend Engineer",
      skills: ["React", "TypeScript", "Next.js"],
      experienceSummary: "5 years building high-throughput checkout UIs",
      contextInput: "Seeking an engineer experienced in React performance optimization.",
    });

    expect(result.subjectLine).toContain("Senior Frontend Engineer");
    expect(result.content).toContain("Chidi Okafor");
    expect(result.content).toContain("Paystack");
    expect(result.content.length).toBeGreaterThan(200);
  });

  it("generates a tailored Student Scholarship cover letter", async () => {
    const result = await AIService.generateCoverLetter({
      category: "scholarship",
      applicantName: "Amina Bello",
      recipientName: "Scholarship Selection Committee",
      organization: "University of Oxford",
      targetRoleOrProgram: "Rhodes Scholarship - MSc Computer Science",
      academicBackground: "B.Sc. Computer Science, First Class Honours (4.82/5.00)",
      researchInterests: "Fairness in Medical AI Diagnostics",
      keyAchievements: "Led campus AI research club and published 2 papers",
      contextInput: "Passionate about deploying accessible diagnostic tools across West Africa.",
    });

    expect(result.subjectLine).toContain("Rhodes Scholarship");
    expect(result.content).toContain("Amina Bello");
    expect(result.content).toContain("University of Oxford");
    expect(result.content).toContain("Fairness in Medical AI Diagnostics");
  });

  it("validates required target fields in coverLetterController.generate and improve", async () => {
    const invalidGen = await coverLetterController.generate({
      category: "scholarship",
      applicantName: "Test Student",
      organization: "",
      targetRoleOrProgram: "",
    });
    expect(invalidGen.success).toBe(false);

    const validGen = await coverLetterController.generate({
      category: "job",
      applicantName: "Tunde Ade",
      organization: "Moniepoint",
      targetRoleOrProgram: "Backend Engineer",
      contextInput: "Build resilient Node/Postgres payment services.",
    });
    expect(validGen.success).toBe(true);
    expect(validGen.data?.content).toContain("Moniepoint");

    const invalidImprove = await coverLetterController.improve({
      category: "job",
      currentContent: "   ",
    });
    expect(invalidImprove.success).toBe(false);

    const validImprove = await coverLetterController.improve({
      category: "scholarship",
      currentContent: "Dear Committee,\n\nI want this scholarship to study physics.\n\nSincerely,\nAda",
      instruction: "Make it more persuasive",
    });
    expect(validImprove.success).toBe(true);
    expect(validImprove.data).toContain("Dear Committee");
  });
});

describe("Editable .DOCX Export Generator", () => {
  it("builds a valid Word (.docx) cover letter that parses cleanly in mammoth", async () => {
    const buf = buildCoverLetterDocx({
      category: "scholarship",
      senderName: "Ngozi Eze",
      senderEmail: "ngozi@example.com",
      senderPhone: "+234 800 555 0199",
      senderAddress: "Abuja, Nigeria",
      recipientName: "Chevening Secretariat",
      organization: "UK Foreign & Commonwealth Office",
      subjectLine: "Application for Chevening Scholarship 2027",
      content:
        "Dear Chevening Secretariat,\n\nI am honored to apply for the Chevening Scholarship.\n\nSincerely,\nNgozi Eze",
    });

    // Standard ZIP signature: 'PK'
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);

    const extracted = await mammoth.extractRawText({ buffer: buf });
    expect(extracted.value).toContain("NGOZI EZE");
    expect(extracted.value).toContain("Application for Chevening Scholarship 2027");
    expect(extracted.value).toContain("Chevening Secretariat");
  });

  it("builds valid Word (.docx) CVs for both Industry ATS and Academic templates", async () => {
    const industryBuf = buildCvDocx({
      templateType: "professional",
      personalInfo: {
        firstName: "Samuel",
        lastName: "Kalu",
        position: "DevOps Engineer",
        email: "samuel@example.com",
        phone: "+234 802 111 2233",
      },
      professionalSummary: "Cloud engineer with 5+ years managing Kubernetes clusters.",
      skills: ["Kubernetes", "Terraform", "AWS"],
      experiences: [
        {
          company: "CloudScale",
          role: "Senior DevOps Engineer",
          startDate: "2022-01",
          isCurrent: true,
          description: "• Automated CI/CD pipelines reducing deploy time by 45%.",
        },
      ],
      educations: [
        {
          institution: "University of Nigeria",
          degree: "B.Eng.",
          department: "Electronic Engineering",
          startDate: "2015",
          endDate: "2020",
        },
      ],
    });

    expect(industryBuf[0]).toBe(0x50);
    expect(industryBuf[1]).toBe(0x4b);

    const extractedIndustry = await mammoth.extractRawText({ buffer: industryBuf });
    expect(extractedIndustry.value).toContain("SAMUEL KALU");
    expect(extractedIndustry.value).toContain("Kubernetes");
    expect(extractedIndustry.value).toContain("CloudScale");

    const academicBuf = buildCvDocx({
      templateType: "academic",
      personalInfo: {
        firstName: "Grace",
        lastName: "Ojo",
        position: "Prospective PhD Researcher",
      },
      academicProfile: "Physics graduate specializing in solar cell materials.",
      researchInterests: ["Photovoltaics", "Nanomaterials"],
      skillCategories: [
        { category: "Laboratory Skills", items: ["Spectroscopy", "XRD"] },
      ],
      researchExperiences: [
        {
          title: "Perovskite Stability Study",
          institution: "UI Ibadan",
          year: "2024",
          objective: "Measure thermal stability.",
          responsibilities: ["Prepared thin films", "Analyzed absorption spectra"],
        },
      ],
      careerObjective: "Pursue doctoral research in clean energy.",
    });

    const extractedAcademic = await mammoth.extractRawText({ buffer: academicBuf });
    expect(extractedAcademic.value).toContain("GRACE OJO");
    expect(extractedAcademic.value).toContain("Perovskite Stability Study");
    expect(extractedAcademic.value).toContain("Spectroscopy");
  });
});

describe("Pricing Tiers & Entitlement Logic", () => {
  it("enforces exact pricing rules (1 free CL then ₦1,000/mo, ₦5,000 .docx, 2 free CV then ₦2,000)", () => {
    expect(FREE_COVER_LETTER_DOWNLOAD_LIMIT).toBe(1);
    expect(COVER_LETTER_MONTHLY_AMOUNT).toBe(1000);
    expect(DOCX_PAYMENT_AMOUNT).toBe(5000);
    expect(FREE_CV_DOWNLOAD_LIMIT).toBe(2);
    expect(CV_PAYMENT_AMOUNT).toBe(2000);
  });

  it("correctly evaluates active vs expired monthly cover letter subscriptions", () => {
    const futureDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

    expect(hasActiveCoverLetterPlan(null)).toBe(false);
    expect(hasActiveCoverLetterPlan({ coverLetterPaidUntil: null })).toBe(false);
    expect(hasActiveCoverLetterPlan({ coverLetterPaidUntil: pastDate })).toBe(false);
    expect(hasActiveCoverLetterPlan({ coverLetterPaidUntil: futureDate })).toBe(true);
  });
});

describe("Admin Route Access Guards", () => {
  const testApp = new Elysia().group("/api", (app) => app.use(adminRoutes));

  it("rejects unauthenticated requests to protected admin routes with 401", async () => {
    const statsRes = await testApp.handle(
      new Request("http://localhost/api/admin/stats")
    );
    expect(statsRes.status).toBe(401);

    const analyticsRes = await testApp.handle(
      new Request("http://localhost/api/admin/analytics/downloads")
    );
    expect(analyticsRes.status).toBe(401);

    const usersRes = await testApp.handle(
      new Request("http://localhost/api/admin/users")
    );
    expect(usersRes.status).toBe(401);
  });

  it("rejects non-admin roles with 403", async () => {
    const applicantToken = createToken("user-1", "applicant@example.com", "applicant");

    const analyticsRes = await testApp.handle(
      new Request("http://localhost/api/admin/analytics/downloads", {
        headers: { Authorization: `Bearer ${applicantToken}` },
      })
    );
    expect(analyticsRes.status).toBe(403);
  });
});
