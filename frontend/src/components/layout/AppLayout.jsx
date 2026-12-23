import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useMobile } from '../../hooks/useMobile';
import api from '../../api/axios';
import Sidebar from './Sidebar';
import Header from './Header';

export default function AppLayout() {
    const { user, setUser } = useAuthStore();
    const isMobile = useMobile();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);

    // Sync latest role & custom access permissions from backend
    useEffect(() => {
        let active = true;
        api.get('/auth/me')
            .then((res) => {
                if (active && res.data?.data) {
                    setUser(res.data.data);
                }
            })
            .catch(() => { /* ignore transient network errors */ });
        return () => { active = false; };
    }, [setUser]);

    // Close sidebar on route change on mobile
    useEffect(() => {
        if (isMobile) {
            setSidebarOpen(false);
        }
    }, [location.pathname, isMobile]);

    return (
        <div className="h-screen flex bg-gray-50 overflow-hidden">
            <Sidebar
                user={user}
                userRole={user?.role}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />
            <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                <Header onToggleSidebar={() => setSidebarOpen((o) => !o)} />
                <main className="flex-1 overflow-y-auto p-4 md:p-6">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}