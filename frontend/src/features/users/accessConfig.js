// Single source of truth for navigation modules, role-based defaults, and custom access checks.

export const NAV_MODULE_GROUPS = [
    {
        id: 'dashboard',
        label: 'Dashboard',
        items: [
            { label: 'Main Dashboard', path: '/dashboard' },
        ],
    },
    {
        id: 'people',
        label: 'People',
        items: [
            { label: 'Customers', path: '/customers' },
            { label: 'Suppliers', path: '/suppliers' },
            { label: 'Staff / Users', path: '/users', adminDefaultOnly: true },
            { label: 'User Roles', path: '/roles', adminDefaultOnly: true },
            { label: 'Customer Groups', path: '/customer-groups' },
        ],
    },
    {
        id: 'sales',
        label: 'Sales & POS',
        items: [
            { label: 'POS Terminal', path: '/pos' },
            { label: 'POS Registers', path: '/pos-sessions' },
            { label: 'Invoice Orders', path: '/invoice-orders' },
            { label: 'Wholesale Prices', path: '/wholesale-prices' },
            { label: 'Payments Received', path: '/payments' },
            { label: 'Customer Returns', path: '/returns' },
            { label: 'Repairs Workshop', path: '/repairs' },
        ],
    },
    {
        id: 'inventory',
        label: 'Inventory',
        items: [
            { label: 'Products', path: '/products' },
            { label: 'Categories', path: '/categories' },
            { label: 'Brands', path: '/brands' },
            { label: 'Stock Levels', path: '/stock' },
            { label: 'Opening Stock', path: '/stock/opening' },
            { label: 'Warehouses', path: '/warehouses' },
            { label: 'Stock Transfers', path: '/stock/transfer' },
            { label: 'Stock Adjustment', path: '/stock/adjustment' },
            { label: 'Stock Movements', path: '/stock/movements' },
            { label: 'Damages Register', path: '/damages' },
            { label: 'Price Checker', path: '/price-checker' },
        ],
    },
    {
        id: 'procurement',
        label: 'Procurement',
        items: [
            { label: 'Purchase Orders', path: '/purchase-orders' },
            { label: 'Goods Received (GRN)', path: '/grns' },
            { label: 'Supplier Returns', path: '/supplier-returns' },
            { label: 'Purchase Bills', path: '/bills' },
        ],
    },
    {
        id: 'finance',
        label: 'Finance',
        items: [
            { label: 'Bank Accounts', path: '/bank-accounts' },
            { label: 'Expenses', path: '/expenses' },
            { label: 'Fund Transfers', path: '/fund-transfers' },
            { label: 'Cheque Registry', path: '/cheques' },
            { label: 'Credit Notes', path: '/credit-notes' },
        ],
    },
    {
        id: 'production',
        label: 'Manufacturing',
        items: [
            { label: 'BOMs (Recipes)', path: '/boms' },
            { label: 'Production Orders', path: '/production-orders' },
        ],
    },
    {
        id: 'hr',
        label: 'HR & Payroll',
        items: [
            { label: 'Employees', path: '/employees' },
            { label: 'Shifts', path: '/shifts' },
            { label: 'Attendance Management', path: '/attendance' },
            { label: 'Leave Management', path: '/leaves' },
            { label: 'Payroll Management', path: '/payroll' },
            { label: 'Policy Management', path: '/policy-management' },
        ],
    },
    {
        id: 'analytics',
        label: 'Analytics',
        items: [
            { label: 'Reports & Analytics', path: '/reports' },
        ],
    },
    {
        id: 'settings',
        label: 'Settings',
        items: [
            { label: 'Settings & Access', path: '/settings' },
        ],
    },
];

export const ALL_MODULE_PATHS = NAV_MODULE_GROUPS.flatMap((g) => g.items.map((i) => i.path));

const NON_ADMIN_ALL = ALL_MODULE_PATHS.filter((p) => p !== '/users' && p !== '/roles');

