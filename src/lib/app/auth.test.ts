import { describe, it, expect } from "vitest";
import { mapAuthError } from "./auth";

describe("auth errors", () => {
  it("tells a refused password from a lost connection", () => {
    expect(mapAuthError({ code: "same_password", message: "New password should be different from the old password." })).toBe("errSamePassword");
    expect(mapAuthError({ code: "weak_password", message: "Password is known to be weak" })).toBe("errWeak");
    expect(mapAuthError({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 })).toBe("network");
    expect(mapAuthError({ code: "validation_failed", message: "Unable to validate email address", status: 400 })).toBe("errUnexpected");
    expect(mapAuthError({ code: "user_already_exists" })).toBe("errExists");
    expect(mapAuthError({ code: "email_exists", message: "A user with this email address has already been registered" })).toBe("errExists");
  });
});
