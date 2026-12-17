import { NavLink } from 'react-router-dom';

const sections = [
    { label: 'Attendance Management', path: '/attendance' },
    { label: 'Leave Management', path: '/leaves' },
    { label: 'Holiday Calendar', path: '/holidays' },
    { label: 'Leave Policies', path: '/leave-policies' },
];

export default function HrManagementNav() {
    return (
        <nav className="mb-5 flex flex-wrap gap-2 border-b border-gray-200 pb-3" aria-label="HR management">
            {sections.map((section) => (
                <NavLink
                    key={section.path}
                    to={section.path}
                    className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium transition ${
                        isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                >
                    {section.label}
                </NavLink>
            ))}
        </nav>
    );
}
