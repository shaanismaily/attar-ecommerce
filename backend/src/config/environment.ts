import dotenv from "dotenv";

// Isolated tests set their own process-local configuration before importing
// the app. Never load a developer's .env in those processes: doing so could
// make a test's disconnected-database path target a real database.
if (process.env.NODE_ENV !== "test") {
  dotenv.config();
}

export const DEFAULT_MONGODB_DB_NAME = "ismailyattar";

type DeploymentEnvironment = "development" | "test" | "staging" | "production";
type SameSite = "lax" | "strict" | "none";

export type RuntimeConfig = {
  nodeEnvironment: string;
  deploymentEnvironment: DeploymentEnvironment;
  mongo: {
    uri: string | undefined;
    dbName: string;
    allowedHosts: string[];
    autoIndex: boolean;
  };
  cors: {
    allowedOrigins: string[];
  };
  auth: {
    accessTokenSecret: string | undefined;
    accessTokenExpiry: string | undefined;
    refreshTokenSecret: string | undefined;
    refreshTokenExpiry: string | undefined;
  };
  cookies: {
    secure: boolean;
    sameSite: SameSite;
    domain: string | undefined;
  };
  cloudinary: {
    cloudName: string | undefined;
    apiKey: string | undefined;
    apiSecret: string | undefined;
    uploadFolder: string;
  };
  shipping: {
    flatRatePaise: number;
    freeThresholdPaise: number | undefined;
    allowFreeShipping: boolean;
    serviceableCountries: string[];
    serviceableStates: string[] | "*";
  };
  trustProxy: number | boolean;
};

type Environment = Record<string, string | undefined>;

const deploymentEnvironments = new Set<DeploymentEnvironment>([
  "development",
  "test",
  "staging",
  "production",
]);

const trim = (value: string | undefined) => value?.trim() || undefined;

const getRequired = (environment: Environment, key: string) => {
  const value = trim(environment[key]);

  if (!value) {
    throw new Error(`${key} must be configured`);
  }

  return value;
};

const parseBoolean = (
  value: string | undefined,
  key: string,
  fallback: boolean
) => {
  const normalized = trim(value)?.toLowerCase();

  if (normalized === undefined) return fallback;
  if (normalized === "true") return true;
  if (normalized === "false") return false;

  throw new Error(`${key} must be true or false`);
};

