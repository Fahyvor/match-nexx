import { Elysia, t } from "elysia";
import { authMiddleware } from "../middlewares/auth";
import { coverLetterController } from "../controllers/coverLetterController";

const app = new Elysia({ prefix: "/cover-letters" })
  .use(authMiddleware(["applicant", "admin", "recruiter"]))

  .get("/", async ({ user }) => coverLetterController.listByUser(user.sub))

  .get("/:id", async ({ user, params }) =>
    coverLetterController.getById(user.sub, params.id)
  )

  .post(
    "/",
    async ({ user, body }) => coverLetterController.create(user.sub, body),
    {
      body: t.Object({
        category: t.Union([t.Literal("job"), t.Literal("scholarship")]),
        title: t.Optional(t.String()),
        senderName: t.String(),
        senderEmail: t.Optional(t.String()),
        senderPhone: t.Optional(t.String()),
        senderAddress: t.Optional(t.String()),
        recipientName: t.Optional(t.String()),
        recipientTitle: t.Optional(t.String()),
        organization: t.Optional(t.String()),
        targetRoleOrProgram: t.Optional(t.String()),
        contextInput: t.Optional(t.String()),
        tone: t.Optional(t.String()),
        subjectLine: t.Optional(t.String()),
        content: t.String(),
        metadata: t.Optional(t.Record(t.String(), t.Any())),
      }),
    }
  )

  .put(
    "/:id",
    async ({ user, params, body }) =>
      coverLetterController.update(user.sub, params.id, body),
    {
      body: t.Partial(
        t.Object({
          category: t.Union([t.Literal("job"), t.Literal("scholarship")]),
          title: t.String(),
          senderName: t.String(),
          senderEmail: t.String(),
          senderPhone: t.String(),
          senderAddress: t.String(),
          recipientName: t.String(),
          recipientTitle: t.String(),
          organization: t.String(),
          targetRoleOrProgram: t.String(),
          contextInput: t.String(),
          tone: t.String(),
          subjectLine: t.String(),
          content: t.String(),
          metadata: t.Record(t.String(), t.Any()),
        })
      ),
    }
  )

  .delete("/:id", async ({ user, params }) =>
    coverLetterController.remove(user.sub, params.id)
  )

  .post(
    "/generate",
    async ({ body }) => coverLetterController.generate(body),
    {
      body: t.Object({
        category: t.Union([t.Literal("job"), t.Literal("scholarship")]),
        applicantName: t.String(),
        recipientName: t.Optional(t.String()),
        recipientTitle: t.Optional(t.String()),
        organization: t.String(),
        targetRoleOrProgram: t.String(),
        contextInput: t.Optional(t.String()),
        tone: t.Optional(t.String()),
        skills: t.Optional(t.Array(t.String())),
        experienceSummary: t.Optional(t.String()),
        educationSummary: t.Optional(t.String()),
        academicBackground: t.Optional(t.String()),
        researchInterests: t.Optional(t.String()),
        keyAchievements: t.Optional(t.String()),
      }),
    }
  )

  .post(
    "/improve",
    async ({ body }) => coverLetterController.improve(body),
    {
      body: t.Object({
        category: t.Union([t.Literal("job"), t.Literal("scholarship")]),
        currentContent: t.String(),
        instruction: t.Optional(t.String()),
        targetRoleOrProgram: t.Optional(t.String()),
        organization: t.Optional(t.String()),
      }),
    }
  )

  .post(
    "/export-docx",
    async ({ user, body }) =>
      coverLetterController.exportDocx(user.sub, body),
    {
      body: t.Object({
        documentId: t.Optional(t.String()),
        category: t.Union([t.Literal("job"), t.Literal("scholarship")]),
        senderName: t.String(),
        senderEmail: t.Optional(t.String()),
        senderPhone: t.Optional(t.String()),
        senderAddress: t.Optional(t.String()),
        recipientName: t.Optional(t.String()),
        recipientTitle: t.Optional(t.String()),
        organization: t.Optional(t.String()),
        targetRoleOrProgram: t.Optional(t.String()),
        subjectLine: t.Optional(t.String()),
        content: t.String(),
      }),
    }
  );

export default app;
