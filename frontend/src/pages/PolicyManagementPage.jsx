import { useNavigate } from 'react-router-dom';
import { CalendarDays, Clock3, ChevronRight } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';

const policySections = [
    {
        title: 'Leave Policies',
        description: 'Manage leave entitlements and employee leave rules.',
        path: '/leave-policies',
        icon: CalendarDays,
    },
    {
        title: 'Attendance Policies',
        description: 'Set work schedules, attendance thresholds, and pay rules.',
        path: '/attendance-policies',
        icon: Clock3,
    },
];

export default function PolicyManagementPage() {
    const navigate = useNavigate();

    return (
        <div>
            <PageHeader title="Policy Management" description="Manage HR policies for your employees" />
            <div className="grid gap-4 md:grid-cols-2">
                {policySections.map(({ title, description, path, icon: Icon }) => (
                    <Card key={path}>
                        <button
                            type="button"
                            onClick={() => navigate(path)}
                            className="flex w-full items-center gap-4 p-6 text-left hover:bg-gray-50 transition-colors"
                        >
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                {Icon === CalendarDays ? <CalendarDays size={24} /> : <Clock3 size={24} />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-gray-900">{title}</span>
                                <span className="mt-1 block text-sm text-gray-500">{description}</span>
                            </span>
                            <ChevronRight className="shrink-0 text-gray-400" size={20} />
                        </button>
                    </Card>
                ))}
            </div>
        </div>
    );
}
