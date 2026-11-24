// CTA instrument review statuses (migrations 008 and 013).
// Research use: 'adviser-approved' (the adopted design, 2026-11-24: the thesis adviser does
// the content review) and 'expert-approved' (kept valid for compatibility) are treated
// identically. 'pending-expert-review' is the pilot status: such an instrument is offered to
// students only when pilot_enabled, and its submissions are pilot data, not research data.
export const PILOT_REVIEW_STATUS = 'pending-expert-review';
export const RESEARCH_REVIEW_STATUSES = Object.freeze(['adviser-approved', 'expert-approved']);
export const REVIEW_STATUSES = Object.freeze([PILOT_REVIEW_STATUS, ...RESEARCH_REVIEW_STATUSES]);
export const isResearchReviewStatus = status => RESEARCH_REVIEW_STATUSES.includes(status);
