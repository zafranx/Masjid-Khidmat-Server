/**
 * Permission System Configuration
 * Defines all permissions and role-to-permission mappings
 */

// All available permissions in the system
const PERMISSIONS = {
  // Donation permissions
  MANAGE_DONATIONS: 'manage:donations',
  COLLECT_DONATIONS: 'collect:donations',
  VIEW_DONATIONS: 'view:donations',

  // Inventory permissions
  MANAGE_INVENTORY: 'manage:inventory',
  VIEW_INVENTORY: 'view:inventory',

  // Expense permissions
  MANAGE_EXPENSES: 'manage:expenses',
  VIEW_EXPENSES: 'view:expenses',

  // Member permissions
  MANAGE_MEMBERS: 'manage:members',
  VIEW_MEMBERS: 'view:members',

  // Masjid permissions
  MANAGE_MASJID: 'manage:masjid',
  UPDATE_PRAYER_TIMES: 'update:prayer_times',

  // Report permissions
  VIEW_REPORTS: 'view:reports',
  EXPORT_REPORTS: 'export:reports',

  // Transaction permissions
  CREATE_TRANSACTION: 'create:transaction',
  VIEW_TRANSACTIONS: 'view:transactions',

  // All permissions (for admin)
  ALL: '*'
};

// Role to permissions mapping
const ROLE_PERMISSIONS = {
  // Admin has all permissions
  admin: [PERMISSIONS.ALL],

  // Sadar has all permissions (same as admin)
  sadar: [PERMISSIONS.ALL],

  // Imam can update prayer times and view data
  imam: [
    PERMISSIONS.UPDATE_PRAYER_TIMES,
    PERMISSIONS.VIEW_DONATIONS,
    PERMISSIONS.VIEW_INVENTORY,
    PERMISSIONS.VIEW_MEMBERS
  ],

  // Secretary can manage members, inventory, and view reports
  secretary: [
    PERMISSIONS.MANAGE_MEMBERS,
    PERMISSIONS.VIEW_MEMBERS,
    PERMISSIONS.MANAGE_INVENTORY,
    PERMISSIONS.VIEW_INVENTORY,
    PERMISSIONS.VIEW_DONATIONS,
    PERMISSIONS.VIEW_REPORTS,
    PERMISSIONS.VIEW_EXPENSES
  ],

  // Collector can collect and view donations
  collector: [
    PERMISSIONS.COLLECT_DONATIONS,
    PERMISSIONS.VIEW_DONATIONS,
    PERMISSIONS.CREATE_TRANSACTION,
    PERMISSIONS.VIEW_TRANSACTIONS
  ],

  // Inventory Manager can manage inventory
  inventory_manager: [
    PERMISSIONS.MANAGE_INVENTORY,
    PERMISSIONS.VIEW_INVENTORY
  ],

  // Expense Manager can manage expenses
  expense_manager: [
    PERMISSIONS.MANAGE_EXPENSES,
    PERMISSIONS.VIEW_EXPENSES,
    PERMISSIONS.CREATE_TRANSACTION,
    PERMISSIONS.VIEW_TRANSACTIONS
  ],

  // Donation Manager can manage all donation-related tasks and view reports
  donation_manager: [
    PERMISSIONS.MANAGE_DONATIONS,
    PERMISSIONS.VIEW_DONATIONS,
    PERMISSIONS.VIEW_REPORTS,
    PERMISSIONS.EXPORT_REPORTS,
    PERMISSIONS.VIEW_TRANSACTIONS
  ],

  // Regular member has view-only access to public data
  member: [
    PERMISSIONS.VIEW_DONATIONS,
    PERMISSIONS.VIEW_INVENTORY
  ]
};

// Role labels for display
const ROLE_LABELS = {
  admin: 'Administrator',
  sadar: 'Sadar',
  imam: 'Imam',
  secretary: 'Secretary',
  collector: 'Donation Collector',
  inventory_manager: 'Inventory Manager',
  expense_manager: 'Expense Manager',
  donation_manager: 'Donation Manager',
  member: 'Member'
};

// Role descriptions
const ROLE_DESCRIPTIONS = {
  admin: 'Full access to all masjid management features',
  sadar: 'Full access to all masjid management features (with tenure)',
  imam: 'Can update prayer times and view masjid data',
  secretary: 'Can manage members, inventory, and view reports',
  collector: 'Can collect donations and record transactions',
  inventory_manager: 'Can manage masjid inventory items',
  expense_manager: 'Can manage expenses and record transactions',
  donation_manager: 'Can manage donation campaigns and view reports',
  member: 'View-only access to public masjid data'
};

/**
 * Check if a role has a specific permission
 * @param {string} role - The role to check
 * @param {string} permission - The permission to check for
 * @returns {boolean} Whether the role has the permission
 */
const hasRolePermission = (role, permission) => {
  const rolePermissions = ROLE_PERMISSIONS[role];

  if (!rolePermissions) {
    return false;
  }

  // Admin with '*' has all permissions
  if (rolePermissions.includes(PERMISSIONS.ALL)) {
    return true;
  }

  return rolePermissions.includes(permission);
};

/**
 * Get all permissions for a role
 * @param {string} role - The role to get permissions for
 * @returns {string[]} Array of permissions
 */
const getRolePermissions = (role) => {
  return ROLE_PERMISSIONS[role] || [];
};

/**
 * Check if a role has any of the specified permissions
 * @param {string} role - The role to check
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} Whether the role has any of the permissions
 */
const hasAnyPermission = (role, permissions) => {
  return permissions.some(permission => hasRolePermission(role, permission));
};

/**
 * Check if a role has all of the specified permissions
 * @param {string} role - The role to check
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} Whether the role has all of the permissions
 */
const hasAllPermissions = (role, permissions) => {
  return permissions.every(permission => hasRolePermission(role, permission));
};

module.exports = {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLE_LABELS,
  ROLE_DESCRIPTIONS,
  hasRolePermission,
  getRolePermissions,
  hasAnyPermission,
  hasAllPermissions
};
