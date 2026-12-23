import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import AccessControlEditor from './AccessControlEditor';
import { useCreateUser, useUpdateUser } from './useUsers';
import { useAuthStore } from '../../store/authStore';

const createSchema = z.object({
    firstName: z.string().min(1, 'First name required').max(50),
    lastName: z.string().min(1, 'Last name required').max(50),
    email: z.string().email('Invalid email'),
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Must contain at least one lowercase letter')
        .regex(/[0-9]/, 'Must contain at least one number'),
    phone: z.string().optional().or(z.literal('')),
    isActive: z.boolean().optional(),
    nic: z.string().optional().or(z.literal('')),
    address: z.string().optional().or(z.literal('')),
});

const updateSchema = z.object({
    firstName: z.string().min(1).max(50),
    lastName: z.string().min(1).max(50),
    phone: z.string().optional().or(z.literal('')),
    isActive: z.boolean().optional(),
    nic: z.string().optional().or(z.literal('')),
    address: z.string().optional().or(z.literal('')),
});

export default function UserFormModal({ isOpen, onClose, user = null }) {
    const isEdit = !!user;
    const { user: currentUser, updateUser: syncAuthUser } = useAuthStore();

    const [accessOverride, setAccessOverride] = useState(null);

    const defaultAccessState = useMemo(() => (
        user
            ? {
                role: user.role || 'staff',
                additionalRoles: Array.isArray(user.additionalRoles) ? user.additionalRoles : [],
                accessMode: user.accessMode || 'role',
                allowedModules: Array.isArray(user.allowedModules) ? user.allowedModules : [],
            }
            : {
                role: 'staff',
                additionalRoles: [],
                accessMode: 'role',
                allowedModules: [],
            }
    ), [user]);

    const accessState = accessOverride || defaultAccessState;

    const handleCloseModal = () => {
        setAccessOverride(null);
        onClose();
    };

    const createMutation = useCreateUser();
    const updateMutation = useUpdateUser();

    const { register, handleSubmit, reset, formState: { errors } } = useForm({
        resolver: zodResolver(isEdit ? updateSchema : createSchema),
        defaultValues: {
            firstName: '', lastName: '', email: '', password: '',
            phone: '', isActive: true,
            nic: '', address: '',
        },
    });

    useEffect(() => {
        if (isOpen && user) {
            reset({
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                phone: user.phone || '',
                isActive: user.isActive !== false,
                nic: user.nic || '',
                address: user.address || '',
            });
        } else if (isOpen) {
            reset({
                firstName: '', lastName: '', email: '', password: '',
                phone: '', isActive: true,
                nic: '', address: '',
            });
        }
    }, [isOpen, user, reset]);

    const onSubmit = async (data) => {
        try {
            if (isEdit) {
                const res = await updateMutation.mutateAsync({
                    id: user._id,
                    data: {
                        firstName: data.firstName,
                        lastName: data.lastName,
                        phone: data.phone || undefined,
                        role: accessState.role,
                        additionalRoles: accessState.additionalRoles,
                        accessMode: accessState.accessMode,
                        allowedModules: accessState.allowedModules,
                        isActive: data.isActive,
                        nic: data.nic,
                        address: data.address,
                    },
                });
                if (res?.data && currentUser && String(user._id) === String(currentUser._id)) {
                    syncAuthUser({
                        ...currentUser,
                        firstName: res.data.firstName,
                        lastName: res.data.lastName,
                        role: res.data.role,
                        additionalRoles: res.data.additionalRoles || [],
                        accessMode: res.data.accessMode || 'role',
                        allowedModules: res.data.allowedModules || [],
                    });
                }
            } else {
                await createMutation.mutateAsync({
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    password: data.password,
                    phone: data.phone || undefined,
                    role: accessState.role,
                    additionalRoles: accessState.additionalRoles,
                    accessMode: accessState.accessMode,
                    allowedModules: accessState.allowedModules,
                    nic: data.nic,
                    address: data.address,
                });
            }
            handleCloseModal();
        } catch { /* handled by mutation toast */ }
    };

    const isLoading = createMutation.isPending || updateMutation.isPending;

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleCloseModal}
            title={isEdit ? `Edit Staff / User — ${user?.firstName} ${user?.lastName}` : 'Add New Staff / User'}
            size="xl"
        >
            <form onSubmit={handleSubmit(onSubmit)}>
                <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="First Name" required error={errors.firstName?.message} {...register('firstName')} />
                        <Input label="Last Name" required error={errors.lastName?.message} {...register('lastName')} />
                    </div>

                    {!isEdit ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input label="Email" type="email" required error={errors.email?.message} {...register('email')} />
                            <div>
                                <Input
                                    label="Password"
                                    type="password"
                                    required
                                    error={errors.password?.message}
                                    placeholder="Min 8 chars, 1 Uppercase, 1 Number"
                                    {...register('password')}
                                />
                                <p className="text-[11px] text-amber-700 mt-1">
                                    8+ chars, uppercase, lowercase, and a number.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Email (read-only)</label>
                            <p className="px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-700">{user?.email}</p>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Input label="Phone" type="tel" {...register('phone')} />
                        <Input label="NIC Number" placeholder="e.g. 199012345678" {...register('nic')} />
                        <Input label="Address" placeholder="Home or Office address" {...register('address')} />
                    </div>

                    <div className="pt-2 border-t border-gray-100">
                        <AccessControlEditor
                            role={accessState.role}
                            additionalRoles={accessState.additionalRoles}
                            accessMode={accessState.accessMode}
                            allowedModules={accessState.allowedModules}
                            onChange={setAccessOverride}
                            compact
                        />
                    </div>

                    {isEdit && (
                        <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" {...register('isActive')} />
                            Active (uncheck to deactivate this user from logging in)
                        </label>
                    )}
                </div>

                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" type="button" onClick={handleCloseModal} disabled={isLoading}>Cancel</Button>
                    <Button type="submit" variant="primary" loading={isLoading}>
                        {isEdit ? 'Update User' : 'Create User'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
