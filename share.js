/* ============================================================
   Trip sharing: encode the active trip into a URL fragment, and
   decode an incoming one. Uses the browser's gzip CompressionStream
   when available (shorter links), with a plain-base64 fallback.

   Link format:  <page-url>#trip=<flag><base64url payload>
   where <flag> is "g" (gzip) or "p" (plain JSON).
   ============================================================ */

/* ---- base64url helpers (URL-safe, no padding) ---- */

function bytesToBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/* ---- gzip via CompressionStream (async), with feature check ---- */

function hasCompression() {
  return typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";
}

async function gzip(uint8) {
  const cs = new CompressionStream("gzip");
  const stream = new Blob([uint8]).stream().pipeThrough(cs);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

async function gunzip(uint8) {
  const ds = new DecompressionStream("gzip");
  const stream = new Blob([uint8]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

/* ---- Public: encode a trip object to a payload string ---- */

async function encodeTripPayload(tripObj) {
  const json = JSON.stringify(tripObj);
  const utf8 = new TextEncoder().encode(json);
  if (hasCompression()) {
    try {
      const gz = await gzip(utf8);
      return "g" + bytesToBase64Url(gz);
    } catch (e) {
      /* fall through to plain */
    }
  }
  return "p" + bytesToBase64Url(utf8);
}

async function decodeTripPayload(payload) {
  if (!payload || payload.length < 2) throw new Error("Empty share payload.");
  const flag = payload[0];
  const body = payload.slice(1);
  const bytes = base64UrlToBytes(body);
  let utf8;
  if (flag === "g") {
    if (!hasCompression()) throw new Error("This browser can't read a compressed share link.");
    utf8 = await gunzip(bytes);
  } else if (flag === "p") {
    utf8 = bytes;
  } else {
    throw new Error("Unrecognised share link format.");
  }
  const json = new TextDecoder().decode(utf8);
  return JSON.parse(json);
}

/* ---- Build the full share URL for a trip ---- */

async function buildShareUrl(tripObj) {
  const payload = await encodeTripPayload(tripObj);
  // Base URL without any existing hash/query, so re-sharing stays clean.
  const base = location.origin + location.pathname;
  return base + "#trip=" + payload;
}

/* ---- Read an incoming trip from the current URL, if any ---- */

async function readIncomingTrip() {
  const hash = location.hash || "";
  const m = hash.match(/[#&]trip=([^&]+)/);
  if (!m) return null;
  try {
    const tripObj = await decodeTripPayload(m[1]);
    return tripObj;
  } catch (e) {
    console.warn("Could not decode shared trip", e);
    return { __error: e.message };
  }
}

/* Remove the #trip=... fragment from the address bar after handling it. */
function clearShareHash() {
  history.replaceState(null, "", location.origin + location.pathname);
}

window.TripShare = {
  buildShareUrl,
  readIncomingTrip,
  clearShareHash,
};
