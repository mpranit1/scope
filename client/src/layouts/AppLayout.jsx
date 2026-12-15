import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  FolderKanban,
  FileText,
  Radar,
  GitPullRequest,
  Activity,
  CheckSquare,
  Kanban,
  Users,
  Bell,
  BarChart3,
  FileSpreadsheet,
  History,
  UserCircle,
  Settings,
  LogOut,
  Search,
  Menu,
  X,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { formatDateTime } from '../utils/formatters';

const ROUTE_TITLES = {
  '/dashboard': 'Main Dashboard',
  '/projects': 'Projects Overview',
  '/requirements': 'Requirement Management',
  '/scope-creep': 'Scope Creep Monitor',
  '/change-requests': 'Change Requests',
  '/impact-analysis': 'Impact Analysis',
  '/tasks': 'Task Management',
  '/kanban': 'Kanban Board',
  '/team': 'Team Management',
  '/notifications': 'Notifications',
  '/analytics': 'Analytics',
  '/reports': 'Reports & Exports',
  '/audit-history': 'Audit History',
  '/profile': 'User Profile',
  '/admin/settings': 'Admin Settings'
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const navGroups = [
    {
      label: 'Workspace',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/requirements', label: 'Requirements', icon: FileText },
        { to: '/scope-creep', label: 'Scope Creep Monitor', icon: Radar }
      ]
    },
    {
      label: 'Change Governance',
      items: [
        { to: '/change-requests', label: 'Change Requests', icon: GitPullRequest },
        { to: '/impact-analysis', label: 'Impact Analysis', icon: Activity },
        { to: '/audit-history', label: 'Audit History', icon: History }
      ]
    },
    {
      label: 'Execution & Insights',
      items: [
        { to: '/tasks', label: 'Task Management', icon: CheckSquare },
        { to: '/kanban', label: 'Kanban Board', icon: Kanban },
        { to: '/team', label: 'Team Management', icon: Users },
        { to: '/analytics', label: 'Analytics', icon: BarChart3 },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet }
      ]
    },
    {
      label: 'Account',
      items: [
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
        { to: '/profile', label: 'User Profile', icon: UserCircle },
        ...(user?.role === 'Admin'
          ? [{ to: '/admin/settings', label: 'Admin Settings', icon: Settings }]
          : [])
      ]
    }
  ];

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!quickSearch.trim()) return;
    navigate(`/projects?search=${encodeURIComponent(quickSearch.trim())}`);
    setQuickSearch('');
  };

  const pageTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/projects/') ? 'Project Workspace' : null) ||
    (location.pathname.startsWith('/requirements/') ? 'Requirement Details' : null) ||
    (location.pathname.startsWith('/change-requests/') ? 'Change Request Details' : null) ||
    'ScopeGuard';

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-navy-900 text-slate-200">
      <div className="h-16 flex items-center justify-between px-5 border-b border-slate-800">
        <Link to="/dashboard" className="flex items-center gap-2.5 text-white font-semibold tracking-tight">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold leading-none">ScopeGuard</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5">Scope Governance</div>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1 text-slate-400 hover:text-white"
          onClick={() => setSidebarOpen(false)}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-500 text-white">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg bg-slate-800/70">
          <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-xs font-bold text-indigo-300">
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
            <div className="text-[11px] text-indigo-300 truncate">{user?.role}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            title="Sign out"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-700"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <Link to="/dashboard" className="text-slate-400 hover:text-slate-600 hidden sm:inline">
                ScopeGuard
              </Link>
              <ChevronRight className="w-4 h-4 text-slate-300 hidden sm:inline" />
              <span className="font-semibold text-slate-900 truncate">{pageTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search projects..."
                className="pl-9 pr-3 py-1.5 w-56 rounded-lg border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
              />
            </form>

            {/* Notifications Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-lg border border-slate-200 z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div
                          key={n._id}
                          onClick={() => {
                            if (!n.isRead) markAsRead(n._id);
                            setNotifOpen(false);
                            if (n.projectId?._id || n.projectId) {
                              navigate(`/projects/${n.projectId?._id || n.projectId}`);
                            }
                          }}
                          className={`px-4 py-3 cursor-pointer hover:bg-slate-50 ${
                            !n.isRead ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <p className="text-xs text-slate-800 leading-relaxed">{n.message}</p>
                          <span className="text-[11px] text-slate-400 mt-1 block">
                            {formatDateTime(n.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                  <Link
                    to="/notifications"
                    onClick={() => setNotifOpen(false)}
                    className="block text-center py-2.5 text-xs font-medium text-indigo-600 bg-slate-50 hover:bg-slate-100 border-t border-slate-200"
                  >
                    View all notifications
                  </Link>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-slate-100"
              >
                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-semibold text-slate-900 leading-tight">{user?.name}</div>
                  <div className="text-[11px] text-slate-500 leading-tight">{user?.role}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-40">
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="block px-4 py-2 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    User Profile
                  </Link>
                  {user?.role === 'Admin' && (
                    <Link
                      to="/admin/settings"
                      onClick={() => setProfileOpen(false)}
                      className="block px-4 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Admin Settings
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-red-600 hover:bg-red-50"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
