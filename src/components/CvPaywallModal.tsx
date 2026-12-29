import { useState } from "react";
import api from "../utils/api";
import SleekToast, { toast } from "sleek-toast";
import { FaTimes } from "react-icons/fa";

export type PaywallProductType =
  | "cv_builder"
  | "cover_letter_monthly"
  | "docx_unlock";

interface CvPaywallModalProps {
  onSuccess?: () => void;
  onClose?: () => void;
  paymentType?: PaywallProductType;
  title?: string;
  description?: string;
  badgeText?: string;
  buttonText?: string;
  planLabel?: string;
  priceLabel?: string;
  features?: string[];
}

const DEFAULT_CONFIG: Record<
  PaywallProductType,
  {
    title: string;
    description: string;
    badgeText: string;
    buttonText: string;
    planLabel: string;
    priceLabel: string;
    features: string[];
  }
> = {
  cv_builder: {
    title: "Download Your Professional CV",
    description:
      "You've used your 2 free downloads. Pay a one-time fee of ₦2,000 to unlock and download your CV in high-resolution PDF format.",
    badgeText: "₦2,000 PAYMENT REQUIRED TO CONTINUE",
    buttonText: "Pay ₦2,000 to Continue Downloading →",
    planLabel: "CV Download Unlock",
    priceLabel: "₦2,000",
    features: [
      "2 free CV PDF downloads before payment.",
      "High resolution PDF export ready for job applications.",
      "ATS-optimized formatting for recruiter platforms.",
      "Unlimited access to update and download your CV after payment.",
    ],
  },
  cover_letter_monthly: {
    title: "Unlock AI Cover Letters",
    description:
      "You've used your 1 free cover letter download. Subscribe for ₦1,000/month for unlimited AI job & scholarship cover letter PDF downloads.",
    badgeText: "1 FREE DOWNLOAD USED • ₦1,000 / MONTH",
    buttonText: "Subscribe for ₦1,000 / month →",
    planLabel: "AI Cover Letter Monthly Plan",
    priceLabel: "₦1,000 / month",
    features: [
      "1 free cover letter download included for every account.",
      "Unlimited Job Application & Student Scholarship cover letters.",
      "AI generation & tone refinement — all content 100% editable.",
      "Unlimited high-resolution PDF downloads for 30 days.",
    ],
  },
  docx_unlock: {
    title: "Download Editable .DOCX File",
    description:
      "Export your document as a cleanly formatted Microsoft Word (.docx) file so you can open, customize, and edit offline anytime.",
    badgeText: "EDITABLE WORD (.DOCX) EXPORT • ₦5,000",
    buttonText: "Pay ₦5,000 to Unlock .DOCX Downloads →",
    planLabel: "Editable .DOCX Export Unlock",
    priceLabel: "₦5,000",
    features: [
      "True editable Microsoft Word (.docx) file generation.",
      "Clean typography, headers, margins, and bullet formatting.",
      "Works across both AI Cover Letters and your CVs.",
      "Permanent .docx download access for your account.",
    ],
  },
};

