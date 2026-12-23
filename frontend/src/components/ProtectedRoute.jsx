import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { canAccessPath } from '../features/users/accessConfig';

export default function ProtectedRoute({ children, allowedRoles }) {
    const { isAuthenticated, user } = useAuthStore();
    const location = useLocation();

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (!user) {
        return null;
    }

    // Check role-based / combined-role / custom-access permission for the current path
    if (user.accessMode === 'custom') {
        if (!canAccessPath(user, location.pathname)) {
            return <Navigate to="/unauthorized" replace />;
        }
        return children;
    }

    const userRoles = [user.role, ...(Array.isArray(user.additionalRoles) ? user.additionalRoles : [])].filter(Boolean);

    if (allowedRoles && !userRoles.some((r) => allowedRoles.includes(r))) {
        return <Navigate to="/unauthorized" replace />;
    }

    if (!canAccessPath(user, location.pathname)) {
        return <Navigate to="/unauthorized" replace />;
    }

    return children;
}