const parseNonNegativeInteger = (
  value: string | undefined,
  key: string,
  fallback: number | undefined
) => {
  const normalized = trim(value);

  if (normalized === undefined) return fallback;

  const parsed = Number(normalized);

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${key} must be a non-negative whole number of paise`);
  }

  return parsed;
};

const parseCsv = (value: string | undefined, key: string) => {
  const values = (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (values.some((item) => item.includes(","))) {
    throw new Error(`${key} contains an invalid value`);
  }

  return [...new Set(values)];
};

const normalizeDeliveryArea = (value: string) => value.trim().toLocaleLowerCase("en-IN");

const parseCorsOrigins = (
  value: string | undefined,
  requireOrigins: boolean
) => {
  const origins = parseCsv(value, "CORS_ORIGIN");

  if (requireOrigins && origins.length === 0) {
    throw new Error("CORS_ORIGIN must list one or more deployed frontend origins");
  }

  return origins.map((origin) => {
    if (origin === "*") {
      throw new Error("CORS_ORIGIN must not use a wildcard when credentials are enabled");
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("CORS_ORIGIN contains an invalid origin");
    }

    if (parsed.origin !== origin.replace(/\/$/, "")) {
      throw new Error("CORS_ORIGIN entries must be bare origins without paths");
    }

    return parsed.origin;
  });
};

const parseMongoHosts = (uri: string) => {
  const authority = uri.replace(/^mongodb(?:\+srv)?:\/\//, "").split("/")[0];
  const hostList = authority.split("@").at(-1)?.split(",") ?? [];
  const hosts = hostList
    .map((host) => host.trim().replace(/^\[/, "").replace(/\].*$/, ""))
    .map((host) => host.replace(/:\d+$/, "").toLowerCase())
    .filter(Boolean);

  if (hosts.length === 0) {
    throw new Error("MONGODB_URI must contain at least one MongoDB host");
  }

  return hosts;
};

const getMongoUriDatabaseName = (uri: string) => {
  const withoutScheme = uri.replace(/^mongodb(?:\+srv)?:\/\//, "");
  const slashIndex = withoutScheme.indexOf("/");

  if (slashIndex === -1) return undefined;

  const path = withoutScheme.slice(slashIndex + 1).split("?")[0];

  if (!path) return undefined;

  try {
    return decodeURIComponent(path);
  } catch {
    throw new Error("MONGODB_URI has an invalid database-name path");
  }
};

const validateDatabaseName = (databaseName: string) => {
  if (
    databaseName.length > 63 ||
    /[\\/."$*<>:|?\u0000]/.test(databaseName)
  ) {
    throw new Error("MONGODB_DB_NAME is not a valid MongoDB database name");
  }
};

const validateCloudinaryFolder = (folder: string) => {
  if (!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(folder)) {
    throw new Error("CLOUDINARY_UPLOAD_FOLDER may contain only safe folder segments");
  }
};

const parseTrustProxy = (value: string | undefined): number | boolean => {
  const normalized = trim(value)?.toLowerCase();

  if (normalized === undefined || normalized === "false" || normalized === "0") {
    return false;
  }

  if (normalized === "true") return true;

  const hops = Number(normalized);
  if (Number.isSafeInteger(hops) && hops >= 1 && hops <= 10) return hops;

  throw new Error("TRUST_PROXY must be false, true, or a hop count from 1 to 10");
};

export const createRuntimeConfig = (
  environment: Environment = process.env
): RuntimeConfig => {
  const nodeEnvironment = trim(environment.NODE_ENV) ?? "development";
  const configuredDeploymentEnvironment = trim(environment.DEPLOYMENT_ENVIRONMENT);
  const deploymentEnvironment = (configuredDeploymentEnvironment ??
    (nodeEnvironment === "test" ? "test" : "development")) as DeploymentEnvironment;

  if (!deploymentEnvironments.has(deploymentEnvironment)) {
    throw new Error("DEPLOYMENT_ENVIRONMENT must be development, test, staging, or production");
  }

  if (nodeEnvironment === "production" && !configuredDeploymentEnvironment) {
    throw new Error("DEPLOYMENT_ENVIRONMENT must be explicit when NODE_ENV=production");
  }

  if (
    nodeEnvironment === "production" &&
    deploymentEnvironment !== "staging" &&
    deploymentEnvironment !== "production"
  ) {
    throw new Error(
      "DEPLOYMENT_ENVIRONMENT must be staging or production when NODE_ENV=production"
    );
  }

  const isDeployed =
    deploymentEnvironment === "staging" || deploymentEnvironment === "production";
  const mongoUri = trim(environment.MONGODB_URI);
  const explicitDatabaseName = trim(environment.MONGODB_DB_NAME);

  if (isDeployed && !mongoUri) {
    throw new Error("MONGODB_URI must be configured for a deployed environment");
  }

  if (isDeployed && !explicitDatabaseName) {
    throw new Error("MONGODB_DB_NAME must be explicitly configured for a deployed environment");
  }

  const dbName = explicitDatabaseName ?? DEFAULT_MONGODB_DB_NAME;
  validateDatabaseName(dbName);

  const allowedHosts = parseCsv(environment.MONGODB_ALLOWED_HOSTS, "MONGODB_ALLOWED_HOSTS")
    .map((host) => host.toLowerCase());

  if (isDeployed) {
    const databaseEnvironment = getRequired(
      environment,
      "MONGODB_DATABASE_ENVIRONMENT"
    );

    if (databaseEnvironment !== deploymentEnvironment) {
      throw new Error(
        "MONGODB_DATABASE_ENVIRONMENT must match DEPLOYMENT_ENVIRONMENT"
      );
    }

    if (deploymentEnvironment === "staging" && dbName === DEFAULT_MONGODB_DB_NAME) {
      throw new Error(
        "Staging must use a distinct MONGODB_DB_NAME rather than the production-compatible ismailyattar database"
      );
    }

    if (allowedHosts.length === 0) {
      throw new Error("MONGODB_ALLOWED_HOSTS must be configured for a deployed environment");
    }

    const configuredHosts = parseMongoHosts(mongoUri!);
    if (configuredHosts.some((host) => !allowedHosts.includes(host))) {
      throw new Error("MONGODB_URI host is not present in MONGODB_ALLOWED_HOSTS");
    }

    const uriDatabaseName = getMongoUriDatabaseName(mongoUri!);
    if (uriDatabaseName && uriDatabaseName !== dbName) {
      throw new Error("MONGODB_URI database name must match MONGODB_DB_NAME");
    }
  }

  const corsOrigins = parseCorsOrigins(environment.CORS_ORIGIN, isDeployed);
  if (isDeployed && corsOrigins.some((origin) => !origin.startsWith("https://"))) {
    throw new Error("Deployed CORS_ORIGIN entries must use HTTPS");
  }

  const accessTokenSecret = trim(environment.ACCESS_TOKEN_SECRET);
  const refreshTokenSecret = trim(environment.REFRESH_TOKEN_SECRET);
  const accessTokenExpiry = trim(environment.ACCESS_TOKEN_EXPIRY);
  const refreshTokenExpiry = trim(environment.REFRESH_TOKEN_EXPIRY);

  if (isDeployed) {
    for (const [key, value] of [
      ["ACCESS_TOKEN_SECRET", accessTokenSecret],
      ["REFRESH_TOKEN_SECRET", refreshTokenSecret],
      ["ACCESS_TOKEN_EXPIRY", accessTokenExpiry],
      ["REFRESH_TOKEN_EXPIRY", refreshTokenExpiry],
    ] as const) {
      if (!value) throw new Error(`${key} must be configured for a deployed environment`);
    }

    if (accessTokenSecret === refreshTokenSecret) {
      throw new Error("ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must differ");
    }

    if (accessTokenSecret!.length < 32 || refreshTokenSecret!.length < 32) {
      throw new Error("JWT secrets must be at least 32 characters in a deployed environment");
    }
  }

  const secureCookies = parseBoolean(environment.COOKIE_SECURE, "COOKIE_SECURE", isDeployed);
  const sameSite = (trim(environment.COOKIE_SAME_SITE)?.toLowerCase() ??
    (isDeployed ? "none" : "lax")) as SameSite;

  if (!["lax", "strict", "none"].includes(sameSite)) {
    throw new Error("COOKIE_SAME_SITE must be lax, strict, or none");
  }

  if (isDeployed && !secureCookies) {
    throw new Error("COOKIE_SECURE must be true for a deployed environment");
  }

  if (sameSite === "none" && !secureCookies) {
    throw new Error("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true");
  }

  const cookieDomain = trim(environment.COOKIE_DOMAIN);
  if (cookieDomain && /[/:\s]/.test(cookieDomain)) {
    throw new Error("COOKIE_DOMAIN must be a domain only, without scheme, path, or port");
  }

  const cloudName = trim(environment.CLOUDINARY_CLOUD_NAME);
  const cloudApiKey = trim(environment.CLOUDINARY_API_KEY);
  const cloudApiSecret = trim(environment.CLOUDINARY_API_SECRET);
  const uploadFolder = trim(environment.CLOUDINARY_UPLOAD_FOLDER) ?? "shaan-v1";
  validateCloudinaryFolder(uploadFolder);

  if (isDeployed && (!cloudName || !cloudApiKey || !cloudApiSecret)) {
    throw new Error("Cloudinary credentials must be configured for a deployed environment");
  }

  const flatRatePaise = parseNonNegativeInteger(
    environment.SHIPPING_FLAT_RATE_PAISE,
    "SHIPPING_FLAT_RATE_PAISE",
    isDeployed ? undefined : 0
  );
  const freeThresholdPaise = parseNonNegativeInteger(
    environment.SHIPPING_FREE_THRESHOLD_PAISE,
    "SHIPPING_FREE_THRESHOLD_PAISE",
    undefined
  );
  const allowFreeShipping = parseBoolean(
    environment.SHIPPING_ALLOW_FREE,
    "SHIPPING_ALLOW_FREE",
    false
  );

  if (flatRatePaise === undefined) {
    throw new Error("SHIPPING_FLAT_RATE_PAISE must be configured for a deployed environment");
  }

  if (
    isDeployed &&
    (flatRatePaise === 0 || freeThresholdPaise !== undefined) &&
    !allowFreeShipping
  ) {
    throw new Error(
      "Set SHIPPING_ALLOW_FREE=true to explicitly enable zero-rate or threshold-based free shipping"
    );
  }

  const serviceableCountries = parseCsv(
    environment.SHIPPING_SERVICEABLE_COUNTRIES,
    "SHIPPING_SERVICEABLE_COUNTRIES"
  ).map(normalizeDeliveryArea);
  const rawServiceableStates = trim(environment.SHIPPING_SERVICEABLE_STATES);
  const serviceableStates = rawServiceableStates === "*"
    ? "*"
    : parseCsv(rawServiceableStates, "SHIPPING_SERVICEABLE_STATES").map(normalizeDeliveryArea);

  if (isDeployed && serviceableCountries.length === 0) {
    throw new Error("SHIPPING_SERVICEABLE_COUNTRIES must be configured for a deployed environment");
  }

  if (isDeployed && (serviceableStates === "*" ? false : serviceableStates.length === 0)) {
    throw new Error(
      "SHIPPING_SERVICEABLE_STATES must be an explicit list or * for a deployed environment"
    );
  }

  return {
    nodeEnvironment,
    deploymentEnvironment,
    mongo: {
      uri: mongoUri,
      dbName,
      allowedHosts,
      autoIndex: parseBoolean(environment.MONGOOSE_AUTO_INDEX, "MONGOOSE_AUTO_INDEX", !isDeployed),
    },
    cors: { allowedOrigins: corsOrigins },
    auth: {
      accessTokenSecret,
      accessTokenExpiry,
      refreshTokenSecret,
      refreshTokenExpiry,
    },
    cookies: {
      secure: secureCookies,
      sameSite,
      domain: cookieDomain,
    },
    cloudinary: {
      cloudName,
      apiKey: cloudApiKey,
      apiSecret: cloudApiSecret,
      uploadFolder,
    },
    shipping: {
      flatRatePaise,
      freeThresholdPaise,
      allowFreeShipping,
      serviceableCountries,
      serviceableStates,
    },
    trustProxy: parseTrustProxy(environment.TRUST_PROXY),
  };
};

let runtimeConfig: RuntimeConfig | undefined;

export const getRuntimeConfig = () => {
  runtimeConfig ??= createRuntimeConfig();
  return runtimeConfig;
};
