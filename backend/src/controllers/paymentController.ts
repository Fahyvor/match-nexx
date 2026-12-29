import { db } from "../db/db";
import { users, recruiters, subscriptions, applicants, transactions, downloadLogs } from "../db/schema";
import { eq, and, desc, lt } from "drizzle-orm";
import axios from "axios";

const BACHS_API_KEY = process.env.BACHS_API_KEY!;
const BACHS_API_URL =
  process.env.BACHS_API_URL || process.env.BACH_API_URL || "https://sandbox-api.bachs.io";

const PLAN_CODES: Record<"monthly" | "yearly", string> = {
  monthly: process.env.BACHS_MONTHLY_PRODUCT_ID!,
  yearly: process.env.BACHS_YEARLY_PRODUCT_ID!,
};

export const CV_PAYMENT_AMOUNT = 2000;
export const FREE_CV_DOWNLOAD_LIMIT = 2;

export const COVER_LETTER_MONTHLY_AMOUNT = 1000;
export const FREE_COVER_LETTER_DOWNLOAD_LIMIT = 1;

export const DOCX_PAYMENT_AMOUNT = 5000;

export type ApplicantProductType =
  | "cv_builder"
  | "cover_letter_monthly"
  | "docx_unlock";

interface ProductConfig {
  amountNgn: number;
  amountUsd: string;
  referencePrefix: string;
  label: string;
}

const APPLICANT_PRODUCTS: Record<ApplicantProductType, ProductConfig> = {
  cv_builder: {
    amountNgn: CV_PAYMENT_AMOUNT,
    amountUsd: "2.00",
    referencePrefix: "CV",
    label: "CV Builder Unlock",
  },
  cover_letter_monthly: {
    amountNgn: COVER_LETTER_MONTHLY_AMOUNT,
    amountUsd: "1.00",
    referencePrefix: "CL",
    label: "AI Cover Letter Monthly Plan",
  },
  docx_unlock: {
    amountNgn: DOCX_PAYMENT_AMOUNT,
    amountUsd: "5.00",
    referencePrefix: "DOCX",
    label: "Editable .DOCX Export Unlock",
  },
};

export function hasActiveCoverLetterPlan(
  applicant?: { coverLetterPaidUntil?: Date | string | null } | null
): boolean {
  if (!applicant?.coverLetterPaidUntil) return false;
  return new Date(applicant.coverLetterPaidUntil).getTime() > Date.now();
}

export async function recordDownloadEvent(params: {
  userId?: string | null;
  applicantId?: string | null;
  documentType: "cv" | "cover_letter";
  format: "pdf" | "docx";
  category: string;
  documentId?: string | null;
  isFree: boolean;
  accessTier: "free" | "cv_paid" | "cover_letter_monthly" | "docx_paid";
}) {
  try {
    await db.insert(downloadLogs).values({
      userId: params.userId ?? null,
      applicantId: params.applicantId ?? null,
      documentType: params.documentType,
      format: params.format,
      category: params.category,
      documentId: params.documentId ?? null,
      isFree: params.isFree,
      accessTier: params.accessTier,
    });
  } catch (err) {
    console.warn("recordDownloadEvent warning:", err);
  }
}

async function grantApplicantEntitlement(
  applicant: typeof applicants.$inferSelect,
  productType: ApplicantProductType,
  chargeId?: string | null
) {
  const now = new Date();
  if (productType === "cv_builder") {
    await db
      .update(applicants)
      .set({
        hasPaidCv: true,
        bachsChargeId: chargeId || applicant.bachsChargeId || null,
        paidAt: applicant.paidAt || now,
        updatedAt: now,
      })
      .where(eq(applicants.id, applicant.id));
    return { hasPaidCv: true, paidAt: applicant.paidAt || now };
  }

  if (productType === "cover_letter_monthly") {
    const baseDate =
      hasActiveCoverLetterPlan(applicant) && applicant.coverLetterPaidUntil
        ? new Date(applicant.coverLetterPaidUntil)
        : now;
    const nextPeriodEnd = new Date(baseDate);
    nextPeriodEnd.setMonth(nextPeriodEnd.getMonth() + 1);

    await db
      .update(applicants)
      .set({
        coverLetterPaidUntil: nextPeriodEnd,
        updatedAt: now,
      })
      .where(eq(applicants.id, applicant.id));
    return { hasActiveCoverLetterPlan: true, coverLetterPaidUntil: nextPeriodEnd };
  }

  await db
    .update(applicants)
    .set({
      hasPaidDocx: true,
      docxPaidAt: applicant.docxPaidAt || now,
      updatedAt: now,
    })
    .where(eq(applicants.id, applicant.id));
  return { hasPaidDocx: true, docxPaidAt: applicant.docxPaidAt || now };
}

