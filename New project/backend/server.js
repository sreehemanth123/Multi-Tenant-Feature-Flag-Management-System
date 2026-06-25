const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const TOKEN_SECRET = process.env.TOKEN_SECRET || "local-assignment-secret";
const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL || "super@byepo.com";
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || "super123";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    writeDb({
      organizations: [],
      users: [],
      roles: [
        { id: "role_super_admin", name: "SUPER_ADMIN" },
        { id: "role_org_admin", name: "ORG_ADMIN" },
        { id: "role_end_user", name: "END_USER" }
      ],
      featureFlags: []
    });
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, originalHash] = String(stored || "").split(":");
  if (!salt || !originalHash) return false;
  const attempted = hashPassword(password, salt).split(":")[1];
  return crypto.timingSafeEqual(Buffer.from(originalHash), Buffer.from(attempted));
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify({
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 8
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (payload.exp < Date.now()) return null;
  return payload;
}

function getAuth(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return verifyToken(token);
}

function requireRole(req, res, role) {
  const auth = getAuth(req);
  if (!auth || auth.role !== role) {
    sendJson(res, 401, { error: "Unauthorized" });
    return null;
  }
  return auth;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        req.destroy();
        reject(new Error("Body too large"));
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId
  };
}

function publicOrg(org) {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    createdAt: org.createdAt
  };
}

function publicFlag(flag) {
  return {
    id: flag.id,
    key: flag.key,
    description: flag.description || "",
    enabled: Boolean(flag.enabled),
    organizationId: flag.organizationId,
    createdAt: flag.createdAt,
    updatedAt: flag.updatedAt
  };
}

