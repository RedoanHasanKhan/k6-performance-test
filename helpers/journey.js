import http from "k6/http";
import { check, group, sleep } from "k6";

/**
 * Extract the __RequestVerificationToken value from the login page HTML.
 * Nop.Commerce embeds it as a hidden input:
 *   <input name="__RequestVerificationToken" type="hidden" value="..." />
 *
 * @param {string} html - The raw HTML body of the GET /login response.
 * @returns {string|null} The token value, or null if not found.
 */
function extractAntiforgeryToken(html) {
  if (!html || typeof html !== "string") {
    return null;
  }
  // Match the hidden input and capture the value attribute.
  // The token is a base64-like string that may contain underscores, hyphens, and dots.
  const tokenRegex = /name=["']__RequestVerificationToken["'][^>]+value=["']([^"']+)["']/i;
  const match = html.match(tokenRegex);
  if (match && match[1]) {
    return match[1];
  }
  return null;
}

/**
 * Run the full authenticated shopping journey on othoba.com.
 *
 * Journey steps (in order):
 *   1. GET  /login?returnUrl=%2F          — load login page, extract antiforgery token
 *   2. POST /login                        — submit credentials (x-www-form-urlencoded)
 *   3. GET  /                              — homepage
 *   4. GET  /pran-full-cream-milk-powder-500gm-oex00159 — product detail page
 *   5. GET  /ts/search/dettol%20soap%20125gm?t=t&q=dettol%20soap%20125gm — search results
 *   6. POST /addproducttocart/details/478863/1 — add to cart (body: only token)
 *   7. GET  /cart                          — view cart
 *   8. GET  /logout                        — logout (expect 302, redirects:0)
 *
 * Credentials are read from __ENV.PHONE_OR_EMAIL and __ENV.PASSWORD.
 * If either is missing, the function throws immediately (fail loudly).
 *
 * @param {string} baseUrl       - The base URL (e.g. "https://othoba.com").
 * @param {string} phoneOrEmail  - The shopper's phone or email.
 * @param {string} password      - The shopper's password.
 */
export function runJourney(baseUrl, phoneOrEmail, password) {
  // --- Fail loudly if credentials are not provided ---
  if (!phoneOrEmail || phoneOrEmail.trim() === "") {
    throw new Error(
      "PHONE_OR_EMAIL is not set. Provide it via --env PHONE_OR_EMAIL=... at runtime.",
    );
  }
  if (!password || password.trim() === "") {
    throw new Error("PASSWORD is not set. Provide it via --env PASSWORD=... at runtime.");
  }

  const loginUrl = `${baseUrl}/login?returnUrl=%2F`;
  const loginSubmitUrl = `${baseUrl}/login`;
  const homeUrl = `${baseUrl}/`;
  const productUrl = `${baseUrl}/pran-full-cream-milk-powder-500gm-oex00159`;
  const searchUrl = `${baseUrl}/ts/search/dettol%20soap%20125gm?t=t&q=dettol%20soap%20125gm`;
  const addToCartUrl = `${baseUrl}/addproducttocart/details/478863/1`;
  const cartUrl = `${baseUrl}/cart`;
  const logoutUrl = `${baseUrl}/logout`;

  // =====================================================================
  // STEP 1: GET /login — load login page and extract antiforgery token
  // =====================================================================
  group("login_page", () => {
    const res = http.get(loginUrl);

    // Check 1: login page loaded (HTTP 200)
    check(res, {
      "login page loaded (200)": (r) => r.status === 200,
    });

    // Check 2: antiforgery token was extracted (non-null) — separate from
    // the "login page loaded" check so a missing token is caught immediately
    // rather than surfacing later as a mysterious downstream failure.
    const token = extractAntiforgeryToken(res.body);
    check(token, {
      "antiforgery token extracted (non-null)": (t) =>
        t !== null && t !== undefined && t.length > 0,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 2: POST /login — submit credentials
  // =====================================================================
  group("login_submit", () => {
    // Re-fetch the login page to get a fresh token (the previous group's
    // res object is not accessible here, so we re-extract).
    const loginPageRes = http.get(loginUrl);
    const token = extractAntiforgeryToken(loginPageRes.body);

    // Safety: if token is null, the login will silently fail.
    // The check below will catch this.
    check(token, {
      "login token present before POST (non-null)": (t) =>
        t !== null && t !== undefined && t.length > 0,
    });

    const loginPayload = {
      PhoneOrEmail: phoneOrEmail,
      Password: password,
      RememberMe: "false",
      __RequestVerificationToken: token,
    };

    const params = {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    };

    const res = http.post(loginSubmitUrl, loginPayload, params);

    check(res, {
      "login POST returned 200": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 3: GET / — homepage
  // =====================================================================
  group("homepage", () => {
    const res = http.get(homeUrl);

    check(res, {
      "homepage loaded (200)": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 4: GET /pran-full-cream-milk-powder-500gm-oex00159 — product detail
  // =====================================================================
  group("product_detail", () => {
    const res = http.get(productUrl);

    check(res, {
      "product detail page loaded (200)": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 5: GET /ts/search/dettol%20soap%20125gm?t=t&q=dettol%20soap%20125gm — search
  // =====================================================================
  group("search", () => {
    const res = http.get(searchUrl);

    check(res, {
      "search results loaded (200)": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 6: POST /addproducttocart/details/478863/1 — add to cart
  // Body contains ONLY __RequestVerificationToken (product ID and quantity
  // are encoded in the URL path, not the body).
  // =====================================================================
  group("add_to_cart", () => {
    // Re-fetch login page to get a fresh antiforgery token for the add-to-cart POST.
    const loginPageRes = http.get(loginUrl);
    const token = extractAntiforgeryToken(loginPageRes.body);

    check(token, {
      "add-to-cart token present (non-null)": (t) => t !== null && t !== undefined && t.length > 0,
    });

    // Body: only __RequestVerificationToken
    const addToCartPayload = {
      __RequestVerificationToken: token,
    };

    const params = {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
    };

    const res = http.post(addToCartUrl, addToCartPayload, params);

    check(res, {
      "add to cart returned 200": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 7: GET /cart — view cart
  // =====================================================================
  group("view_cart", () => {
    const res = http.get(cartUrl);

    check(res, {
      "cart page loaded (200)": (r) => r.status === 200,
    });

    sleep(1);
  });

  // =====================================================================
  // STEP 8: GET /logout — logout
  // Set redirects:0 in request params, expect HTTP 302 (not 200) as success.
  // =====================================================================
  group("logout", () => {
    const params = {
      redirects: 0,
    };

    const res = http.get(logoutUrl, params);

    check(res, {
      "logout returned 302 (redirect)": (r) => r.status === 302,
    });

    sleep(1);
  });
}
