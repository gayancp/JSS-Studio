import { useState, useMemo } from 'react';
import { ShieldCheck, Search, Save, UserCog, Sliders, Building2 } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import AccessControlEditor from '../users/AccessControlEditor';
import { useUsers, useUpdateUserAccess } from '../users/useUsers';
import { useEmployees } from '../hr/useHr';
import { getRoleConfig } from '../users/roleConfig';
import { useAuthStore } from '../../store/authStore';

export default function AccessAssignmentTab({ initialUserId = '' }) {
    const { user: currentUser, updateUser: syncAuthUser } = useAuthStore();
    const { data: usersRes, isLoading: loadingUsers } = useUsers({ limit: 500 });
    const { data: employeesRes } = useEmployees({ limit: 500 });
    const updateAccess = useUpdateUserAccess();

    const users = useMemo(() => usersRes?.data || [], [usersRes]);
    const employees = useMemo(() => employeesRes?.data || [], [employeesRes]);

    // Map userId -> linked Employee record for staff badge display
    const employeeByUserId = useMemo(() => {
        const map = new Map();
        employees.forEach((emp) => {
            const uid = emp.userId?._id || emp.userId;
            if (uid) map.set(String(uid), emp);
        });
        return map;
    }, [employees]);

    const [search, setSearch] = useState('');
    const [selectedUserId, setSelectedUserId] = useState(initialUserId || '');
    const [draftOverrides, setDraftOverrides] = useState({});

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return users;
        return users.filter((u) => {
            const emp = employeeByUserId.get(String(u._id));
            return (
                `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
                (u.email || '').toLowerCase().includes(q) ||
                (u.role || '').toLowerCase().includes(q) ||
                (emp?.employeeCode || '').toLowerCase().includes(q)
            );
        });
    }, [users, search, employeeByUserId]);

    const activeUserId = useMemo(() => {
        if (selectedUserId && users.some((u) => u._id === selectedUserId)) return selectedUserId;
        if (initialUserId && users.some((u) => u._id === initialUserId)) return initialUserId;
        return users[0]?._id || '';
    }, [selectedUserId, initialUserId, users]);

    const selectedUser = useMemo(
        () => users.find((u) => u._id === activeUserId) || null,
        [users, activeUserId]
    );

    const draft = useMemo(() => {
        if (!selectedUser) {
            return { role: 'staff', additionalRoles: [], accessMode: 'role', allowedModules: [] };
        }
        return draftOverrides[selectedUser._id] || {
            role: selectedUser.role || 'staff',
            additionalRoles: Array.isArray(selectedUser.additionalRoles) ? selectedUser.additionalRoles : [],
            accessMode: selectedUser.accessMode || 'role',
            allowedModules: Array.isArray(selectedUser.allowedModules) ? selectedUser.allowedModules : [],
        };
    }, [selectedUser, draftOverrides]);

    const handleDraftChange = (nextDraft) => {
        if (!selectedUser) return;
        setDraftOverrides((prev) => ({ ...prev, [selectedUser._id]: nextDraft }));
    };

    const handleSave = async () => {
        if (!selectedUser) return;
        const res = await updateAccess.mutateAsync({
            id: selectedUser._id,
            data: draft,
        });
        setDraftOverrides((prev) => {
            const next = { ...prev };
            delete next[selectedUser._id];
            return next;
        });
        if (res?.data && currentUser && String(selectedUser._id) === String(currentUser._id)) {
            syncAuthUser({
                ...currentUser,
                role: res.data.role,
                additionalRoles: res.data.additionalRoles || [],
                accessMode: res.data.accessMode || 'role',
                allowedModules: res.data.allowedModules || [],
            });
        }
    };

    if (currentUser?.role !== 'admin') {
        return (
            <Card className="p-8 text-center">
                <ShieldCheck size={32} className="mx-auto text-gray-300 mb-2" />
                <h3 className="text-base font-bold text-gray-900">Administrator Access Required</h3>
                <p className="text-sm text-gray-500 mt-1">
                    Only administrators can configure user roles and custom module access.
                </p>
            </Card>
        );
    }

    if (loadingUsers) {
        return <div className="py-12 text-center text-gray-500">Loading users &amp; staff...</div>;
    }

    const linkedEmployee = selectedUser ? employeeByUserId.get(String(selectedUser._id)) : null;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Panel: User & Staff Selector */}
            <Card className="lg:col-span-4 p-4 flex flex-col max-h-[760px]">
                <div className="mb-3">
                    <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                        <UserCog size={16} className="text-indigo-600" />
                        Select Staff / User ({users.length})
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Choose a team member to configure roles or custom access
                    </p>
                </div>

                <div className="relative mb-3">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Search name, email, role..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                    />
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                    {filteredUsers.length === 0 ? (
                        <p className="text-center text-xs text-gray-400 py-8">No matching users found</p>
                    ) : (
                        filteredUsers.map((u) => {
                            const isSelected = u._id === activeUserId;
                            const roleCfg = getRoleConfig(u.role);
                            const emp = employeeByUserId.get(String(u._id));
                            const extraCount = (u.additionalRoles || []).length;

                            return (
                                <button
                                    key={u._id}
                                    type="button"
                                    onClick={() => setSelectedUserId(u._id)}
                                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                                        isSelected
                                            ? 'bg-indigo-50/70 border-indigo-300 shadow-sm'
                                            : 'bg-white border-gray-100 hover:bg-gray-50 hover:border-gray-200'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-gray-900 truncate">
                                                {u.firstName} {u.lastName}
                                                {String(u._id) === String(currentUser?._id) && (
                                                    <span className="ml-1.5 text-[10px] font-bold text-indigo-600">(You)</span>
                                                )}
                                            </p>
                                            <p className="text-[11px] text-gray-500 truncate">{u.email}</p>
                                        </div>
                                        {u.accessMode === 'custom' && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold flex-shrink-0">
                                                <Sliders size={10} /> Custom
                                            </span>
                                        )}
                                    </div>

                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                        <span
                                            className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-white"
                                            style={{ backgroundColor: roleCfg.color }}
                                        >
                                            {roleCfg.label}
                                        </span>
                                        {extraCount > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-semibold">
                                                +{extraCount} role{extraCount > 1 ? 's' : ''}
                                            </span>
                                        )}
                                        {emp && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
                                                <Building2 size={10} /> {emp.employeeCode}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </Card>

            {/* Right Panel: Role & Custom Access Assignment Editor */}
            <Card className="lg:col-span-8 p-5 md:p-6">
                {selectedUser ? (
                    <div className="space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100">
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h2 className="text-lg font-bold text-gray-900">
                                        {selectedUser.firstName} {selectedUser.lastName}
                                    </h2>
                                    <Badge variant={selectedUser.isActive ? 'success' : 'default'}>
                                        {selectedUser.isActive ? 'Active' : 'Inactive'}
                                    </Badge>
                                    {linkedEmployee && (
                                        <Badge variant="info">
                                            Staff: {linkedEmployee.employeeCode}
                                            {linkedEmployee.designationId?.name ? ` · ${linkedEmployee.designationId.name}` : ''}
                                        </Badge>
                                    )}
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5">{selectedUser.email}</p>
                            </div>

                            <Button
                                variant="primary"
                                onClick={handleSave}
                                loading={updateAccess.isPending}
                            >
                                <Save size={15} className="mr-1.5" /> Save Access Permissions
                            </Button>
                        </div>

                        <AccessControlEditor
                            role={draft.role}
                            additionalRoles={draft.additionalRoles}
                            accessMode={draft.accessMode}
                            allowedModules={draft.allowedModules}
                            onChange={handleDraftChange}
                        />

                        <div className="pt-3 border-t border-gray-100 flex justify-end">
                            <Button
                                variant="primary"
                                onClick={handleSave}
                                loading={updateAccess.isPending}
                            >
                                <Save size={15} className="mr-1.5" /> Save Access Permissions
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="py-16 text-center text-sm text-gray-500">
                        Select a user or staff member on the left to assign access permissions.
                    </div>
                )}
            </Card>
        </div>
    );
}
