import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  MessageSquare,
  Package,
  Phone,
  PhoneCall,
  Send,
  User,
  X,
  AlertCircle,
} from "lucide-react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const CALLBACK_TIME_SLOTS = [
  "09:30 AM - 11:00 AM",
  "11:00 AM - 01:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
  "06:00 PM - 07:30 PM",
] as const;

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const MOBILE_REGEX = /^\+?[0-9]{10,15}$/;

function validateMobileNumber(raw: string): string | null {
  const normalized = raw.replace(/[\s\-()]+/g, "").trim();
  if (!normalized) return "Mobile number is required.";
  if (!MOBILE_REGEX.test(normalized)) {
    return "Enter a valid mobile number (10 to 15 digits).";
  }
  const digits = normalized.replace(/^\+/, "");
  if (new Set(digits).size === 1) {
    return "Please enter a valid mobile number.";
  }
  if (!normalized.startsWith("+") && digits.length === 10 && !/^[6-9]/.test(digits)) {
    return "Enter a valid 10-digit mobile number starting with 6–9, or include your country code (e.g. +91).";
  }
  return null;
}

function normalizeMobileForApi(raw: string): string {
  return raw.replace(/[\s\-()]+/g, "").trim();
}

async function extractApiError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.detail === "string") {
      return data.detail;
    }
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      const first = data.detail[0];
      if (typeof first?.msg === "string") {
        return first.msg.replace(/^Value error,\s*/i, "");
      }
    }
    if (typeof data?.message === "string") {
      return data.message;
    }
  } catch {
    // Non-JSON response
  }
  return `Request failed (Error ${response.status}). Please try again.`;
}

interface SuccessPayload {
  id: string;
  message: string;
  summary: Array<{ label: string; value: string }>;
}

const WELCOME_ENQUIRY_SESSION_KEY = "pew_welcome_enquiry_shown";

interface CustomerRequestContextValue {
  openEnquiryModal: (productName?: string) => void;
  openCallbackModal: (defaultReason?: string) => void;
}

const CustomerRequestContext = createContext<CustomerRequestContextValue | null>(
  null
);

export function useCustomerRequests() {
  const ctx = useContext(CustomerRequestContext);
  if (!ctx) {
    throw new Error(
      "useCustomerRequests must be used within a CustomerRequestProvider"
    );
  }
  return ctx;
}

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  isSubmitting: boolean;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

