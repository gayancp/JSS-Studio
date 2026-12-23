import { z } from 'zod';

const roleEnum = z.enum([
    'admin', 'manager', 'accountant', 'sales_manager', 'sales_rep',
    'warehouse_staff', 'production_staff', 'staff', 'customer', 'inventory_admin',
]);

export const registerSchema = z.object({
    firstName: z.string().min(1, 'First name is required').max(50),
    lastName: z.string().min(1, 'Last name is required').max(50),
    email: z.string().email('Invalid email format'),
    phone: z.string().optional(),
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
        .regex(/[0-9]/, 'Password must contain at least one number'),
    role: roleEnum.optional(),
    additionalRoles: z.array(roleEnum).optional(),
    accessMode: z.enum(['role', 'custom']).optional(),
    allowedModules: z.array(z.string()).optional(),
    nic: z.string().optional(),
    address: z.string().optional(),
});

export const loginSchema = z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(1, 'Password is required'),
});