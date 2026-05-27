const required = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const PROJECT_NAME = process.env.CLOUDFLARE_PROJECT_NAME || "realtime-converter";
const PRODUCTION_BRANCH = process.env.PRODUCTION_BRANCH || "main";
const CUSTOM_DOMAIN = process.env.CUSTOM_DOMAIN || "calc.2025178.xyz";
const ZONE_NAME = process.env.CLOUDFLARE_ZONE_NAME || "2025178.xyz";
const ZONE_ID_FROM_ENV = process.env.CLOUDFLARE_ZONE_ID || "";

const CF_API = "https://api.cloudflare.com/client/v4";

function headers(extra = {}) {
  return {
    Authorization: `Bearer ${API_TOKEN}`,
    "Content-Type": "application/json",
    ...extra
  };
}

async function cfFetch(path, options = {}) {
  const url = `${CF_API}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: headers(options.headers || {})
  });

  let payload;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  return { res, payload, url };
}

function assertSuccess(payload, fallbackMessage) {
  if (payload?.success) return payload.result;
  const details = payload?.errors?.map((e) => `${e.code || "ERR"}: ${e.message}`).join("; ");
  throw new Error(`${fallbackMessage}${details ? ` — ${details}` : ""}`);
}

async function getProject() {
  const { res, payload } = await cfFetch(
    `/accounts/${ACCOUNT_ID}/pages/projects/${encodeURIComponent(PROJECT_NAME)}`
  );

  if (res.status === 404) return null;
  return assertSuccess(payload, `Failed to read Pages project ${PROJECT_NAME}`);
}

async function ensureProject() {
  const existing = await getProject();
  if (existing) {
    console.log(`Pages project exists: ${PROJECT_NAME}`);
    return existing;
  }

  console.log(`Creating Pages project: ${PROJECT_NAME}`);
  const { payload } = await cfFetch(`/accounts/${ACCOUNT_ID}/pages/projects`, {
    method: "POST",
    body: JSON.stringify({
      name: PROJECT_NAME,
      production_branch: PRODUCTION_BRANCH
    })
  });

  return assertSuccess(payload, `Failed to create Pages project ${PROJECT_NAME}`);
}

async function getPagesDomain() {
  const { res, payload } = await cfFetch(
    `/accounts/${ACCOUNT_ID}/pages/projects/${encodeURIComponent(PROJECT_NAME)}/domains/${encodeURIComponent(CUSTOM_DOMAIN)}`
  );

  if (res.status === 404) return null;
  return assertSuccess(payload, `Failed to read Pages custom domain ${CUSTOM_DOMAIN}`);
}

async function ensurePagesDomain() {
  const existing = await getPagesDomain();
  if (existing) {
    console.log(`Pages custom domain exists: ${CUSTOM_DOMAIN} (${existing.status})`);
    return existing;
  }

  console.log(`Adding Pages custom domain: ${CUSTOM_DOMAIN}`);
  const { payload } = await cfFetch(
    `/accounts/${ACCOUNT_ID}/pages/projects/${encodeURIComponent(PROJECT_NAME)}/domains`,
    {
      method: "POST",
      body: JSON.stringify({ name: CUSTOM_DOMAIN })
    }
  );

  return assertSuccess(payload, `Failed to add Pages custom domain ${CUSTOM_DOMAIN}`);
}

async function getZoneId() {
  if (ZONE_ID_FROM_ENV) return ZONE_ID_FROM_ENV;

  const { payload } = await cfFetch(`/zones?name=${encodeURIComponent(ZONE_NAME)}`);
  const result = assertSuccess(payload, `Failed to find Cloudflare zone ${ZONE_NAME}`);
  const zone = result?.[0];

  if (!zone?.id) {
    throw new Error(`Zone not found in this Cloudflare account: ${ZONE_NAME}`);
  }

  return zone.id;
}

async function listDnsRecords(zoneId) {
  const { payload } = await cfFetch(
    `/zones/${zoneId}/dns_records?name=${encodeURIComponent(CUSTOM_DOMAIN)}&per_page=100`
  );
  return assertSuccess(payload, `Failed to list DNS records for ${CUSTOM_DOMAIN}`);
}

async function ensureDnsRecord(project) {
  const zoneId = await getZoneId();
  const target = project?.subdomain || `${PROJECT_NAME}.pages.dev`;
  const records = await listDnsRecords(zoneId);

  const conflicting = records.filter((record) => record.type !== "CNAME");
  if (conflicting.length > 0) {
    throw new Error(
      `Cannot create CNAME for ${CUSTOM_DOMAIN}: found conflicting non-CNAME records: ` +
        conflicting.map((r) => `${r.type}:${r.content}`).join(", ") +
        `. Remove or change them first.`
    );
  }

  const cname = records.find((record) => record.type === "CNAME");
  const body = {
    type: "CNAME",
    name: CUSTOM_DOMAIN,
    content: target,
    ttl: 1,
    proxied: true,
    comment: `Managed by GitHub Actions for Cloudflare Pages project ${PROJECT_NAME}`
  };

  if (cname) {
    if (cname.content === target && cname.proxied === true) {
      console.log(`DNS CNAME is already correct: ${CUSTOM_DOMAIN} -> ${target}`);
      return cname;
    }

    console.log(`Updating DNS CNAME: ${CUSTOM_DOMAIN} -> ${target}`);
    const { payload } = await cfFetch(`/zones/${zoneId}/dns_records/${cname.id}`, {
      method: "PUT",
      body: JSON.stringify(body)
    });
    return assertSuccess(payload, `Failed to update DNS CNAME ${CUSTOM_DOMAIN}`);
  }

  console.log(`Creating DNS CNAME: ${CUSTOM_DOMAIN} -> ${target}`);
  const { payload } = await cfFetch(`/zones/${zoneId}/dns_records`, {
    method: "POST",
    body: JSON.stringify(body)
  });
  return assertSuccess(payload, `Failed to create DNS CNAME ${CUSTOM_DOMAIN}`);
}

const project = await ensureProject();
const domain = await ensurePagesDomain();
await ensureDnsRecord(project);

console.log("Cloudflare setup complete.");
console.log(`Project: ${PROJECT_NAME}`);
console.log(`Pages URL: https://${project.subdomain || `${PROJECT_NAME}.pages.dev`}`);
console.log(`Custom domain: https://${CUSTOM_DOMAIN}`);
console.log(`Domain status: ${domain.status}`);
