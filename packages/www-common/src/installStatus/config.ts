const DAY_SECONDS = 24 * 60 * 60;

/**
 * The `InstallStatus.*` settings. Timestamps are Unix seconds and TTLs are seconds. Phase 1 runs
 * on the code constants in {@link defaultInstallStatusConfig}; turning a switch off means
 * redeploying the bundles that embed this module.
 */
export type InstallStatusConfig = {
  /** `InstallStatus.WriteEnabled`: off stops every write. */
  writeEnabled: boolean;
  /** `InstallStatus.MinTrustedUpdatedAt`: older values read as `unknown`. */
  minTrustedUpdatedAt: number;
  /** `InstallStatus.NotInstalledTtlSeconds`: after it, `not-installed` reads as `unknown`. */
  notInstalledTtlSeconds: number;
};

export const defaultInstallStatusConfig: Readonly<InstallStatusConfig> = {
  // Phase 1 soaks the cookie, so writes start with the bundle that ships this.
  writeEnabled: true,
  minTrustedUpdatedAt: 0,
  notInstalledTtlSeconds: 14 * DAY_SECONDS,
};

let current: Readonly<InstallStatusConfig> = defaultInstallStatusConfig;

const isSafeInteger = (value: unknown): value is number => Number.isSafeInteger(value);

const isPositiveInteger = (value: unknown): value is number => isSafeInteger(value) && value > 0;

// Overrides arrive unchecked, so a bad value falls back to its default instead of disabling the
// read rule or writing a cookie that never expires.
const sanitize = (config: Partial<InstallStatusConfig>): InstallStatusConfig => {
  const defaults = defaultInstallStatusConfig;
  return {
    writeEnabled:
      typeof config.writeEnabled === "boolean" ? config.writeEnabled : defaults.writeEnabled,
    minTrustedUpdatedAt: isSafeInteger(config.minTrustedUpdatedAt)
      ? config.minTrustedUpdatedAt
      : defaults.minTrustedUpdatedAt,
    notInstalledTtlSeconds: isPositiveInteger(config.notInstalledTtlSeconds)
      ? config.notInstalledTtlSeconds
      : defaults.notInstalledTtlSeconds,
  };
};

/**
 * Overrides the config, for tests and local debugging. Missing keys use
 * {@link defaultInstallStatusConfig}; `null` restores the defaults.
 */
export const setInstallStatusConfig = (config: Partial<InstallStatusConfig> | null): void => {
  current = config == null ? defaultInstallStatusConfig : sanitize(config);
};

/** {@link defaultInstallStatusConfig}, unless {@link setInstallStatusConfig} overrode it. */
export const getInstallStatusConfig = (): Readonly<InstallStatusConfig> => current;
