// Every assumption in one place. Times worked out from these are "estimated".

/** FSSAI: eat within 4 hours. We count from when cooking finished (our stricter reading). */
export const SAFE_HOURS = 4;
/** Our own buffer, so the shelter has time to serve. */
export const SERVING_BUFFER_MINUTES = 30;

/** Roads are longer than a straight line. */
export const ROAD_FACTOR = 1.4;
export const AVERAGE_SPEED_KMH = 22;
export const LOADING_MINUTES = 10;

/** A vehicle smaller than this is not worth a trip. */
export const MIN_VEHICLE_SERVINGS = 20;

/** The demo story always starts at 10:45 PM IST. */
export const DEMO_START_HOUR = 22;
export const DEMO_START_MINUTE = 45;
