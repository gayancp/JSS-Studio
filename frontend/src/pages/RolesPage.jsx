import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Users, Sliders } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ROLES } from '../features/users/roleConfig';
import { ROLE_DEFAULT_PATHS } from '../features/users/accessConfig';
import { useUsers } from '../features/users/useUsers';

export default function RolesPage() {
    const navigate = useNavigate();
    const { data } = useUsers({ limit: 500 });
    const users = data?.data || [];

    const countForRole = (role) =>
        users.filter(
            (u) => u.isActive && (u.role === role || (Array.isArray(u.additionalRoles) && u.additionalRoles.includes(role)))
        ).length;

    const customAccessCount = users.filter((u) => u.isActive && u.accessMode === 'custom').length;

    return (
        <div>
            <PageHeader
                title="Roles & Access Control"
                description="Combine multiple roles or assign custom per-module access in Settings → Access Assignment"
                actions={
                    <Button variant="primary" onClick={() => navigate('/settings?tab=access')}>
                        <Sliders size={15} className="mr-1.5" /> Open Access Assignment
                    </Button>
                }
            />

            <Card className="p-4 mb-6 bg-indigo-50/70 border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-indigo-950">
                    <strong>Dynamic Access Enabled:</strong> Assign a primary role, merge additional roles (e.g., Accountant + HR/Manager), or switch any user to <strong>Custom Access</strong> to toggle individual navigation modules.
                </p>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white text-indigo-700 border border-indigo-200 whitespace-nowrap self-start sm:self-auto">
                    {customAccessCount} user{customAccessCount === 1 ? '' : 's'} using Custom Access
                </span>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ROLES.map((role) => {
                    const defaultCount = (ROLE_DEFAULT_PATHS[role.value] || []).length;
                    return (
                        <Card key={role.value} className="p-5">
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-3">
                                    <div
                                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white"
                                        style={{ backgroundColor: role.color }}
                                    >
                                        <ShieldCheck size={20} />
                                    </div>
                                    <div>
                                        <h3 className="font-semibold">{role.label}</h3>
                                        <p className="text-xs text-gray-500 font-mono">{role.value}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="flex items-center justify-end gap-1 text-sm text-gray-600">
                                        <Users size={14} /> {countForRole(role.value)}
                                    </div>
                                    <p className="text-[11px] text-gray-400">{defaultCount} default modules</p>
                                </div>
                            </div>
                            <p className="text-sm text-gray-700 mb-3">{role.description}</p>
                            <div>
                                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Capabilities</p>
                                <div className="flex flex-wrap gap-1">
                                    {role.permissions.map((p) => (
                                        <span key={p} className="text-xs px-2 py-0.5 bg-gray-100 rounded">
                                            {p.replace(/_/g, ' ')}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}
