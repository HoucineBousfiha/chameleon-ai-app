// Shared by the app and the server so payment errors are tagged the same way in
// both Sentry projects. No SDK imports here.

export type PaymentProvider = "revenuecat";

export type PaymentOperation =
  | "configure"
  | "identify"
  | "fetch_offerings"
  | "purchase"
  | "restore"
  | "entitlement_check"
  | "webhook";

export interface PaymentErrorContext {
  operation: PaymentOperation;
  provider?: PaymentProvider;
  productId?: string;
  offeringId?: string;
  packageId?: string;
  entitlementId?: string;
}

interface ErrorWithCode {
  code?: unknown;
  readableErrorCode?: unknown;
  userCancelled?: unknown;
}

function asErrorWithCode(error: unknown): ErrorWithCode {
  return typeof error === "object" && error !== null ? (error as ErrorWithCode) : {};
}

// RevenueCat reports a user closing the store sheet as an error. It is not a bug.
// ("1" is PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR.)
export function isUserCancelledPurchase(error: unknown): boolean {
  const { userCancelled, code } = asErrorWithCode(error);
  return userCancelled === true || code === "1";
}

export function getPaymentErrorCode(error: unknown): string | undefined {
  const { readableErrorCode, code } = asErrorWithCode(error);
  if (typeof readableErrorCode === "string") return readableErrorCode;
  if (typeof code === "string" || typeof code === "number") return String(code);
  return undefined;
}

export function buildPaymentScope(error: unknown, context: PaymentErrorContext) {
  const provider = context.provider ?? "revenuecat";
  const errorCode = getPaymentErrorCode(error) ?? "unknown";

  return {
    tags: {
      feature: "payments",
      "payment.provider": provider,
      "payment.operation": context.operation,
      "payment.error_code": errorCode,
    },
    contexts: {
      payment: {
        provider,
        operation: context.operation,
        errorCode,
        productId: context.productId,
        offeringId: context.offeringId,
        packageId: context.packageId,
        entitlementId: context.entitlementId,
      },
    },
    // Group by what failed, not by stack trace, so each failure mode is one issue.
    fingerprint: ["payment", provider, context.operation, errorCode],
  };
}
