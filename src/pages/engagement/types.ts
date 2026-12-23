// Response shapes for notifications, reminders and feedback (docs/API_CONTRACT.md,
// backend/src/notifications, service-reminders and feedback).

export const NOTIFICATION_CHANNELS = ['SMS', 'EMAIL', 'WHATSAPP', 'IN_APP'] as const;
export type NotificationChannelName = (typeof NOTIFICATION_CHANNELS)[number];
export const NOTIFICATION_STATUSES = ['QUEUED', 'SENT', 'FAILED'] as const;
export const NOTIFICATION_TYPES = [
  'BOOKING_CONFIRMED',
  'CHECKED_IN',
  'ESTIMATE_READY',
  'ESTIMATE_APPROVED',
  'WORK_STARTED',
  'SERVICE_COMPLETED',
  'READY_FOR_DELIVERY',
  'PAYMENT_RECEIVED',
  'REFUND_PROCESSED',
  'DELIVERED',
  'FEEDBACK_REQUEST',
  'SERVICE_REMINDER',
  'CUSTOM',
] as const;
export const REMINDER_STATUSES = ['PENDING', 'SENT', 'COMPLETED', 'CANCELLED'] as const;
export type ReminderStatusName = (typeof REMINDER_STATUSES)[number];

/** GET /notifications row (customer{id,name}, vehicle{registrationNumber}). */
export interface NotificationRow {
  id: string;
  channel: string;
  type: string;
  subject?: string | null;
  message: string;
  recipient: string;
  status: string;
  error?: string | null;
  sentAt?: string | null;
  createdAt: string;
  customerId: string;
  customer?: { id: string; name: string };
  vehicleId?: string | null;
  vehicle?: { registrationNumber: string } | null;
  serviceOrderId?: string | null;
}

/** GET /service-reminders row. */
export interface ReminderRow {
  id: string;
  reminderMessage: string;
  reminderDate?: string | null;
  reminderMileage?: number | null;
  reminderStatus: string;
  notificationSentAt?: string | null;
  createdAt: string;
  vehicleId: string;
  relatedServiceOrderId?: string | null;
  relatedServiceOrder?: { id: string; orderNumber: string } | null;
  vehicle?: {
    registrationNumber: string;
    brand: string;
    model: string;
    currentMileage?: number | null;
    customer?: { id: string; name: string; phone: string };
  };
}

/** GET /feedback row. */
export interface FeedbackRow {
  id: string;
  rating: number;
  comment?: string | null;
  response?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  serviceOrderId: string;
  customerId?: string;
  customer?: { id?: string; name: string };
  serviceOrder?: {
    id?: string;
    orderNumber: string;
    vehicle?: { registrationNumber: string; brand: string; model: string };
  };
}

/** GET /feedback/summary */
export interface FeedbackSummary {
  average: number;
  count: number;
  distribution: Record<string, number>;
}
