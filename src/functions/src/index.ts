import { getTimetable } from "./timetable";
import { ensureAdminApp } from "./utils/adminApp";
export { trackAnalytics } from "./analytics";
export { notifyServiceStatusChanges } from "./serviceStatus/notify";

// Initialize Firebase Admin (lazy / Secret Manager対応)
ensureAdminApp();

// Export functions
export {
  getTimetable as getTimetableData,
};

// Export admin functions
export * from "./admin";