export default function CvPaywallModal({
  onSuccess,
  onClose,
  paymentType = "cv_builder",
  title,
  description,
  badgeText,
  buttonText,
  planLabel,
  priceLabel,
  features,
}: CvPaywallModalProps) {
  void onSuccess;
  const [loading, setLoading] = useState(false);

  const defaults = DEFAULT_CONFIG[paymentType] || DEFAULT_CONFIG.cv_builder;
  const effectiveTitle = title || defaults.title;
  const effectiveDescription = description || defaults.description;
  const effectiveBadge = badgeText || defaults.badgeText;
  const effectiveButton = buttonText || defaults.buttonText;
  const effectivePlanLabel = planLabel || defaults.planLabel;
  const effectivePriceLabel = priceLabel || defaults.priceLabel;
  const effectiveFeatures = features || defaults.features;

  const handlePay = async () => {
    try {
      setLoading(true);

      const res = (await (paymentType === "cover_letter_monthly"
        ? api.payments.initializeCoverLetterPayment()
        : paymentType === "docx_unlock"
          ? api.payments.initializeDocxPayment()
          : api.payments.initializeCvPayment())) as {
        success?: boolean;
        alreadyPaid?: boolean;
        message?: string;
        data?: {
          checkoutUrl?: string;
          checkout_url?: string;
          authorizationUrl?: string;
        };
      };

      if (res?.alreadyPaid) {
        toast.success(res.message || "Access already active!");
        onSuccess?.();
        return;
      }

      if (!res?.success) {
        toast.error(res?.message || "Unable to initialize payment.");
        return;
      }

      const checkoutUrl =
        res?.data?.checkoutUrl ||
        res?.data?.checkout_url ||
        res?.data?.authorizationUrl;

      if (!checkoutUrl) {
        toast.error("Payment initialized but checkout URL was not returned.");
        return;
      }

      window.location.href = checkoutUrl;
    } catch (err: unknown) {
      console.error("PAYMENT INITIALIZATION ERROR:", err);
      const errorObj = err as {
        response?: { data?: { message?: string; error?: string } };
        message?: string;
      };
      const message =
        errorObj?.response?.data?.message ||
        errorObj?.response?.data?.error ||
        errorObj?.message ||
        "Payment initialization failed.";

      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="w-full max-w-lg bg-panel-bg border border-accent-cyan/40 p-8 rounded-2xl shadow-2xl relative overflow-hidden text-center space-y-6"
      onClick={(e) => e.stopPropagation()}
    >
      {onClose && (
        <button
          onClick={onClose}
          type="button"
          aria-label="Close"
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-2 rounded-lg hover:bg-zinc-800/60 transition-colors z-20 cursor-pointer"
        >
          <FaTimes className="w-4 h-4" />
        </button>
      )}

      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-accent-cyan/10 rounded-full blur-[100px] pointer-events-none" />

      <div className="inline-flex items-center gap-2 px-3 py-1 bg-accent-cyan/10 border border-accent-cyan/40 text-accent-cyan text-xs font-mono tracking-widest uppercase rounded-full">
        <span className="w-2 h-2 bg-accent-cyan animate-ping rounded-full" />
        {effectiveBadge}
      </div>

      <h2 className="text-3xl font-extrabold tracking-tight uppercase text-zinc-900 dark:text-white">
        {effectiveTitle}
      </h2>

      <p className="text-sm text-white leading-relaxed max-w-md mx-auto">
        {effectiveDescription}
      </p>

      <div className="p-6 bg-white dark:bg-cyber-dark/50 border border-zinc-800 rounded-xl space-y-3">
        <div className="flex justify-between items-center text-xs font-mono">
          <span className="text-white">{effectivePlanLabel}</span>
          <span className="text-accent-cyan font-bold text-base">
            {effectivePriceLabel}
          </span>
        </div>

        <ul className="text-[11px] text-zinc-400 text-left leading-normal space-y-1">
          {effectiveFeatures.map((feat, i) => (
            <li key={i}>✓ {feat}</li>
          ))}
        </ul>
      </div>

      <button
        onClick={handlePay}
        disabled={loading}
        className="w-full py-4 px-6 text-sm font-bold uppercase tracking-widest bg-gradient-to-r from-accent-cyan via-teal-400 to-accent-pink text-black rounded-xl shadow-lg hover:shadow-accent-cyan/30 transition-all duration-300 transform active:scale-[0.99] disabled:opacity-50 cursor-pointer"
      >
        {loading ? "Initializing Payment..." : effectiveButton}
      </button>

      <p className="text-[11px] text-zinc-500 font-mono">
        Non-transferable • Tied strictly to your authenticated profile
      </p>
    </div>
  );

  if (onClose) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
        onClick={onClose}
      >
        <SleekToast />
        {modalContent}
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] bg-black flex items-center justify-center p-6 bg-panel-bg/80 backdrop-blur-md">
      <SleekToast />
      {modalContent}
    </div>
  );
}
