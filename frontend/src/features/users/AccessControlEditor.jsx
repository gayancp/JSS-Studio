import { useMemo } from 'react';
import { ShieldCheck, Sliders, CheckSquare, Square, Sparkles } from 'lucide-react';
import { ROLES, getRoleConfig } from './roleConfig';
import {
    NAV_MODULE_GROUPS,
    ALL_MODULE_PATHS,
    getCombinedRolePaths,
} from './accessConfig';

export default function AccessControlEditor({
    role,
    additionalRoles = [],
    accessMode = 'role',
    allowedModules = [],
    onChange,
    compact = false,
}) {
    const roleDefaultPaths = useMemo(
        () => getCombinedRolePaths(role, additionalRoles),
        [role, additionalRoles]
    );

    const effectivePaths = accessMode === 'custom' ? allowedModules : roleDefaultPaths;
    const effectiveSet = useMemo(() => new Set(effectivePaths), [effectivePaths]);

    const emit = (patch) => {
        onChange({
            role,
            additionalRoles,
            accessMode,
            allowedModules,
            ...patch,
        });
    };

    const handlePrimaryRoleChange = (nextRole) => {
        const cleanedAdditional = additionalRoles.filter((r) => r !== nextRole);
        emit({ role: nextRole, additionalRoles: cleanedAdditional });
    };

    const handleToggleAdditionalRole = (rVal) => {
        if (rVal === role) return;
        const exists = additionalRoles.includes(rVal);
        const nextAdditional = exists
            ? additionalRoles.filter((r) => r !== rVal)
            : [...additionalRoles, rVal];
        emit({ additionalRoles: nextAdditional });
    };

    const handleSwitchMode = (nextMode) => {
        if (nextMode === accessMode) return;
        if (nextMode === 'custom') {
            // Seed custom selection with current role-based paths if empty so admin starts from a sensible baseline
            const initialCustom = allowedModules.length > 0 ? allowedModules : roleDefaultPaths;
            emit({ accessMode: 'custom', allowedModules: [...new Set(initialCustom)] });
        } else {
            emit({ accessMode: 'role' });
        }
    };

    const handleToggleModule = (path) => {
        if (accessMode !== 'custom') return;
        const exists = allowedModules.includes(path);
        const next = exists
            ? allowedModules.filter((p) => p !== path)
            : [...allowedModules, path];
        emit({ allowedModules: next });
    };

    const handleToggleGroup = (group) => {
        if (accessMode !== 'custom') return;
        const groupPaths = group.items.map((i) => i.path);
        const allSelected = groupPaths.every((p) => allowedModules.includes(p));
        const next = allSelected
            ? allowedModules.filter((p) => !groupPaths.includes(p))
            : [...new Set([...allowedModules, ...groupPaths])];
        emit({ allowedModules: next });
    };

    const handleSelectAll = () => {
        if (accessMode !== 'custom') return;
        emit({ allowedModules: [...ALL_MODULE_PATHS] });
    };

    const handleClearAll = () => {
        if (accessMode !== 'custom') return;
        emit({ allowedModules: ['/dashboard'] });
    };

    const primaryConfig = getRoleConfig(role);

    return (
        <div className="space-y-4">
            {/* Primary Role + Combined Additional Roles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Primary Role <span className="text-red-500">*</span>
                    </label>
                    <select
                        value={role}
                        onChange={(e) => handlePrimaryRoleChange(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 bg-white text-sm"
                    >
                        {ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                                {r.label}
                            </option>
                        ))}
                    </select>
                    <p className="text-xs text-gray-500 mt-1">{primaryConfig.description}</p>
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Additional Combined Roles <span className="text-xs text-gray-400">(optional)</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5 p-2.5 border border-gray-200 rounded-lg bg-gray-50/70 min-h-[42px]">
                        {ROLES.filter((r) => r.value !== role).map((r) => {
                            const selected = additionalRoles.includes(r.value);
                            return (
                                <button
                                    key={r.value}
                                    type="button"
                                    onClick={() => handleToggleAdditionalRole(r.value)}
                                    className={`px-2 py-1 rounded-md text-xs font-medium transition-all border ${
                                        selected
                                            ? 'text-white border-transparent shadow-sm'
                                            : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                                    }`}
                                    style={selected ? { backgroundColor: r.color } : undefined}
                                >
                                    {selected ? '✓ ' : '+ '}
                                    {r.label}
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">
                        Combine roles (e.g. Accountant + Manager) to grant merged responsibilities.
                    </p>
                </div>
            </div>

            {/* Access Mode Switcher: Role-Based vs Custom Access */}
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-bold text-gray-700 uppercase tracking-wider">Access Assignment Mode</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                        {accessMode === 'custom'
                            ? `Custom Access active — ${effectivePaths.length} of ${ALL_MODULE_PATHS.length} modules selected`
                            : `Role-Based active — ${effectivePaths.length} modules inherited from assigned role(s)`}
                    </p>
                </div>
                <div className="inline-flex p-1 bg-white border border-gray-200 rounded-xl shadow-sm self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => handleSwitchMode('role')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            accessMode === 'role'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        <ShieldCheck size={14} /> Role-Based
                    </button>
                    <button
                        type="button"
                        onClick={() => handleSwitchMode('custom')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            accessMode === 'custom'
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        <Sliders size={14} /> Custom Access
                    </button>
                </div>
            </div>

            {/* Navigation Modules Checklist */}
            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
                <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Navigation Modules &amp; Features ({effectivePaths.length}/{ALL_MODULE_PATHS.length})
                    </span>
                    {accessMode === 'custom' ? (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleSelectAll}
                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                            >
                                Select All
                            </button>
                            <span className="text-gray-300">|</span>
                            <button
                                type="button"
                                onClick={handleClearAll}
                                className="text-xs font-semibold text-gray-500 hover:text-gray-800"
                            >
                                Dashboard Only
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => handleSwitchMode('custom')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                        >
                            <Sparkles size={12} /> Customize these modules
                        </button>
                    )}
                </div>

                <div
                    className={`p-4 grid grid-cols-1 sm:grid-cols-2 ${compact ? 'max-h-72 overflow-y-auto' : 'lg:grid-cols-2'} gap-3`}
                >
                    {NAV_MODULE_GROUPS.map((group) => {
                        const groupPaths = group.items.map((i) => i.path);
                        const selectedCount = groupPaths.filter((p) => effectiveSet.has(p)).length;
                        const allSelected = selectedCount === groupPaths.length;

                        return (
                            <div
                                key={group.id}
                                className="border border-gray-100 rounded-xl p-3 bg-gray-50/40"
                            >
                                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-gray-100">
                                    <span className="text-xs font-bold text-gray-800">
                                        {group.label}
                                        <span className="ml-1.5 text-[11px] font-medium text-gray-400">
                                            ({selectedCount}/{groupPaths.length})
                                        </span>
                                    </span>
                                    {accessMode === 'custom' && (
                                        <button
                                            type="button"
                                            onClick={() => handleToggleGroup(group)}
                                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                                        >
                                            {allSelected ? 'Clear' : 'All'}
                                        </button>
                                    )}
                                </div>

                                <div className="space-y-1">
                                    {group.items.map((item) => {
                                        const checked = effectiveSet.has(item.path);
                                        return (
                                            <button
                                                key={item.path}
                                                type="button"
                                                disabled={accessMode !== 'custom'}
                                                onClick={() => handleToggleModule(item.path)}
                                                className={`w-full flex items-center gap-2 px-2 py-1 rounded-md text-left text-xs transition-colors ${
                                                    accessMode === 'custom'
                                                        ? checked
                                                            ? 'bg-indigo-50/80 text-indigo-900 font-medium hover:bg-indigo-100/70'
                                                            : 'text-gray-600 hover:bg-gray-100'
                                                        : checked
                                                            ? 'text-gray-800 font-medium cursor-default'
                                                            : 'text-gray-400 cursor-default'
                                                }`}
                                            >
                                                {checked ? (
                                                    <CheckSquare
                                                        size={14}
                                                        className={accessMode === 'custom' ? 'text-indigo-600 flex-shrink-0' : 'text-emerald-600 flex-shrink-0'}
                                                    />
                                                ) : (
                                                    <Square size={14} className="text-gray-300 flex-shrink-0" />
                                                )}
                                                <span className="truncate">{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
