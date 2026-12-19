export type DependencyState = "configured" | "missing";

export interface RuntimeReadiness {
  application: "barkalmo-connect";
  status: "ready" | "setup-required";
  checkedAt: string;
  dependencies: {
    centralAccount: DependencyState;
    database: DependencyState;
    mediaStorage: DependencyState;
    malwareScanner: DependencyState;
  };
}

function configured(names: readonly string[]): DependencyState {
  return names.every(name => {
    const value = process.env[name];
    return typeof value === "string" && value.trim().length > 0;
  }) ? "configured" : "missing";
}

/**
 * Reports only whether required server-side configuration exists.
 * Never returns secret values, connection strings or endpoints.
 * Presence is not proof that a dependency is reachable or correctly configured.
 */
export function getRuntimeReadiness(now = new Date()): RuntimeReadiness {
  const dependencies = {
    centralAccount: configured([
      "CONNECT_OIDC_ISSUER",
      "CONNECT_OIDC_CLIENT_ID",
      "CONNECT_OIDC_REDIRECT_URI",
      "CONNECT_OIDC_AUDIENCE"
    ]),
    database: configured(["CONNECT_DATABASE_URL"]),
    mediaStorage: configured([
      "CONNECT_S3_ENDPOINT",
      "CONNECT_S3_REGION",
      "CONNECT_S3_BUCKET",
      "CONNECT_S3_ACCESS_KEY_ID",
      "CONNECT_S3_SECRET_ACCESS_KEY"
    ]),
    malwareScanner: configured([
      "CONNECT_BOUNCER_API_URL",
      "CONNECT_BOUNCER_API_KEY",
      "CONNECT_BOUNCER_WEBHOOK_SECRET"
    ])
  };
  const ready = Object.values(dependencies).every(value => value === "configured");
  return {
    application: "barkalmo-connect",
    status: ready ? "ready" : "setup-required",
    checkedAt: now.toISOString(),
    dependencies
  };
}
