export const RBAC = {
  usersView: 'users.view',
  usersSuspend: 'users.suspend',
  rolesView: 'roles.view',
  rolesManage: 'roles.manage',
  permissionsView: 'permissions.view',
  permissionsManage: 'permissions.manage',
} as const;

export const initialRoles = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    permissions: Object.values(RBAC),
  },
  {
    code: 'ADMIN',
    name: 'Admin',
    permissions: [RBAC.usersView, RBAC.rolesView, RBAC.permissionsView],
  },
  { code: 'CUSTOMER', name: 'Customer', permissions: [] },
];

export const reservedRoleCodes = new Set([
  ...initialRoles.map((role) => role.code),
  'VENDOR',
  'VENDOR_STAFF',
  'SUPPORT_STAFF',
]);
