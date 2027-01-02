const prefix = "club:pending-payment:";

export function paymentKey(userId: string, assessmentId: string) {
  return prefix + userId + ":" + assessmentId;
}

export function pendingPayment(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function clearPendingPayments() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be disabled. Sign-out must still complete.
  }
}

export function forgetPayment(key: string, id: string) {
  if (pendingPayment(key) === id) sessionStorage.removeItem(key);
}