export const ROLE_DEFAULT_PATHS = {
    admin: [...ALL_MODULE_PATHS],
    manager: [...NON_ADMIN_ALL],
    accountant: [
        '/dashboard',
        '/customers',
        '/suppliers',
        '/invoice-orders',
        '/payments',
        '/returns',
        '/bills',
        '/bank-accounts',
        '/expenses',
        '/fund-transfers',
        '/cheques',
        '/credit-notes',
        '/payroll',
        '/policy-management',
        '/reports',
    ],
    sales_manager: [
        '/dashboard',
        '/customers',
        '/customer-groups',
        '/pos',
        '/pos-sessions',
        '/invoice-orders',
        '/wholesale-prices',
        '/payments',
        '/returns',
        '/repairs',
        '/products',
        '/stock',
        '/price-checker',
        '/reports',
    ],
    sales_rep: [
        '/dashboard',
        '/customers',
        '/pos',
        '/pos-sessions',
        '/invoice-orders',
        '/wholesale-prices',
        '/payments',
        '/returns',
        '/products',
        '/price-checker',
    ],
    warehouse_staff: [
        '/dashboard',
        '/products',
        '/categories',
        '/brands',
        '/stock',
        '/stock/opening',
        '/warehouses',
        '/stock/transfer',
        '/stock/adjustment',
        '/stock/movements',
        '/damages',
        '/grns',
        '/supplier-returns',
        '/invoice-orders',
    ],
    production_staff: [
        '/dashboard',
        '/boms',
        '/production-orders',
        '/products',
        '/stock',
        '/stock/movements',
        '/damages',
    ],
    inventory_admin: [
        '/dashboard',
        '/products',
        '/categories',
        '/brands',
        '/stock',
        '/stock/opening',
        '/warehouses',
        '/stock/transfer',
        '/stock/adjustment',
        '/stock/movements',
        '/damages',
        '/price-checker',
        '/purchase-orders',
        '/grns',
        '/supplier-returns',
        '/reports',
    ],
    staff: [
        '/dashboard',
        '/pos',
        '/products',
        '/stock',
        '/price-checker',
        '/attendance',
        '/leaves',
    ],
    customer: ['/price-checker'],
};

/**
 * Returns the deduplicated union of default paths for a primary role + additional roles.
 */
export function getCombinedRolePaths(primaryRole, additionalRoles = []) {
    const roles = [primaryRole, ...(Array.isArray(additionalRoles) ? additionalRoles : [])].filter(Boolean);
    if (roles.includes('admin')) {
        return [...ALL_MODULE_PATHS];
    }
    const set = new Set();
    roles.forEach((r) => {
        (ROLE_DEFAULT_PATHS[r] || ROLE_DEFAULT_PATHS.staff).forEach((p) => set.add(p));
    });
    return Array.from(set);
}

/**
 * Returns the effective list of allowed paths for a user object.
 */
export function getEffectiveAllowedPaths(user) {
    if (!user) return [];
    if (user.accessMode === 'custom') {
        return Array.isArray(user.allowedModules) ? user.allowedModules : [];
    }
    return getCombinedRolePaths(user.role, user.additionalRoles);
}

/**
 * Checks whether a logged-in user can access a given route path.
 * Supports sub-routes (e.g., /sales-orders/new matches /sales-orders, /reports/sales matches /reports).
 */
export function canAccessPath(user, targetPath) {
    if (!user) return false;
    if (!targetPath) return true;

    // Always allow personal profile & utility routes
    const alwaysAllowed = ['/profile', '/unauthorized'];
    if (alwaysAllowed.some((p) => targetPath === p || targetPath.startsWith(`${p}/`))) {
        return true;
    }

    // Root path maps to dashboard; legacy /sales-orders and /invoices map to /invoice-orders
    let normalized = targetPath === '/' ? '/dashboard' : targetPath;
    if (normalized === '/sales-orders' || normalized === '/invoices') {
        normalized = '/invoice-orders';
    } else if (normalized.startsWith('/sales-orders/') || normalized.startsWith('/invoices/')) {
        normalized = `/invoice-orders${normalized.slice(normalized.indexOf('/', 1))}`;
    }

    // Full admin in role mode has full access
    if (user.role === 'admin' && user.accessMode !== 'custom') {
        return true;
    }

    const allowed = getEffectiveAllowedPaths(user);
    if (allowed.includes(normalized)) return true;

    // Prefix match for nested routes (avoid letting /stock match /stock/transfer if /stock/transfer is explicitly a separate module)
    const exactKnownModule = ALL_MODULE_PATHS.includes(normalized);
    if (exactKnownModule) {
        return false;
    }

    // For dynamic detail/create subroutes like /sales-orders/123, /employees/new, /reports/sales
    return allowed.some((allowedPath) => normalized.startsWith(`${allowedPath}/`));
}