const ModalShell = ({
  isOpen,
  onClose,
  isSubmitting,
  title,
  subtitle,
  icon,
  children,
}: ModalShellProps) => {
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-sm overflow-y-auto"
          onClick={() => {
            if (!isSubmitting) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-background border border-border rounded-3xl shadow-2xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-6 sm:px-8 pt-6 pb-5 bg-background/95 backdrop-blur-md border-b border-border rounded-t-3xl">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-accent border border-border flex items-center justify-center text-primary shrink-0">
                  {icon}
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground leading-tight">
                    {title}
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium mt-1">
                    {subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                aria-label="Close modal"
                className="p-2 rounded-full border border-border bg-secondary text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 sm:px-8 py-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const SuccessView = ({
  payload,
  onClose,
}: {
  payload: SuccessPayload;
  onClose: () => void;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    className="text-center py-4 space-y-6"
  >
    <div className="w-16 h-16 rounded-full bg-accent border border-primary/20 flex items-center justify-center mx-auto">
      <CheckCircle2 className="w-9 h-9 text-primary" />
    </div>
    <div>
      <h3 className="text-xl font-black uppercase tracking-tight text-foreground">
        Request Submitted
      </h3>
      <p className="text-sm text-muted-foreground font-medium mt-2 leading-relaxed">
        {payload.message}
      </p>
    </div>

    <div className="bg-secondary border border-border rounded-2xl p-4 text-left space-y-2.5">
      {payload.summary.map((item) => (
        <div
          key={item.label}
          className="flex justify-between gap-4 text-xs border-b border-border/60 last:border-b-0 pb-2 last:pb-0"
        >
          <span className="font-bold uppercase tracking-wider text-muted-foreground shrink-0">
            {item.label}
          </span>
          <span className="font-bold text-foreground text-right break-words">
            {item.value}
          </span>
        </div>
      ))}
      <div className="flex justify-between gap-4 text-[11px] pt-1 border-t border-border">
        <span className="font-bold uppercase tracking-wider text-muted-foreground">
          Reference ID
        </span>
        <span className="font-mono font-semibold text-foreground">
          #{payload.id.slice(0, 8).toUpperCase()}
        </span>
      </div>
    </div>

    <div className="flex flex-col sm:flex-row gap-3 pt-2">
      <button
        type="button"
        onClick={onClose}
        className="flex-1 bg-foreground text-background py-3.5 px-6 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-sm"
      >
        Done
      </button>
      <a
        href="tel:+919384543135"
        className="flex-1 bg-secondary text-foreground border border-border py-3.5 px-6 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-muted transition-all text-center inline-flex items-center justify-center gap-2"
      >
        <Phone className="w-3.5 h-3.5 text-primary" /> Call Now
      </a>
    </div>
  </motion.div>
);

const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5";
const inputBaseClass =
  "w-full rounded-xl border border-border bg-secondary/60 px-4 py-3 text-sm font-medium text-foreground placeholder:text-muted-foreground/60 outline-none transition-all focus:border-primary focus:bg-background focus:ring-2 focus:ring-primary/15 disabled:opacity-60";
const errorTextClass =
  "mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600";

const ProductEnquiryModal = ({
  isOpen,
  productName,
  productOptions,
  onClose,
}: {
  isOpen: boolean;
  productName: string;
  productOptions: string[];
  onClose: () => void;
}) => {
  const isProductLocked = Boolean(productName.trim());
  const [selectedProduct, setSelectedProduct] = useState(productName);
  const [customerName, setCustomerName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [additionalRequirements, setAdditionalRequirements] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowServer, setSlowServer] = useState(false);
  const [success, setSuccess] = useState<SuccessPayload | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const effectiveProductName = isProductLocked ? productName : selectedProduct;

  useEffect(() => {
    if (isOpen) {
      setSelectedProduct(productName.trim());
      setCustomerName("");
      setMobileNumber("");
      setEmail("");
      setAdditionalRequirements("");
      setErrors({});
      setSubmitError(null);
      setSubmitting(false);
      setSlowServer(false);
      setSuccess(null);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen, productName]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (customerName.trim().length < 2) {
      next.customerName = "Please enter your name (at least 2 characters).";
    }
    const mobileErr = validateMobileNumber(mobileNumber);
    if (mobileErr) {
      next.mobileNumber = mobileErr;
    }
    if (email.trim() && !EMAIL_REGEX.test(email.trim())) {
      next.email = "Please enter a valid email address.";
    }
    if (effectiveProductName.trim().length < 2) {
      next.productName = "Please select a product or enquiry type.";
    }
    if (additionalRequirements.length > 1500) {
      next.additionalRequirements = "Maximum 1,500 characters allowed.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    setSlowServer(false);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    const slowId = window.setTimeout(() => setSlowServer(true), 3500);

    try {
      const res = await fetch(`${API_BASE_URL}/api/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          customer_name: customerName.trim(),
          mobile_number: normalizeMobileForApi(mobileNumber),
          email: email.trim() || null,
          product_name: effectiveProductName.trim(),
          additional_requirements: additionalRequirements.trim() || null,
        }),
      });

      if (!res.ok) {
        const message = await extractApiError(res);
        setSubmitError(message);
        return;
      }

      const data = await res.json();
      setSuccess({
        id: String(data.id || ""),
        message:
          data.message ||
          "Thank you! Your product enquiry has been submitted. Our team will contact you shortly.",
        summary: [
          { label: "Product", value: effectiveProductName.trim() },
          { label: "Customer", value: customerName.trim() },
          { label: "Mobile", value: normalizeMobileForApi(mobileNumber) },
        ],
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setSubmitError(
          "The server took too long to respond. Please try again or call us directly."
        );
      } else {
        setSubmitError(
          "Unable to connect to the server. Please check your internet connection and try again."
        );
      }
      console.error("Enquiry submission error:", err);
    } finally {
      window.clearTimeout(timeoutId);
      window.clearTimeout(slowId);
      setSubmitting(false);
      setSlowServer(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      isSubmitting={submitting}
      title="Enquire Now"
      subtitle={
        isProductLocked
          ? "Get pricing and customization details directly from our factory team."
          : "Welcome to Poorani Engineering! Share your details for a quick quote."
      }
      icon={<Send className="w-5 h-5" />}
    >
      {success ? (
        <SuccessView payload={success} onClose={onClose} />
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Product Name: read-only when launched from a product, selectable on welcome popup */}
          <div>
            <label htmlFor="enquiry-product-name" className={labelClass}>
              Product Name *
            </label>
            <div className="relative">
              <Package className="w-4 h-4 text-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              {isProductLocked ? (
                <input
                  id="enquiry-product-name"
                  type="text"
                  value={productName}
                  readOnly
                  className={`${inputBaseClass} pl-10 bg-accent/60 border-primary/25 font-bold cursor-not-allowed`}
                />
              ) : (
                <select
                  id="enquiry-product-name"
                  value={selectedProduct}
                  disabled={submitting}
                  onChange={(e) => {
                    setSelectedProduct(e.target.value);
                    if (errors.productName) {
                      setErrors((prev) => ({ ...prev, productName: "" }));
                    }
                  }}
                  className={`${inputBaseClass} pl-10 appearance-none cursor-pointer`}
                >
                  <option value="">Select a product or category</option>
                  {productOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  <option value="General Enquiry / Custom Requirement">
                    General Enquiry / Custom Requirement
                  </option>
                </select>
              )}
            </div>
            {errors.productName && (
              <p className={errorTextClass}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.productName}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="enquiry-name" className={labelClass}>
                Customer Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="enquiry-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your full name"
                  value={customerName}
                  disabled={submitting}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (errors.customerName) {
                      setErrors((prev) => ({ ...prev, customerName: "" }));
                    }
                  }}
                  className={`${inputBaseClass} pl-10`}
                />
              </div>
              {errors.customerName && (
                <p className={errorTextClass}>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.customerName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="enquiry-mobile" className={labelClass}>
                Mobile Number *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="enquiry-mobile"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="e.g. 98765 43210"
                  value={mobileNumber}
                  disabled={submitting}
                  onChange={(e) => {
                    setMobileNumber(e.target.value);
                    if (errors.mobileNumber) {
                      setErrors((prev) => ({ ...prev, mobileNumber: "" }));
                    }
                  }}
                  className={`${inputBaseClass} pl-10`}
                />
              </div>
              {errors.mobileNumber && (
                <p className={errorTextClass}>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.mobileNumber}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="enquiry-email" className={labelClass}>
              Email Address (Optional)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="enquiry-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                disabled={submitting}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errors.email) {
                    setErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                className={`${inputBaseClass} pl-10`}
              />
            </div>
            {errors.email && (
              <p className={errorTextClass}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="enquiry-requirements" className={labelClass}>
              Additional Requirements (Optional)
            </label>
            <div className="relative">
              <MessageSquare className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3.5 pointer-events-none" />
              <textarea
                id="enquiry-requirements"
                rows={3}
                maxLength={1500}
                placeholder="Custom dimensions, SS grade preference (304 / 202), delivery location, etc."
                value={additionalRequirements}
                disabled={submitting}
                onChange={(e) => setAdditionalRequirements(e.target.value)}
                className={`${inputBaseClass} pl-10 resize-none`}
              />
            </div>
            <p className="text-[10px] text-muted-foreground text-right mt-1">
              {additionalRequirements.length}/1500
            </p>
          </div>

          {slowServer && submitting && (
            <p className="text-[11px] font-bold text-primary text-center animate-pulse">
              Waking up server, please hold on a moment...
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-foreground text-background py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-md disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Submitting Enquiry...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" /> Submit Enquiry
              </>
            )}
          </button>
        </form>
      )}
    </ModalShell>
  );
};

const CallbackRequestModal = ({
  isOpen,
  defaultReason,
  onClose,
}: {
  isOpen: boolean;
  defaultReason: string;
  onClose: () => void;
}) => {
  const [customerName, setCustomerName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [preferredTime, setPreferredTime] = useState<string>(CALLBACK_TIME_SLOTS[0]);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [slowServer, setSlowServer] = useState(false);
  const [success, setSuccess] = useState<SuccessPayload | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCustomerName("");
      setMobileNumber("");
      setPreferredTime(CALLBACK_TIME_SLOTS[0]);
      setReason(defaultReason);
      setErrors({});
      setSubmitError(null);
      setSubmitting(false);
      setSlowServer(false);
      setSuccess(null);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen, defaultReason]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (customerName.trim().length < 2) {
      next.customerName = "Please enter your name (at least 2 characters).";
    }
    const mobileErr = validateMobileNumber(mobileNumber);
    if (mobileErr) {
      next.mobileNumber = mobileErr;
    }
    if (!CALLBACK_TIME_SLOTS.includes(preferredTime as (typeof CALLBACK_TIME_SLOTS)[number])) {
      next.preferredTime = "Please choose a preferred callback time slot.";
    }
    if (reason.length > 1500) {
      next.reason = "Maximum 1,500 characters allowed.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    setSlowServer(false);
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    const slowId = window.setTimeout(() => setSlowServer(true), 3500);

    try {
      const res = await fetch(`${API_BASE_URL}/api/callback-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          customer_name: customerName.trim(),
          mobile_number: normalizeMobileForApi(mobileNumber),
          preferred_callback_time: preferredTime,
          reason: reason.trim() || null,
        }),
      });

      if (!res.ok) {
        const message = await extractApiError(res);
        setSubmitError(message);
        return;
      }

      const data = await res.json();
      setSuccess({
        id: String(data.id || ""),
        message:
          data.message ||
          "Thank you! Your callback request has been received. We will call you at your preferred time.",
        summary: [
          { label: "Customer", value: customerName.trim() },
          { label: "Mobile", value: normalizeMobileForApi(mobileNumber) },
          { label: "Preferred Time", value: preferredTime },
        ],
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setSubmitError(
          "The server took too long to respond. Please try again or call us directly."
        );
      } else {
        setSubmitError(
          "Unable to connect to the server. Please check your internet connection and try again."
        );
      }
      console.error("Callback submission error:", err);
    } finally {
      window.clearTimeout(timeoutId);
      window.clearTimeout(slowId);
      setSubmitting(false);
      setSlowServer(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      isSubmitting={submitting}
      title="Request a Callback"
      subtitle="Pick a convenient time and our team will call you back (Mon – Sat)."
      icon={<PhoneCall className="w-5 h-5" />}
    >
      {success ? (
        <SuccessView payload={success} onClose={onClose} />
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {submitError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div>
            <label htmlFor="callback-name" className={labelClass}>
              Customer Name *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="callback-name"
                type="text"
                autoComplete="name"
                placeholder="Your full name"
                value={customerName}
                disabled={submitting}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (errors.customerName) {
                    setErrors((prev) => ({ ...prev, customerName: "" }));
                  }
                }}
                className={`${inputBaseClass} pl-10`}
              />
            </div>
            {errors.customerName && (
              <p className={errorTextClass}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.customerName}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="callback-mobile" className={labelClass}>
              Mobile Number *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="callback-mobile"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="e.g. 98765 43210"
                value={mobileNumber}
                disabled={submitting}
                onChange={(e) => {
                  setMobileNumber(e.target.value);
                  if (errors.mobileNumber) {
                    setErrors((prev) => ({ ...prev, mobileNumber: "" }));
                  }
                }}
                className={`${inputBaseClass} pl-10`}
              />
            </div>
            {errors.mobileNumber && (
              <p className={errorTextClass}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.mobileNumber}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="callback-time" className={labelClass}>
              Preferred Callback Time *
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="callback-time"
                value={preferredTime}
                disabled={submitting}
                onChange={(e) => {
                  setPreferredTime(e.target.value);
                  if (errors.preferredTime) {
                    setErrors((prev) => ({ ...prev, preferredTime: "" }));
                  }
                }}
                className={`${inputBaseClass} pl-10 appearance-none cursor-pointer`}
              >
                {CALLBACK_TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5 font-medium">
              Business Hours: Mon – Sat, 09:30 AM – 07:30 PM (Sunday Holiday)
            </p>
            {errors.preferredTime && (
              <p className={errorTextClass}>
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {errors.preferredTime}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="callback-reason" className={labelClass}>
              Reason for Calling (Optional)
            </label>
            <div className="relative">
              <MessageSquare className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3.5 pointer-events-none" />
              <textarea
                id="callback-reason"
                rows={3}
                maxLength={1500}
                placeholder="Tell us what equipment or custom order you'd like to discuss."
                value={reason}
                disabled={submitting}
                onChange={(e) => setReason(e.target.value)}
                className={`${inputBaseClass} pl-10 resize-none`}
              />
            </div>
            <p className="text-[10px] text-muted-foreground text-right mt-1">
              {reason.length}/1500
            </p>
          </div>

          {slowServer && submitting && (
            <p className="text-[11px] font-bold text-primary text-center animate-pulse">
              Waking up server, please hold on a moment...
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-foreground text-background py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-md disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Sending Request...
              </>
            ) : (
              <>
                <PhoneCall className="w-4 h-4" /> Request Callback
              </>
            )}
          </button>
        </form>
      )}
    </ModalShell>
  );
};

export const CustomerRequestProvider = ({
  children,
  productOptions = [],
  autoOpenOnLoad = false,
}: {
  children: React.ReactNode;
  productOptions?: string[];
  autoOpenOnLoad?: boolean;
}) => {
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryProductName, setEnquiryProductName] = useState("");
  const [callbackOpen, setCallbackOpen] = useState(false);
  const [callbackReason, setCallbackReason] = useState("");
  const autoTimerRef = useRef<number | null>(null);

  const markWelcomeShown = useCallback(() => {
    try {
      sessionStorage.setItem(WELCOME_ENQUIRY_SESSION_KEY, "1");
    } catch {
      // Ignore storage restrictions
    }
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const openEnquiryModal = useCallback(
    (productName = "") => {
      markWelcomeShown();
      setEnquiryProductName(productName);
      setEnquiryOpen(true);
    },
    [markWelcomeShown]
  );

  const openCallbackModal = useCallback(
    (defaultReason = "") => {
      markWelcomeShown();
      setCallbackReason(defaultReason);
      setCallbackOpen(true);
    },
    [markWelcomeShown]
  );

  useEffect(() => {
    if (!autoOpenOnLoad) return;
    try {
      if (sessionStorage.getItem(WELCOME_ENQUIRY_SESSION_KEY)) return;
    } catch {
      // Proceed even if sessionStorage is unavailable
    }

    autoTimerRef.current = window.setTimeout(() => {
      markWelcomeShown();
      setEnquiryProductName("");
      setEnquiryOpen(true);
    }, 1200);

    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [autoOpenOnLoad, markWelcomeShown]);

  return (
    <CustomerRequestContext.Provider
      value={{ openEnquiryModal, openCallbackModal }}
    >
      {children}
      <ProductEnquiryModal
        isOpen={enquiryOpen}
        productName={enquiryProductName}
        productOptions={productOptions}
        onClose={() => setEnquiryOpen(false)}
      />
      <CallbackRequestModal
        isOpen={callbackOpen}
        defaultReason={callbackReason}
        onClose={() => setCallbackOpen(false)}
      />
    </CustomerRequestContext.Provider>
  );
};