async function handleApi(req, res, url) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/api/super/login") {
    const body = await parseBody(req);
    if (body.email === SUPER_ADMIN_EMAIL && body.password === SUPER_ADMIN_PASSWORD) {
      return sendJson(res, 200, {
        token: signToken({ sub: "super_admin", role: "SUPER_ADMIN" }),
        user: { id: "super_admin", email: SUPER_ADMIN_EMAIL, role: "SUPER_ADMIN" }
      });
    }
    return sendJson(res, 401, { error: "Invalid super admin credentials" });
  }

  if (req.method === "GET" && url.pathname === "/api/super/organizations") {
    if (!requireRole(req, res, "SUPER_ADMIN")) return;
    const db = readDb();
    return sendJson(res, 200, { organizations: db.organizations.map(publicOrg) });
  }

  if (req.method === "POST" && url.pathname === "/api/super/organizations") {
    if (!requireRole(req, res, "SUPER_ADMIN")) return;
    const body = await parseBody(req);
    const name = String(body.name || "").trim();
    const slug = slugify(body.slug || name);
    if (!name || !slug) return sendJson(res, 400, { error: "Organization name is required" });

    const db = readDb();
    if (db.organizations.some(org => org.slug === slug)) {
      return sendJson(res, 409, { error: "Organization slug already exists" });
    }

    const org = { id: id("org"), name, slug, createdAt: new Date().toISOString() };
    db.organizations.push(org);
    writeDb(db);
    return sendJson(res, 201, { organization: publicOrg(org) });
  }

  if (req.method === "GET" && url.pathname === "/api/organizations") {
    const db = readDb();
    return sendJson(res, 200, { organizations: db.organizations.map(publicOrg) });
  }

  if (req.method === "POST" && url.pathname === "/api/admin/signup") {
    const body = await parseBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const organizationSlug = slugify(body.organizationSlug);
    if (!name || !email || password.length < 6 || !organizationSlug) {
      return sendJson(res, 400, { error: "Name, email, password of 6+ chars, and organization slug are required" });
    }

    const db = readDb();
    const org = db.organizations.find(item => item.slug === organizationSlug);
    if (!org) return sendJson(res, 404, { error: "Organization not found" });
    if (db.users.some(user => user.email === email)) {
      return sendJson(res, 409, { error: "Email already registered" });
    }

    const user = {
      id: id("user"),
      name,
      email,
      passwordHash: hashPassword(password),
      role: "ORG_ADMIN",
      organizationId: org.id,
      createdAt: new Date().toISOString()
    };
    db.users.push(user);
    writeDb(db);
    return sendJson(res, 201, {
      token: signToken({ sub: user.id, role: user.role, organizationId: user.organizationId }),
      user: publicUser(user),
      organization: publicOrg(org)
    });
  }

  if (req.method === "POST" && url.pathname === "/api/admin/login") {
    const body = await parseBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const db = readDb();
    const user = db.users.find(item => item.email === email && item.role === "ORG_ADMIN");
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return sendJson(res, 401, { error: "Invalid admin credentials" });
    }
    const org = db.organizations.find(item => item.id === user.organizationId);
    return sendJson(res, 200, {
      token: signToken({ sub: user.id, role: user.role, organizationId: user.organizationId }),
      user: publicUser(user),
      organization: org ? publicOrg(org) : null
    });
  }

  if (req.method === "GET" && url.pathname === "/api/admin/me") {
    const auth = requireRole(req, res, "ORG_ADMIN");
    if (!auth) return;
    const db = readDb();
    const user = db.users.find(item => item.id === auth.sub);
    const org = db.organizations.find(item => item.id === auth.organizationId);
    if (!user || !org) return sendJson(res, 404, { error: "Account not found" });
    return sendJson(res, 200, { user: publicUser(user), organization: publicOrg(org) });
  }

  if (req.method === "GET" && url.pathname === "/api/admin/flags") {
    const auth = requireRole(req, res, "ORG_ADMIN");
    if (!auth) return;
    const db = readDb();
    const flags = db.featureFlags
      .filter(flag => flag.organizationId === auth.organizationId)
      .sort((a, b) => a.key.localeCompare(b.key));
    return sendJson(res, 200, { featureFlags: flags.map(publicFlag) });
  }

  if (req.method === "POST" && url.pathname === "/api/admin/flags") {
    const auth = requireRole(req, res, "ORG_ADMIN");
    if (!auth) return;
    const body = await parseBody(req);
    const key = String(body.key || "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,64}$/.test(key)) {
      return sendJson(res, 400, { error: "Feature key must be 2-64 chars using lowercase letters, numbers, dot, underscore, or hyphen" });
    }

    const db = readDb();
    if (db.featureFlags.some(flag => flag.organizationId === auth.organizationId && flag.key === key)) {
      return sendJson(res, 409, { error: "Feature key already exists for this organization" });
    }
    const now = new Date().toISOString();
    const flag = {
      id: id("flag"),
      organizationId: auth.organizationId,
      key,
      description: String(body.description || "").trim(),
      enabled: Boolean(body.enabled),
      createdAt: now,
      updatedAt: now
    };
    db.featureFlags.push(flag);
    writeDb(db);
    return sendJson(res, 201, { featureFlag: publicFlag(flag) });
  }

  const flagMatch = url.pathname.match(/^\/api\/admin\/flags\/([^/]+)$/);
  if (flagMatch && req.method === "PUT") {
    const auth = requireRole(req, res, "ORG_ADMIN");
    if (!auth) return;
    const body = await parseBody(req);
    const db = readDb();
    const flag = db.featureFlags.find(item => item.id === flagMatch[1] && item.organizationId === auth.organizationId);
    if (!flag) return sendJson(res, 404, { error: "Feature flag not found" });

    if (body.key !== undefined) {
      const nextKey = String(body.key || "").trim().toLowerCase();
      if (!/^[a-z0-9._-]{2,64}$/.test(nextKey)) {
        return sendJson(res, 400, { error: "Feature key must be 2-64 chars using lowercase letters, numbers, dot, underscore, or hyphen" });
      }
      const duplicate = db.featureFlags.some(item =>
        item.id !== flag.id && item.organizationId === auth.organizationId && item.key === nextKey
      );
      if (duplicate) return sendJson(res, 409, { error: "Feature key already exists for this organization" });
      flag.key = nextKey;
    }
    if (body.description !== undefined) flag.description = String(body.description || "").trim();
    if (body.enabled !== undefined) flag.enabled = Boolean(body.enabled);
    flag.updatedAt = new Date().toISOString();
    writeDb(db);
    return sendJson(res, 200, { featureFlag: publicFlag(flag) });
  }

  if (flagMatch && req.method === "DELETE") {
    const auth = requireRole(req, res, "ORG_ADMIN");
    if (!auth) return;
    const db = readDb();
    const index = db.featureFlags.findIndex(item => item.id === flagMatch[1] && item.organizationId === auth.organizationId);
    if (index === -1) return sendJson(res, 404, { error: "Feature flag not found" });
    db.featureFlags.splice(index, 1);
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/api/public/check") {
    const body = await parseBody(req);
    const organizationSlug = slugify(body.organizationSlug);
    const featureKey = String(body.featureKey || "").trim().toLowerCase();
    if (!organizationSlug || !featureKey) {
      return sendJson(res, 400, { error: "Organization slug and feature key are required" });
    }
    const db = readDb();
    const org = db.organizations.find(item => item.slug === organizationSlug);
    if (!org) return sendJson(res, 404, { error: "Organization not found" });
    const flag = db.featureFlags.find(item => item.organizationId === org.id && item.key === featureKey);
    return sendJson(res, 200, {
      organization: publicOrg(org),
      featureKey,
      enabled: Boolean(flag && flag.enabled),
      found: Boolean(flag)
    });
  }

  return sendJson(res, 404, { error: "API route not found" });
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  const routeMap = {
    "/": "/super-admin/index.html",
    "/super-admin": "/super-admin/index.html",
    "/admin": "/admin/index.html",
    "/user": "/user/index.html"
  };
  pathname = routeMap[pathname] || pathname;

  const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      return await handleApi(req, res, url);
    }
    return serveStatic(req, res, url);
  } catch (error) {
    return sendJson(res, 500, { error: error.message || "Server error" });
  }
});

ensureDb();
server.listen(PORT, () => {
  console.log(`Feature flag system running at http://localhost:${PORT}`);
  console.log(`Super Admin: http://localhost:${PORT}/super-admin`);
  console.log(`Admin:       http://localhost:${PORT}/admin`);
  console.log(`End User:   http://localhost:${PORT}/user`);
});
