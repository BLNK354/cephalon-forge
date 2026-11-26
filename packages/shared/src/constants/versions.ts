/**
 * Version of the normalized data schemas in this package.
 * Bump when a stored shape changes in a way old readers can't handle.
 */
export const SCHEMA_VERSION = 1 as const;

/** Product name, used in UI and metadata. */
export const PRODUCT_NAME = "Cephalon Forge";

/** Shown wherever game content appears. Required for a fan project. */
export const FAN_PROJECT_DISCLAIMER =
  "Cephalon Forge is an unofficial fan project and is not affiliated with or endorsed by Digital Extremes. Warframe and related content are trademarks of Digital Extremes Ltd.";
