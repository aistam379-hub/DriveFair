// الصلاحيات: الدور يُشتق من العقد وليس من الحساب. أي مستخدم ليس طرفاً يُعامل كغريب.
import type { Contract, PartyRole, Role, User } from './types';

export type Action =
  | 'view'
  | 'create'
  | 'approveTerms'
  | 'amendTerms'
  | 'editProtocol'
  | 'confirmProtocol'
  | 'claim'
  | 'acceptFees'
  | 'object'
  | 'reply'
  | 'decide'
  | 'approveSettlement'
  | 'viewIdentityPhotos';

export const roleIn = (c: Contract | undefined, userId: string): Role => {
  if (!c) return 'outsider';
  if (c.tenantId === userId) return 'tenant';
  if (c.officeId === userId) return 'office';
  // المراجع لا يدخل إلا بعد إحالة القضية إليه
  if (c.reviewerId === userId && c.escalatedAt) return 'reviewer';
  return 'outsider';
};

const MATRIX: Record<Action, Role[]> = {
  view: ['tenant', 'office', 'reviewer'],
  create: ['office'],
  approveTerms: ['tenant', 'office'],
  amendTerms: ['office'],
  editProtocol: ['tenant', 'office'],
  confirmProtocol: ['tenant', 'office'],
  claim: ['office'],
  acceptFees: ['tenant'],
  object: ['tenant'],
  reply: ['office'],
  decide: ['reviewer'],
  approveSettlement: ['tenant', 'office'],
  viewIdentityPhotos: ['tenant'],
};

export const can = (role: Role, action: Action): boolean => MATRIX[action].includes(role);

/** إنشاء عقد لا يرتبط بعقد قائم: يُشتق من نوع الحساب */
export const canCreate = (user: User): boolean => user.role === 'office';

export const isParty = (role: Role): role is PartyRole => role === 'tenant' || role === 'office';
