// Author: RAUSHAN KUMAR CHAUDHARY
/** GET /feedback — what the Feedback dialog needs before anything is written. */
export interface FeedbackStatus {
  /** A mail server is set up on this server: feedback can be sent. */
  emailConfigured: boolean;
  /** Where feedback goes. */
  to: string;
  /** All attachments together may be this big. */
  maxAttachmentBytes: number;
  maxFiles: number;
}

/** POST /feedback */
export interface FeedbackSent {
  sentTo: string;
}
