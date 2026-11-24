// CTA instrument review statuses (migrations 008, 013 and 015).
// Research use: 'adviser-approved' (the adopted design, 2026-11-24: the thesis adviser does
// the content review) and 'expert-approved' (kept valid for compatibility) are treated
// identically. 'pending-expert-review' is the pilot status: such an instrument is offered to
// students only when pilot_enabled, and its submissions are pilot data, not research data.
// 'author-reviewed' (migration 015, author decision 2026-11-25): reviewed by the author with the
// adviser's review pending. The ordered-choice CTA v2 is published with it and is the active
// instrument; its attempts are recorded with that status so they stay distinguishable, and the
// status can later be changed to 'adviser-approved' (scripts/set-cta-review-status.js).
export const PILOT_REVIEW_STATUS = 'pending-expert-review';
export const AUTHOR_REVIEW_STATUS = 'author-reviewed';
export const RESEARCH_REVIEW_STATUSES = Object.freeze(['adviser-approved', 'expert-approved']);
export const REVIEW_STATUSES = Object.freeze([PILOT_REVIEW_STATUS, ...RESEARCH_REVIEW_STATUSES, AUTHOR_REVIEW_STATUS]);
export const isResearchReviewStatus = status => RESEARCH_REVIEW_STATUSES.includes(status);
// Statuses under which an ordered-choice instrument is offered to students and analysed.
export const OFFERED_REVIEW_STATUSES = Object.freeze([...RESEARCH_REVIEW_STATUSES, AUTHOR_REVIEW_STATUS]);
