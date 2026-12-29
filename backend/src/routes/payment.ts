import { Elysia, t } from "elysia";
import { authMiddleware } from "../middlewares/auth";
import { paymentController } from "../controllers/paymentController";

const app = new Elysia({ prefix: "/payments" })

  // =========================================================
  // RECRUITER PAYMENTS
  // =========================================================
  .group("/recruiter", (group) =>
    group
      .use(authMiddleware(["recruiter", "admin"]))

      // POST /payments/recruiter/initialize
      .post(
        "/initialize",
        async ({ user, body }) => {
          return paymentController.initializeSubscription(
            user,
            body.plan
          );
        },
        {
          body: t.Object({
            plan: t.Union([
              t.Literal("monthly"),
              t.Literal("yearly"),
            ]),
          }),
        }
      )

      // POST /payments/recruiter/activate
      .post(
        "/activate",
        async ({ user, body }) => {
          return paymentController.activateSubscriptionDirect(
            user.sub,
            body?.plan || "monthly"
          );
        },
        {
          body: t.Optional(
            t.Object({
              plan: t.Optional(
                t.Union([
                  t.Literal("monthly"),
                  t.Literal("yearly"),
                ])
              ),
            })
          ),
        }
      )

      // GET /payments/recruiter/status
      .get("/status", async ({ user }) => {
        return paymentController.getStatus(user.sub);
      })
  )

  // =========================================================
  // LEGACY RECRUITER ENDPOINTS
  // =========================================================
  .group("", (group) =>
    group
      .use(authMiddleware(["recruiter", "admin"]))

      // POST /payments/initialize
      .post(
        "/initialize",
        async ({ user, body }) => {
          return paymentController.initializeSubscription(
            user,
            body.plan
          );
        },
        {
          body: t.Object({
            plan: t.Union([
              t.Literal("monthly"),
              t.Literal("yearly"),
            ]),
          }),
        }
      )

      // GET /payments/status
      .get("/status", async ({ user }) => {
        return paymentController.getStatus(user.sub);
      })
  )

  // =========================================================
  // CV PAYMENTS
  // =========================================================
  .group("/cv", (group) =>
    group
      .use(authMiddleware(["applicant", "admin", "recruiter"]))

      // POST /payments/cv/initialize
      .post(
        "/initialize",
        async ({ user }) => {
          console.log("========== CV PAYMENT INITIALIZE ==========");
          console.log("USER ID:", user.sub);
          console.log("EMAIL:", user.email);
          console.log("ROLE:", user.role);
          console.log("===========================================");

          return paymentController.initializeCvPayment(
            user.sub,
            user.email
          );
        }
      )

      // POST /payments/cv/verify
      .post(
        "/verify",
        async ({ user, body }) => {
          return paymentController.verifyCvPayment(
            user.sub,
            body?.chargeId,
            body?.checkoutId,
            body?.productType
          );
        },
        {
          body: t.Optional(
            t.Object({
              checkoutId: t.Optional(t.String()),
              chargeId: t.Optional(t.String()),
              productType: t.Optional(
                t.Union([
                  t.Literal("cv_builder"),
                  t.Literal("cover_letter_monthly"),
                  t.Literal("docx_unlock"),
                ])
              ),
            })
          ),
        }
      )

      // GET /payments/cv/status
      .get(
        "/status",
        async ({ user }) => {
          return paymentController.getCvStatus(
            user.sub
          );
        }
      )

      // POST /payments/cv/consume-download
      // Uses one of the 2 free downloads, or confirms paid access
      .post(
        "/consume-download",
        async ({ user, body }) => {
          return paymentController.consumeCvDownload(
            user.sub,
            body?.templateType || "professional"
          );
        },
        {
          body: t.Optional(
            t.Object({
              templateType: t.Optional(
                t.Union([t.Literal("professional"), t.Literal("academic")])
              ),
            })
          ),
        }
      )
  )

  // =========================================================
  // COVER LETTER PAYMENTS (₦1,000 / MONTH AFTER 1 FREE DOWNLOAD)
  // =========================================================
  .group("/cover-letter", (group) =>
    group
      .use(authMiddleware(["applicant", "admin", "recruiter"]))

      .post("/initialize", async ({ user }) => {
        return paymentController.initializeCoverLetterPayment(
          user.sub,
          user.email
        );
      })

      .post(
        "/verify",
        async ({ user, body }) => {
          return paymentController.verifyApplicantPayment(user.sub, {
            checkoutId: body?.checkoutId,
            chargeId: body?.chargeId,
            productType: "cover_letter_monthly",
          });
        },
        {
          body: t.Optional(
            t.Object({
              checkoutId: t.Optional(t.String()),
              chargeId: t.Optional(t.String()),
            })
          ),
        }
      )

      .get("/status", async ({ user }) => {
        return paymentController.getCoverLetterStatus(user.sub);
      })

      .post(
        "/consume-download",
        async ({ user, body }) => {
          return paymentController.consumeCoverLetterDownload(user.sub, {
            category: body?.category || "job",
            documentId: body?.documentId,
          });
        },
        {
          body: t.Optional(
            t.Object({
              category: t.Optional(
                t.Union([t.Literal("job"), t.Literal("scholarship")])
              ),
              documentId: t.Optional(t.String()),
            })
          ),
        }
      )
  )

  // =========================================================
  // EDITABLE .DOCX DOWNLOAD UNLOCK (₦5,000)
  // =========================================================
  .group("/docx", (group) =>
    group
      .use(authMiddleware(["applicant", "admin", "recruiter"]))

      .post("/initialize", async ({ user }) => {
        return paymentController.initializeDocxPayment(
          user.sub,
          user.email
        );
      })

      .post(
        "/verify",
        async ({ user, body }) => {
          return paymentController.verifyApplicantPayment(user.sub, {
            checkoutId: body?.checkoutId,
            chargeId: body?.chargeId,
            productType: "docx_unlock",
          });
        },
        {
          body: t.Optional(
            t.Object({
              checkoutId: t.Optional(t.String()),
              chargeId: t.Optional(t.String()),
            })
          ),
        }
      )

      .get("/status", async ({ user }) => {
        return paymentController.getDocxStatus(user.sub);
      })
  )

  // =========================================================
  // PAYMENT WEBHOOK
  // =========================================================
  .post(
    "/webhook",
    async ({ request }) => {
      const rawBody = await request.text();

      const event = JSON.parse(rawBody);

      await paymentController.handleWebhookEvent(event);

      return "OK";
    }
  );

export default app;