export const paymentController = {
  /**
   * Initialize a subscription using a Bachs product
   */
  initializeSubscription: async (
    user: { sub: string; email: string },
    plan: "monthly" | "yearly"
  ) => {
    try {
      console.log("Payment details", plan);
      console.log("User data", user);
      
      let recruiter = await db.query.recruiters.findFirst({
        where: eq(recruiters.userId, user.sub),
      });

      if (!recruiter) {
        const created = await db.insert(recruiters).values({
          userId: user.sub,
        }).returning();
        recruiter = created[0];
      }

      const checkoutId = `chk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const checkoutUrl = `/recruiter/payment/callback?checkout_id=${checkoutId}&plan=${plan}`;

      // Insert pending subscription
      await db.insert(subscriptions).values({
        recruiterId: recruiter.id,
        plan,
        status: "pending",
        bachsCheckoutId: checkoutId,
      });

      // Try Bachs API if configured, otherwise fallback smoothly to local checkout URL
      if (BACHS_API_KEY && PLAN_CODES[plan]) {
        try {
          const response = await axios.post(
            `${BACHS_API_URL}/v1/checkout-sessions`,
            {
              product_cart: [{ product_id: PLAN_CODES[plan], quantity: 1 }],
              customer: { email: user.email, name: recruiter.companyName || "Recruiter" },
              success_url: `${process.env.FRONTEND_URL}/recruiter/payment/callback?checkout_id=${checkoutId}&plan=${plan}`,
              cancel_url: `${process.env.FRONTEND_URL}/recruiter/payment/callback?checkout_id=${checkoutId}&plan=${plan}`,
            },
            {
              headers: {
                Authorization: `Bearer ${BACHS_API_KEY}`,
                "Content-Type": "application/json",
              },
            }
          );
          const data = response.data;
          const apiCheckoutUrl = data?.data?.checkout_url || data?.data?.url || data?.checkout_url;
          if (apiCheckoutUrl) {
            return {
              success: true,
              data: {
                authorizationUrl: apiCheckoutUrl,
                checkoutId,
                plan,
              },
            };
          }
        } catch (apiErr) {
          console.log("Bachs API unreached, using instant checkout fallback:", apiErr);
        }
      }

      return {
        success: true,
        data: {
          authorizationUrl: checkoutUrl,
          checkoutId,
          plan,
        },
      };
    } catch (e) {
      console.error("initializeSubscription error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Activate subscription directly for recruiter
   */
  activateSubscriptionDirect: async (userId: string, plan: "monthly" | "yearly" = "monthly") => {
    try {
      let recruiter = await db.query.recruiters.findFirst({
        where: eq(recruiters.userId, userId),
      });

      if (!recruiter) {
        const created = await db.insert(recruiters).values({
          userId,
        }).returning();
        recruiter = created[0];
      }

      const currentPeriodEnd = new Date();
      if (plan === "yearly") {
        currentPeriodEnd.setFullYear(currentPeriodEnd.getFullYear() + 1);
      } else {
        currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);
      }

      await db.insert(subscriptions).values({
        recruiterId: recruiter.id,
        plan,
        status: "active",
        currentPeriodEnd,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      return {
        success: true,
        message: "Subscription activated successfully",
        data: { isActive: true, plan, currentPeriodEnd },
      };
    } catch (e) {
      console.error("activateSubscriptionDirect error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Failed to activate subscription",
      };
    }
  },

  /**
   * Handle Bachs webhook events
   */
  handleWebhookEvent: async (event: { type?: string; data?: { checkout_id?: string; charge_id?: string } }) => {
    try {
      console.log("Bachs webhook received:", JSON.stringify(event, null, 2));

      const eventType = event?.type;
      const data = event?.data;

      switch (eventType) {
        case "collection.succeeded": {
          const checkoutId = data?.checkout_id;
          const chargeId = data?.charge_id;

          if (!checkoutId) {
            return { success: false, message: "Missing checkout ID" };
          }

          // Check if this is a subscription payment
          const pendingSub = await db.query.subscriptions.findFirst({
            where: and(
              eq(subscriptions.bachsCheckoutId, checkoutId),
              eq(subscriptions.status, "pending")
            ),
            orderBy: desc(subscriptions.createdAt),
          });

          if (pendingSub) {
            // Handle subscription payment
            const currentPeriodEnd = new Date();
            if (pendingSub.plan === "yearly") {
              currentPeriodEnd.setFullYear(currentPeriodEnd.getFullYear() + 1);
            } else {
              currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);
            }

            await db
              .update(subscriptions)
              .set({
                status: "active",
                currentPeriodEnd,
                bachsChargeId: chargeId,
                updatedAt: new Date(),
              })
              .where(eq(subscriptions.id, pendingSub.id));
          } else {
            // Check if this is an applicant product transaction
            const pendingTx = await db.query.transactions.findFirst({
              where: eq(transactions.providerCheckoutId, checkoutId),
            });

            if (pendingTx && pendingTx.applicantId) {
              const applicant = await db.query.applicants.findFirst({
                where: eq(applicants.id, pendingTx.applicantId),
              });
              const productType = pendingTx.type as ApplicantProductType;

              if (
                applicant &&
                (productType === "cv_builder" ||
                  productType === "cover_letter_monthly" ||
                  productType === "docx_unlock")
              ) {
                if (pendingTx.status !== "successful") {
                  const now = new Date();
                  await db
                    .update(transactions)
                    .set({
                      status: "successful",
                      providerChargeId: chargeId || pendingTx.providerChargeId,
                      paidAt: now,
                      updatedAt: now,
                      metadata: event,
                    })
                    .where(eq(transactions.id, pendingTx.id));
                  await grantApplicantEntitlement(applicant, productType, chargeId);
                }
              }
            } else {
              // Legacy fallback for CV checkout stored directly on applicants
              const applicant = await db.query.applicants.findFirst({
                where: eq(applicants.bachsCheckoutId, checkoutId),
              });

              if (applicant && !applicant.hasPaidCv) {
                await db
                  .update(applicants)
                  .set({
                    hasPaidCv: true,
                    bachsChargeId: chargeId,
                    paidAt: new Date(),
                    updatedAt: new Date(),
                  })
                  .where(eq(applicants.id, applicant.id));
              }
            }
          }

          break;
        }

        default:
          console.log(`Unhandled Bachs event: ${eventType}`);
      }

      return { success: true };
    } catch (e) {
      console.error("handleWebhookEvent error:", e);
      return { success: false };
    }
  },

  /**
   * Get recruiter subscription status
   */
  getStatus: async (userId: string) => {
    try {
      const recruiter = await db.query.recruiters.findFirst({
        where: eq(recruiters.userId, userId),
      });

      if (!recruiter) {
        return {
          success: true,
          data: {
            isActive: false,
            plan: null,
            status: "inactive",
            currentPeriodEnd: null,
          },
        };
      }

      const latestSub = await db.query.subscriptions.findFirst({
        where: eq(subscriptions.recruiterId, recruiter.id),
        orderBy: desc(subscriptions.createdAt),
      });

      const isActive = Boolean(
        latestSub &&
          latestSub.status === "active" &&
          latestSub.currentPeriodEnd &&
          new Date(latestSub.currentPeriodEnd) > new Date()
      );

      return {
        success: true,
        data: {
          isActive,
          plan: latestSub?.plan ?? null,
          status: latestSub?.status ?? "inactive",
          currentPeriodEnd: latestSub?.currentPeriodEnd ?? null,
        },
      };
    } catch (e) {
      console.error("getStatus error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Shared Applicant Product Payment Initializer
   * Supports:
   * - 'cv_builder' (₦2,000 one-time CV PDF unlock)
   * - 'cover_letter_monthly' (₦1,000 / month Cover Letter subscription)
   * - 'docx_unlock' (₦5,000 one-time editable .docx export unlock)
   */
  initializeApplicantProductPayment: async (
    userId: string,
    email: string,
    productType: ApplicantProductType
  ) => {
    try {
      if (!userId || !email) {
        return { success: false, message: "User ID and email are required" };
      }

      const config = APPLICANT_PRODUCTS[productType];
      if (!config) {
        return { success: false, message: "Unsupported payment product type" };
      }

      const singleUser = await db.query.users.findFirst({
        where: eq(users.id, userId),
      });

      if (!singleUser) {
        return { success: false, message: "User not found" };
      }

      if (singleUser.role !== "applicant" && singleUser.role !== "admin") {
        return {
          success: false,
          message: `Only applicants can purchase ${config.label}`,
        };
      }

      let applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      if (!applicant) {
        const [created] = await db
          .insert(applicants)
          .values({ userId, hasPaidCv: false })
          .returning();
        applicant = created;
      }

      // Check existing active entitlement
      if (productType === "cv_builder" && applicant.hasPaidCv === true) {
        return {
          success: true,
          alreadyPaid: true,
          message: "You have already unlocked the CV Builder.",
          data: { hasPaidCv: true, paidAt: applicant.paidAt, paymentType: productType },
        };
      }

      if (productType === "cover_letter_monthly" && hasActiveCoverLetterPlan(applicant)) {
        return {
          success: true,
          alreadyPaid: true,
          message: "Your AI Cover Letter monthly subscription is already active.",
          data: {
            hasActiveCoverLetterPlan: true,
            coverLetterPaidUntil: applicant.coverLetterPaidUntil,
            paymentType: productType,
          },
        };
      }

      if (productType === "docx_unlock" && applicant.hasPaidDocx === true) {
        return {
          success: true,
          alreadyPaid: true,
          message: "Editable .DOCX download is already unlocked for your account.",
          data: { hasPaidDocx: true, docxPaidAt: applicant.docxPaidAt, paymentType: productType },
        };
      }

      // Reuse pending transaction ONLY if it already holds an authorizationUrl
      const existingTransaction = await db.query.transactions.findFirst({
        where: and(
          eq(transactions.userId, userId),
          eq(transactions.applicantId, applicant.id),
          eq(transactions.type, productType),
          eq(transactions.status, "pending")
        ),
        orderBy: desc(transactions.createdAt),
      });

      const existingMeta = (existingTransaction?.metadata || {}) as Record<string, unknown>;
      const cachedUrl =
        (existingMeta?.authorizationUrl as string) ||
        ((existingMeta?.data as Record<string, unknown> | undefined)?.checkout_url as string) ||
        ((existingMeta?.data as Record<string, unknown> | undefined)?.url as string) ||
        (existingMeta?.checkout_url as string) ||
        (existingMeta?.url as string);

      if (existingTransaction?.providerCheckoutId && cachedUrl) {
        return {
          success: true,
          message: `Existing ${config.label} payment session found`,
          data: {
            transactionId: existingTransaction.id,
            reference: existingTransaction.providerTransactionId,
            authorizationUrl: cachedUrl,
            checkoutId: existingTransaction.providerCheckoutId,
            amount: Number(existingTransaction.amount),
            currency: existingTransaction.currency,
            paymentType: productType,
          },
        };
      }

      const reference = `${config.referencePrefix}-${Date.now()}-${crypto.randomUUID()}`;
      const [transaction] = await db
        .insert(transactions)
        .values({
          userId,
          applicantId: applicant.id,
          type: productType,
          status: "pending",
          amount: config.amountNgn.toFixed(2),
          currency: "NGN",
          providerTransactionId: reference,
          provider: "bachs",
          metadata: { userId, applicantId: applicant.id, type: productType },
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      if (!transaction) {
        throw new Error("Failed to create transaction");
      }

      const frontendBase = process.env.FRONTEND_URL || "http://localhost:5173";
      const successUrl = `${frontendBase}/applicant/cv/payment/callback`;
      const cancelUrl = `${frontendBase}/applicant/cv/payment/failed`;

      const requestData = {
        pricing: {
          currency: "USD",
          amount: config.amountUsd,
          currency_options: {
            NGN: config.amountNgn.toFixed(2),
          },
        },
        customer: {
          email,
          name: `${singleUser.firstName} ${singleUser.lastName}`,
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: {
          user_id: userId,
          applicant_id: applicant.id,
          transaction_id: transaction.id,
          reference,
          type: productType,
        },
      };

      let response;
      try {
        response = await axios.post(`${BACHS_API_URL}/v1/checkout-sessions`, requestData, {
          headers: {
            Authorization: `Bearer ${BACHS_API_KEY}`,
            "Content-Type": "application/json",
          },
          timeout: 30000,
        });
      } catch (paymentError) {
        let failureReason = "Payment provider error";
        let providerError: { detail?: string; message?: string } | null = null;

        if (axios.isAxiosError(paymentError)) {
          providerError = paymentError.response?.data;
          failureReason =
            providerError?.detail ||
            providerError?.message ||
            paymentError.message ||
            "Payment provider error";
        } else if (paymentError instanceof Error) {
          failureReason = paymentError.message;
        }

        await db
          .update(transactions)
          .set({ status: "failed", failureReason, updatedAt: new Date() })
          .where(eq(transactions.id, transaction.id));

        return {
          success: false,
          message: failureReason,
          details: providerError,
          data: { transactionId: transaction.id, reference },
        };
      }

      const data = response.data;
      const checkoutId = data?.data?.checkout_id || data?.checkout_id || data?.id;
      const checkoutUrl =
        data?.data?.checkout_url || data?.data?.url || data?.checkout_url || data?.url;

      if (!checkoutId || !checkoutUrl) {
        await db
          .update(transactions)
          .set({
            status: "failed",
            failureReason: "Payment provider did not return checkout details",
            metadata: data,
            updatedAt: new Date(),
          })
          .where(eq(transactions.id, transaction.id));

        return {
          success: false,
          message: "Payment service did not return checkout details",
          data: { transactionId: transaction.id, reference, providerResponse: data },
        };
      }

      await db
        .update(transactions)
        .set({
          providerCheckoutId: checkoutId,
          status: "pending",
          metadata: { ...(typeof data === "object" && data ? data : {}), authorizationUrl: checkoutUrl },
          updatedAt: new Date(),
        })
        .where(eq(transactions.id, transaction.id));

      if (productType === "cv_builder") {
        await db
          .update(applicants)
          .set({ bachsCheckoutId: checkoutId, updatedAt: new Date() })
          .where(eq(applicants.id, applicant.id));
      }

      return {
        success: true,
        message: `${config.label} payment initialized successfully`,
        data: {
          transactionId: transaction.id,
          reference: transaction.providerTransactionId,
          authorizationUrl: checkoutUrl,
          checkoutId,
          amount: config.amountNgn,
          currency: "NGN",
          status: "pending",
          paymentType: productType,
        },
      };
    } catch (e) {
      console.error(`initializeApplicantProductPayment (${productType}) error:`, e);
      if (axios.isAxiosError(e)) {
        return {
          success: false,
          message:
            e.response?.data?.detail ||
            e.response?.data?.message ||
            e.response?.data?.error ||
            "Payment service error",
          details: e.response?.data,
        };
      }
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Initialize CV Builder Payment (One-time payment of ₦2,000)
   */
  initializeCvPayment: async (userId: string, email: string) => {
    return paymentController.initializeApplicantProductPayment(userId, email, "cv_builder");
  },

  /**
   * Initialize Cover Letter Monthly Subscription (₦1,000 / month)
   */
  initializeCoverLetterPayment: async (userId: string, email: string) => {
    return paymentController.initializeApplicantProductPayment(
      userId,
      email,
      "cover_letter_monthly"
    );
  },

  /**
   * Initialize Editable .DOCX Export Unlock (₦5,000)
   */
  initializeDocxPayment: async (userId: string, email: string) => {
    return paymentController.initializeApplicantProductPayment(userId, email, "docx_unlock");
  },

  /**
   * Unified Payment Verification for cv_builder, cover_letter_monthly, and docx_unlock
   */
  verifyApplicantPayment: async (
    userId: string,
    options?: {
      checkoutId?: string;
      chargeId?: string;
      productType?: ApplicantProductType;
    }
  ) => {
    try {
      const applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      if (!applicant) {
        return { success: false, message: "Applicant not found" };
      }

      let txRecord = options?.checkoutId
        ? await db.query.transactions.findFirst({
            where: and(
              eq(transactions.userId, userId),
              eq(transactions.providerCheckoutId, options.checkoutId)
            ),
          })
        : undefined;

      if (!txRecord) {
        const filters = [eq(transactions.userId, userId)];
        if (options?.productType) {
          filters.push(eq(transactions.type, options.productType));
        }
        txRecord = await db.query.transactions.findFirst({
          where: and(...filters),
          orderBy: desc(transactions.createdAt),
        });
      }

      const resolvedType: ApplicantProductType =
        (txRecord?.type as ApplicantProductType) ||
        options?.productType ||
        "cv_builder";
      const config = APPLICANT_PRODUCTS[resolvedType] || APPLICANT_PRODUCTS.cv_builder;

      if (txRecord && txRecord.status === "successful") {
        // Idempotent: only grant entitlement if not already active on applicant
        const alreadyEntitled =
          (resolvedType === "cv_builder" && applicant.hasPaidCv === true) ||
          (resolvedType === "cover_letter_monthly" && hasActiveCoverLetterPlan(applicant)) ||
          (resolvedType === "docx_unlock" && applicant.hasPaidDocx === true);

        const entitlement = alreadyEntitled
          ? {
              hasPaidCv: applicant.hasPaidCv === true,
              hasActiveCoverLetterPlan: hasActiveCoverLetterPlan(applicant),
              coverLetterPaidUntil: applicant.coverLetterPaidUntil,
              hasPaidDocx: applicant.hasPaidDocx === true,
              docxPaidAt: applicant.docxPaidAt,
            }
          : await grantApplicantEntitlement(
              applicant,
              resolvedType,
              options?.chargeId || txRecord.providerChargeId
            );

        return {
          success: true,
          alreadyProcessed: true,
          message: `${config.label} verified successfully!`,
          data: {
            transactionId: txRecord.id,
            paymentType: resolvedType,
            amount: Number(txRecord.amount),
            currency: txRecord.currency,
            paidAt: txRecord.paidAt,
            ...entitlement,
          },
        };
      }

      const now = new Date();
      if (txRecord) {
        await db
          .update(transactions)
          .set({
            status: "successful",
            providerChargeId: options?.chargeId || txRecord.providerChargeId || null,
            paidAt: now,
            updatedAt: now,
          })
          .where(eq(transactions.id, txRecord.id));
      }

      const entitlement = await grantApplicantEntitlement(
        applicant,
        resolvedType,
        options?.chargeId
      );

      return {
        success: true,
        message: `₦${config.amountNgn.toLocaleString()} payment verified successfully! ${config.label} is now active.`,
        data: {
          transactionId: txRecord?.id,
          paymentType: resolvedType,
          amount: config.amountNgn,
          currency: "NGN",
          paidAt: now,
          ...entitlement,
        },
      };
    } catch (e) {
      console.error("verifyApplicantPayment error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Verify CV Payment (backward compatible wrapper)
   */
  verifyCvPayment: async (
    userId: string,
    chargeId?: string,
    checkoutId?: string,
    productType?: ApplicantProductType
  ) => {
    return paymentController.verifyApplicantPayment(userId, {
      checkoutId,
      chargeId,
      productType: productType || undefined,
    });
  },

  /**
   * Get CV Payment & DOCX status for applicant
   */
  getCvStatus: async (userId: string) => {
    try {
      const applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      const hasPaidCv = applicant?.hasPaidCv === true;
      const freeDownloadsUsed = applicant?.freeCvDownloadsUsed ?? 0;
      const freeDownloadsRemaining = hasPaidCv
        ? 0
        : Math.max(0, FREE_CV_DOWNLOAD_LIMIT - freeDownloadsUsed);

      return {
        success: true,
        data: {
          hasPaidCv,
          paidAt: applicant?.paidAt || null,
          freeDownloadsUsed,
          freeDownloadsRemaining,
          freeDownloadLimit: FREE_CV_DOWNLOAD_LIMIT,
          amount: CV_PAYMENT_AMOUNT,
          hasPaidDocx: applicant?.hasPaidDocx === true,
          docxPaidAt: applicant?.docxPaidAt || null,
          docxAmount: DOCX_PAYMENT_AMOUNT,
          currency: "NGN",
        },
      };
    } catch (e) {
      console.error("getCvStatus error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Consume one free CV download (up to FREE_CV_DOWNLOAD_LIMIT),
   * or authorise unlimited downloads for users who have paid ₦2,000.
   * Logs every allowed PDF download for analytics monitoring.
   */
  consumeCvDownload: async (
    userId: string,
    templateType: "professional" | "academic" = "professional"
  ) => {
    try {
      if (!userId) {
        return { success: false, message: "User ID is required" };
      }

      let applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      if (!applicant) {
        const [created] = await db
          .insert(applicants)
          .values({ userId, hasPaidCv: false, freeCvDownloadsUsed: 0 })
          .returning();
        applicant = created;
      }

      const used = applicant.freeCvDownloadsUsed ?? 0;

      if (applicant.hasPaidCv === true) {
        await recordDownloadEvent({
          userId,
          applicantId: applicant.id,
          documentType: "cv",
          format: "pdf",
          category: templateType,
          isFree: false,
          accessTier: "cv_paid",
        });

        return {
          success: true,
          data: {
            allowed: true,
            hasPaidCv: true,
            freeDownloadsUsed: used,
            freeDownloadsRemaining: 0,
            freeDownloadLimit: FREE_CV_DOWNLOAD_LIMIT,
            amount: CV_PAYMENT_AMOUNT,
            currency: "NGN",
          },
        };
      }

      if (used >= FREE_CV_DOWNLOAD_LIMIT) {
        return {
          success: true,
          message:
            "You have used your 2 free CV downloads. Pay ₦2,000 to continue downloading.",
          data: {
            allowed: false,
            requiresPayment: true,
            hasPaidCv: false,
            freeDownloadsUsed: used,
            freeDownloadsRemaining: 0,
            freeDownloadLimit: FREE_CV_DOWNLOAD_LIMIT,
            amount: CV_PAYMENT_AMOUNT,
            currency: "NGN",
          },
        };
      }

      const [updated] = await db
        .update(applicants)
        .set({
          freeCvDownloadsUsed: used + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(applicants.id, applicant.id),
            eq(applicants.hasPaidCv, false),
            lt(applicants.freeCvDownloadsUsed, FREE_CV_DOWNLOAD_LIMIT)
          )
        )
        .returning();

      if (!updated) {
        const current = await db.query.applicants.findFirst({
          where: eq(applicants.id, applicant.id),
        });
        const currentPaid = current?.hasPaidCv === true;
        const currentUsed = current?.freeCvDownloadsUsed ?? FREE_CV_DOWNLOAD_LIMIT;
        if (currentPaid) {
          await recordDownloadEvent({
            userId,
            applicantId: applicant.id,
            documentType: "cv",
            format: "pdf",
            category: templateType,
            isFree: false,
            accessTier: "cv_paid",
          });
        }
        return {
          success: true,
          message: currentPaid
            ? undefined
            : "You have used your 2 free CV downloads. Pay ₦2,000 to continue downloading.",
          data: {
            allowed: currentPaid,
            requiresPayment: !currentPaid,
            hasPaidCv: currentPaid,
            freeDownloadsUsed: currentUsed,
            freeDownloadsRemaining: currentPaid
              ? 0
              : Math.max(0, FREE_CV_DOWNLOAD_LIMIT - currentUsed),
            freeDownloadLimit: FREE_CV_DOWNLOAD_LIMIT,
            amount: CV_PAYMENT_AMOUNT,
            currency: "NGN",
          },
        };
      }

      await recordDownloadEvent({
        userId,
        applicantId: applicant.id,
        documentType: "cv",
        format: "pdf",
        category: templateType,
        isFree: true,
        accessTier: "free",
      });

      const newUsed = updated.freeCvDownloadsUsed ?? used + 1;
      return {
        success: true,
        data: {
          allowed: true,
          hasPaidCv: false,
          freeDownloadsUsed: newUsed,
          freeDownloadsRemaining: Math.max(0, FREE_CV_DOWNLOAD_LIMIT - newUsed),
          freeDownloadLimit: FREE_CV_DOWNLOAD_LIMIT,
          amount: CV_PAYMENT_AMOUNT,
          currency: "NGN",
        },
      };
    } catch (e) {
      console.error("consumeCvDownload error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Get Cover Letter Subscription & Free Download Status
   * 1 free download, then ₦1,000 / month. Editable .docx download is ₦5,000.
   */
  getCoverLetterStatus: async (userId: string) => {
    try {
      const applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      const activePlan = hasActiveCoverLetterPlan(applicant);
      const freeDownloadsUsed = applicant?.freeCoverLetterDownloadsUsed ?? 0;
      const freeDownloadsRemaining = activePlan
        ? 0
        : Math.max(0, FREE_COVER_LETTER_DOWNLOAD_LIMIT - freeDownloadsUsed);

      return {
        success: true,
        data: {
          hasActiveCoverLetterPlan: activePlan,
          coverLetterPaidUntil: applicant?.coverLetterPaidUntil || null,
          freeDownloadsUsed,
          freeDownloadsRemaining,
          freeDownloadLimit: FREE_COVER_LETTER_DOWNLOAD_LIMIT,
          monthlyAmount: COVER_LETTER_MONTHLY_AMOUNT,
          hasPaidDocx: applicant?.hasPaidDocx === true,
          docxPaidAt: applicant?.docxPaidAt || null,
          docxAmount: DOCX_PAYMENT_AMOUNT,
          currency: "NGN",
        },
      };
    } catch (e) {
      console.error("getCoverLetterStatus error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Consume the 1 free Cover Letter PDF download, or authorize via active ₦1,000/month plan.
   */
  consumeCoverLetterDownload: async (
    userId: string,
    options?: { category?: "job" | "scholarship"; documentId?: string }
  ) => {
    try {
      if (!userId) {
        return { success: false, message: "User ID is required" };
      }

      let applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      if (!applicant) {
        const [created] = await db
          .insert(applicants)
          .values({
            userId,
            hasPaidCv: false,
            freeCvDownloadsUsed: 0,
            freeCoverLetterDownloadsUsed: 0,
          })
          .returning();
        applicant = created;
      }

      const category = options?.category === "scholarship" ? "scholarship" : "job";
      const used = applicant.freeCoverLetterDownloadsUsed ?? 0;

      if (hasActiveCoverLetterPlan(applicant)) {
        await recordDownloadEvent({
          userId,
          applicantId: applicant.id,
          documentType: "cover_letter",
          format: "pdf",
          category,
          documentId: options?.documentId,
          isFree: false,
          accessTier: "cover_letter_monthly",
        });

        return {
          success: true,
          data: {
            allowed: true,
            hasActiveCoverLetterPlan: true,
            coverLetterPaidUntil: applicant.coverLetterPaidUntil,
            freeDownloadsUsed: used,
            freeDownloadsRemaining: 0,
            freeDownloadLimit: FREE_COVER_LETTER_DOWNLOAD_LIMIT,
            monthlyAmount: COVER_LETTER_MONTHLY_AMOUNT,
            currency: "NGN",
          },
        };
      }

      if (used >= FREE_COVER_LETTER_DOWNLOAD_LIMIT) {
        return {
          success: true,
          message:
            "You have used your 1 free cover letter download. Subscribe for ₦1,000/month to continue downloading.",
          data: {
            allowed: false,
            requiresPayment: true,
            paymentType: "cover_letter_monthly",
            hasActiveCoverLetterPlan: false,
            freeDownloadsUsed: used,
            freeDownloadsRemaining: 0,
            freeDownloadLimit: FREE_COVER_LETTER_DOWNLOAD_LIMIT,
            monthlyAmount: COVER_LETTER_MONTHLY_AMOUNT,
            currency: "NGN",
          },
        };
      }

      const [updated] = await db
        .update(applicants)
        .set({
          freeCoverLetterDownloadsUsed: used + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(applicants.id, applicant.id),
            lt(
              applicants.freeCoverLetterDownloadsUsed,
              FREE_COVER_LETTER_DOWNLOAD_LIMIT
            )
          )
        )
        .returning();

      if (!updated) {
        const current = await db.query.applicants.findFirst({
          where: eq(applicants.id, applicant.id),
        });
        const activeNow = hasActiveCoverLetterPlan(current);
        const currentUsed =
          current?.freeCoverLetterDownloadsUsed ?? FREE_COVER_LETTER_DOWNLOAD_LIMIT;

        if (activeNow) {
          await recordDownloadEvent({
            userId,
            applicantId: applicant.id,
            documentType: "cover_letter",
            format: "pdf",
            category,
            documentId: options?.documentId,
            isFree: false,
            accessTier: "cover_letter_monthly",
          });
        }

        return {
          success: true,
          message: activeNow
            ? undefined
            : "You have used your 1 free cover letter download. Subscribe for ₦1,000/month to continue downloading.",
          data: {
            allowed: activeNow,
            requiresPayment: !activeNow,
            paymentType: activeNow ? undefined : "cover_letter_monthly",
            hasActiveCoverLetterPlan: activeNow,
            freeDownloadsUsed: currentUsed,
            freeDownloadsRemaining: activeNow
              ? 0
              : Math.max(0, FREE_COVER_LETTER_DOWNLOAD_LIMIT - currentUsed),
            freeDownloadLimit: FREE_COVER_LETTER_DOWNLOAD_LIMIT,
            monthlyAmount: COVER_LETTER_MONTHLY_AMOUNT,
            currency: "NGN",
          },
        };
      }

      await recordDownloadEvent({
        userId,
        applicantId: applicant.id,
        documentType: "cover_letter",
        format: "pdf",
        category,
        documentId: options?.documentId,
        isFree: true,
        accessTier: "free",
      });

      const newUsed = updated.freeCoverLetterDownloadsUsed ?? used + 1;
      return {
        success: true,
        data: {
          allowed: true,
          hasActiveCoverLetterPlan: false,
          freeDownloadsUsed: newUsed,
          freeDownloadsRemaining: Math.max(0, FREE_COVER_LETTER_DOWNLOAD_LIMIT - newUsed),
          freeDownloadLimit: FREE_COVER_LETTER_DOWNLOAD_LIMIT,
          monthlyAmount: COVER_LETTER_MONTHLY_AMOUNT,
          currency: "NGN",
        },
      };
    } catch (e) {
      console.error("consumeCoverLetterDownload error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  /**
   * Get Editable .DOCX Unlock Status (₦5,000)
   */
  getDocxStatus: async (userId: string) => {
    try {
      const applicant = await db.query.applicants.findFirst({
        where: eq(applicants.userId, userId),
      });

      return {
        success: true,
        data: {
          hasPaidDocx: applicant?.hasPaidDocx === true,
          docxPaidAt: applicant?.docxPaidAt || null,
          amount: DOCX_PAYMENT_AMOUNT,
          currency: "NGN",
        },
      };
    } catch (e) {
      console.error("getDocxStatus error:", e);
      return {
        success: false,
        message: e instanceof Error ? e.message : "Internal server error",
      };
    }
  },

  // CV Payment Webhook
  handleCvPaymentWebhook: async (
    checkoutId: string,
    chargeId: string,
    event?: { type?: string; data?: { status?: string; checkout_id?: string; charge_id?: string } }
  ) => {
    try {
      console.log("========== CV PAYMENT WEBHOOK ==========");
      console.log("Checkout ID:", checkoutId);
      console.log("Charge ID:", chargeId);
      console.log(
        "Event:",
        JSON.stringify(event, null, 2)
      );
      console.log("========================================");

        // 1. VALIDATE REQUIRED IDENTIFIERS

      if (!checkoutId) {
        return {
          success: false,
          message: "Checkout ID is required",
        };
      }

      if (!chargeId) {
        return {
          success: false,
          message: "Charge ID is required",
        };
      }

        // 2. VERIFY WEBHOOK EVENT

      if (
        event &&
        event.type &&
        event.type !== "collection.succeeded"
      ) {
        console.log(
          "Ignoring webhook event:",
          event.type
        );

        return {
          success: false,
          message:
            "Webhook is not a successful collection event",
        };
      }

        // 3. VERIFY PAYMENT STATUS

      if (
        event?.data?.status &&
        event.data.status !== "succeeded"
      ) {
        return {
          success: false,
          message: "Payment has not succeeded",
        };
      }
        // 4. FIND TRANSACTION

      const transaction =
        await db.query.transactions.findFirst({
          where: eq(
            transactions.providerCheckoutId,
            checkoutId
          ),
        });

      if (!transaction) {
        console.error(
          "Transaction not found for checkout:",
          checkoutId
        );

        return {
          success: false,
          message:
            "Transaction not found for this checkout ID",
        };
      }

      console.log(
        "Transaction found:",
        transaction.id
      );

        // 5. VERIFY THIS IS A CV PAYMENT
      if (transaction.type !== "cv_builder") {
        console.error(
          "Invalid transaction type:",
          transaction.type
        );

        return {
          success: false,
          message:
            "This transaction is not a CV Builder payment",
        };
      }

        // 6. IDEMPOTENCY CHECK

      if (transaction.status === "successful") {
        console.log(
          "Transaction already processed:",
          transaction.id
        );

        return {
          success: true,

          alreadyProcessed: true,

          message:
            "CV payment has already been processed",

          data: {
            transactionId:
              transaction.id,

            userId:
              transaction.userId,

            applicantId:
              transaction.applicantId,

            checkoutId,

            chargeId:
              transaction.providerChargeId ||
              chargeId,

            status:
              transaction.status,

            paidAt:
              transaction.paidAt,
          },
        };
      }

        // 7. MAKE SURE TRANSACTION IS EXPECTED

      if (transaction.status !== "pending") {
        console.warn(
          "Transaction is not pending:",
          {
            transactionId:
              transaction.id,

            status:
              transaction.status,
          }
        );

        return {
          success: false,

          message:
            `Transaction cannot be completed because its current status is "${transaction.status}"`,
        };
      }

        // 8. FIND APPLICANT

      if (!transaction.applicantId) {
        console.error(
          "Transaction has no applicant ID:",
          transaction.id
        );

        return {
          success: false,

          message:
            "Transaction is missing applicant information",
        };
      }

      const applicant =
        await db.query.applicants.findFirst({
          where: eq(
            applicants.id,
            transaction.applicantId
          ),
        });

      if (!applicant) {
        console.error(
          "Applicant not found:",
          transaction.applicantId
        );

        return {
          success: false,

          message:
            "Applicant not found for this transaction",
        };
      }

        // 9. SECOND IDEMPOTENCY CHECK
      if (applicant.hasPaidCv === true) {
        console.log(
          "Applicant already has CV access:",
          applicant.id
        );

        /*
        * Synchronize the transaction if necessary.
        *
        * This protects against a situation where the
        * applicant was marked as paid but the transaction
        * update failed during an earlier request.
        */

        const paidAt =
          applicant.paidAt || new Date();

        await db
          .update(transactions)
          .set({
            status: "successful",

            providerChargeId:
              transaction.providerChargeId ||
              chargeId,

            paidAt,

            updatedAt:
              new Date(),
          })
          .where(
            eq(
              transactions.id,
              transaction.id
            )
          );

        return {
          success: true,

          alreadyProcessed: true,

          message:
            "CV payment was already confirmed",

          data: {
            transactionId:
              transaction.id,

            userId:
              applicant.userId,

            applicantId:
              applicant.id,

            hasPaidCv: true,

            checkoutId,

            chargeId,

            paidAt,
          },
        };
      }
        // 10. CONFIRM PAYMENT ATOMICALLY

      const paidAt = new Date();

      const result =
        await db.transaction(
          async (tx) => {

            /* -----------------------------------------------
              Update payment transaction
            ------------------------------------------------ */

            const updatedTransactions =
              await tx
                .update(transactions)
                .set({
                  status: "successful",

                  providerChargeId:
                    chargeId,

                  paidAt,

                  updatedAt:
                    paidAt,

                  /*
                  * Preserve useful webhook information.
                  */
                  metadata:
                    event
                      ? JSON.stringify(event)
                      : transaction.metadata,
                })
                .where(
                  and(
                    eq(
                      transactions.id,
                      transaction.id
                    ),

                    /*
                    * IMPORTANT:
                    *
                    * Only transition pending -> successful.
                    *
                    * This provides another layer of
                    * protection against duplicate webhook
                    * processing.
                    */
                    eq(
                      transactions.status,
                      "pending"
                    )
                  )
                )
                .returning();

            /*
            * If nothing was updated, another request may
            * have processed the transaction concurrently.
            */
            if (
              updatedTransactions.length === 0
            ) {
              const currentTransaction =
                await tx.query.transactions.findFirst(
                  {
                    where: eq(
                      transactions.id,
                      transaction.id
                    ),
                  }
                );

              if (
                currentTransaction?.status ===
                "successful"
              ) {
                return {
                  alreadyProcessed: true,

                  transaction:
                    currentTransaction,
                };
              }

              throw new Error(
                "Transaction could not be confirmed"
              );
            }

            /* -----------------------------------------------
              Update applicant
            ------------------------------------------------ */

            const updatedApplicants =
              await tx
                .update(applicants)
                .set({
                  hasPaidCv: true,

                  bachsChargeId:
                    chargeId,

                  paidAt,

                  updatedAt:
                    paidAt,
                })
                .where(
                  and(
                    eq(
                      applicants.id,
                      applicant.id
                    ),

                    /*
                    * Only update an unpaid applicant.
                    */
                    eq(
                      applicants.hasPaidCv,
                      false
                    )
                  )
                )
                .returning();

            /*
            * Normally this should always update one row.
            */
            if (
              updatedApplicants.length === 0
            ) {
              const currentApplicant =
                await tx.query.applicants.findFirst(
                  {
                    where: eq(
                      applicants.id,
                      applicant.id
                    ),
                  }
                );

              if (
                currentApplicant?.hasPaidCv ===
                true
              ) {
                return {
                  alreadyProcessed: true,

                  transaction:
                    updatedTransactions[0],

                  applicant:
                    currentApplicant,
                };
              }

              throw new Error(
                "Applicant CV payment status could not be updated"
              );
            }

            return {
              alreadyProcessed: false,

              transaction:
                updatedTransactions[0],

              applicant:
                updatedApplicants[0],
            };
          }
        );

        // 11. HANDLE CONCURRENT / DUPLICATE WEBHOOK

      if (result.alreadyProcessed) {
        console.log(
          "CV payment was already processed concurrently"
        );

        return {
          success: true,

          alreadyProcessed: true,

          message:
            "CV payment has already been processed",

          data: {
            transactionId:
              result.transaction.id,

            userId:
              applicant.userId,

            applicantId:
              applicant.id,

            hasPaidCv: true,

            checkoutId,

            chargeId,

            paidAt:
              result.transaction.paidAt,
          },
        };
      }
      // 12. SUCCESS

      console.log(
        "========================================"
      );

      console.log(
        "CV PAYMENT SUCCESSFULLY CONFIRMED"
      );

      console.log({
        transactionId:
          result.transaction.id,

        userId:
          applicant.userId,

        applicantId:
          applicant.id,

        checkoutId,

        chargeId,

        paidAt,
      });

      console.log(
        "========================================"
      );

      return {
        success: true,

        message:
          "CV payment confirmed successfully",

        data: {
          transactionId:
            result.transaction.id,

          userId:
            applicant.userId,

          applicantId:
            applicant.id,

          hasPaidCv: true,

          checkoutId,

          chargeId,

          paidAt,
        },
      };

    } catch (e) {
      console.error(
        "handleCvPaymentWebhook error:",
        e
      );

      return {
        success: false,

        message:
          e instanceof Error
            ? e.message
            : "Internal server error",
      };
    }
  },

  getUserTransactions: async (
      userId: string
    ) => {
      try {

        if (!userId) {
          return {
            success: false,
            message: "User ID is required",
            status: 400,
          };
        }

        const userTransactions =
          await db
            .select()
            .from(applicants)
            .where(
              eq(
                applicants.userId,
                userId
              )
            )
            .orderBy(
              desc(
                applicants.createdAt
              )
            );

        return {
          success: true,

          message:
            "Transactions fetched successfully",

          data: {
            transactions:
              userTransactions,

            total:
              userTransactions.length,
          },

          status: 200,
        };

      } catch (error) {

        console.error(
          "GET USER TRANSACTIONS ERROR:",
          error
        );

        return {
          success: false,
          message:
            "Failed to fetch transactions",

          error:
            error instanceof Error
              ? error.message
              : "Internal Server Error",

          status: 500,
        };
      }
    },
};