import { hashPassword, verifyPassword, validatePassword } from '../../security/passwords.js';
import { ApplicationError } from '../errors.js';
import { profileText } from './auth.service.js';

const exactKeys = (body, required, optional = []) => body && typeof body === 'object' && !Array.isArray(body) &&
  required.every(k => Object.hasOwn(body, k)) && Object.keys(body).every(k => required.includes(k) || optional.includes(k));

// The authenticated student's own account details. Email is not editable here.
export function createProfileService({ students, reissue = null }) {
  return {
    async get(studentId) {
      const profile = await students.findProfile(studentId);
      if (!profile) throw new ApplicationError(404, 'NOT_FOUND', 'Profile not found.');
      return profile;
    },
    async update(studentId, body) {
      if (!exactKeys(body, ['fullName'], ['schoolSection'])) {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'Supply fullName and optional schoolSection only.');
      }
      const fullName = profileText(body.fullName, 'fullName');
      if (!fullName) throw new ApplicationError(400, 'INVALID_REQUEST', 'fullName is required.');
      // Not sent = keep the stored school/section (the profile page sends only the name).
      const schoolSection = Object.hasOwn(body, 'schoolSection') ? profileText(body.schoolSection, 'schoolSection') : undefined;
      await students.updateProfile(studentId, { fullName, schoolSection });
      return this.get(studentId);
    },
    // A wrong current password is 400, not 401: the client treats 401 as an expired session.
    async changePassword(studentId, body) {
      if (!exactKeys(body, ['currentPassword', 'newPassword']) || typeof body.currentPassword !== 'string') {
        throw new ApplicationError(400, 'INVALID_REQUEST', 'Supply currentPassword and newPassword only.');
      }
      const hash = await students.findPasswordHash(studentId);
      if (!hash || !(await verifyPassword(body.currentPassword, hash))) {
        throw new ApplicationError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
      }
      try { validatePassword(body.newPassword); } catch (error) { throw new ApplicationError(400, 'INVALID_REQUEST', error.message); }
      // The new password ends every earlier session (token version + 1); this device gets a new
      // token so it stays signed in.
      await students.updatePasswordHash(studentId, await hashPassword(body.newPassword));
      return { status: 'updated', ...(reissue ? await reissue(studentId) : {}) };
    },
  };
}
