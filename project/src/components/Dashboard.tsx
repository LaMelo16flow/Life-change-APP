import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LayoutDashboard, Users, Award, TrendingUp, Bell, LogOut, Menu, ShoppingCart, Shield, CircleUser as UserCircle, Package, ShoppingBag, UsersRound, Globe, Settings, BarChart3 } from 'lucide-react';
import { UserDashboard } from './user/UserDashboard';
import { AdminDashboard, prefetchAdminPages } from './admin/AdminDashboard';
import { NotificationBell } from './NotificationBell';
import { supabase } from '../lib/supabase';
import { onAppResume } from '../lib/appLifecycle';
import { navigate, useRoute } from '../lib/router';

export function Dashboard() {
  const { profile, signOut, isMaster, hasPermission, isAdminOrManager } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [screenSize, setScreenSize] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');
  const [unreadCount, setUnreadCount] = useState(0);

  const isAdmin = isAdminOrManager;
  // The page comes from the address bar (/shop, /admin/products ...).
  const route = useRoute();
  const viewMode: 'admin' | 'user' = isAdmin && (route.admin || route.page === '') ? 'admin' : 'user';
  const showAdminView = viewMode === 'admin';
  const activeTab = route.page || (showAdminView ? 'overview' : 'shop');
  const setActiveTab = (tab: string) => navigate({ admin: showAdminView, page: tab });
  const isMobile = screenSize === 'mobile';

  useEffect(() => {
    // A phone (its short side is under 500px) keeps the phone layout even in
    // landscape. Based on the device screen, so the keyboard cannot change it.
    const isPhone = () => Math.min(window.screen.width, window.screen.height) < 500 && window.innerWidth < 1024;
    const checkScreenSize = () => {
      const width = window.innerWidth;
      if (width < 768 || isPhone()) {
        setScreenSize('mobile');
        setSidebarOpen(false);
        setSidebarCollapsed(false);
      } else if (width < 1024) {
        setScreenSize('tablet');
        setSidebarOpen(true);
        setSidebarCollapsed(true);
      } else {
        setScreenSize('desktop');
        setSidebarOpen(true);
        setSidebarCollapsed(false);
      }
    };
    // Only react when the layout class changes: a keyboard opening (which
    // resizes the window on Android) must not close or reopen the menu.
    let last = '';
    const onResize = () => {
      const w = window.innerWidth;
      const cls = w < 768 || isPhone() ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
      if (cls !== last) {
        last = cls;
        checkScreenSize();
      }
    };
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    if (isAdmin) prefetchAdminPages();
  }, [isAdmin]);

  useEffect(() => {
    if (!profile) return;
    const loadUnread = async () => {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', profile.id)
        .eq('is_read', false);
      setUnreadCount(count || 0);
    };
    loadUnread();
    const interval = setInterval(loadUnread, 10000);

    const handleNotificationRead = () => loadUnread();
    window.addEventListener('notification-read', handleNotificationRead);

    const channel = supabase
      .channel(`notification-badge-${profile.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` }, () => {
        loadUnread();
      })
      .subscribe();
    const offResume = onAppResume(() => loadUnread());

    return () => {
      offResume();
      clearInterval(interval);
      window.removeEventListener('notification-read', handleNotificationRead);
      supabase.removeChannel(channel);
    };
  }, [profile]);

  const userTabs = [
    { id: 'shop', label: t('nav.shop'), icon: ShoppingCart },
    { id: 'cart', label: t('nav.cart'), icon: ShoppingBag },
    { id: 'orders', label: t('nav.orders'), icon: Package },
    { id: 'notifications', label: t('nav.notifications'), icon: Bell, badge: unreadCount },
    { id: 'profile', label: t('nav.profile'), icon: Settings },
  ];

  const allAdminTabs = [
    { id: 'overview', label: t('user.dashboard'), icon: LayoutDashboard, always: true },
    { id: 'team', label: t('nav.team'), icon: UsersRound, masterOnly: true },
    { id: 'users', label: t('nav.users'), icon: Users, permission: 'manage_users' as const },
    { id: 'accounts', label: t('nav.accounts'), icon: UserCircle, permission: 'manage_accounts' as const },
    { id: 'products', label: t('nav.products'), icon: Package, permission: 'manage_products' as const },
    { id: 'inventory', label: t('nav.inventory'), icon: TrendingUp, permission: 'manage_inventory' as const },
    { id: 'orders', label: t('nav.orderManagement'), icon: ShoppingBag, permission: 'manage_orders' as const },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, permission: 'manage_inventory' as const },
    { id: 'promotions', label: t('nav.promotions'), icon: Award, permission: 'manage_promotions' as const, altPermission: 'manage_products' as const },
    { id: 'notifications', label: t('nav.notifications'), icon: Bell, badge: unreadCount, always: true },
  ];

  const adminTabs = allAdminTabs.filter(tab => {
    if (tab.always) return true;
    if (tab.masterOnly) return isMaster;
    if (tab.permission) return hasPermission(tab.permission) || ('altPermission' in tab && !!tab.altPermission && hasPermission(tab.altPermission));
    return true;
  });

  const tabs = showAdminView ? adminTabs : userTabs;

  // Keep the address valid: customers cannot open /admin/..., unknown or
  // not-allowed pages go to the first page, and '/' shows the real address.
  const validTab = tabs.some((tab) => tab.id === activeTab);
  useEffect(() => {
    if (!profile) return;
    if (route.admin && !isAdmin) {
      navigate({ admin: false, page: 'shop' }, true);
    } else if (!validTab || route.page === '') {
      navigate({ admin: showAdminView, page: validTab ? activeTab : tabs[0]?.id || '' }, true);
    }
  }, [profile, route.admin, route.page, isAdmin, showAdminView, validTab, activeTab, tabs]);

  // Page title in the browser tab and history: "Cart · LC Store".
  const activeLabel = tabs.find((tab) => tab.id === activeTab)?.label;
  useEffect(() => {
    document.title = activeLabel ? `${activeLabel} · LC Store` : 'LC Store';
  }, [activeLabel]);

  const toggleView = () => {
    navigate(viewMode === 'admin' ? { admin: false, page: 'shop' } : { admin: true, page: 'overview' });
  };

  const handleSignOut = async () => {
    try {
      window.history.replaceState(null, '', import.meta.env.BASE_URL);
      await signOut();
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const handleTabClick = (tabId: string) => {
    setActiveTab(tabId);
    if (isMobile) setSidebarOpen(false);
  };

  // Notifications store an action_url like '/orders' or '/admin/orders':
  // these are the app's page addresses.
  const navigateToNotificationTarget = (actionUrl: string | null | undefined) => {
    if (!actionUrl) return;

    if (actionUrl.startsWith('/admin/')) {
      navigate({ admin: true, page: actionUrl.slice('/admin/'.length).split('/')[0] || 'overview' });
    } else if (actionUrl === '/') {
      navigate(isAdmin ? { admin: true, page: 'overview' } : { admin: false, page: 'shop' });
    } else {
      navigate({ admin: false, page: actionUrl.slice(1).split('/')[0] || 'shop' });
    }
    if (isMobile) setSidebarOpen(false);
  };

  const toggleSidebar = () => {
    if (isMobile) {
      setSidebarOpen(!sidebarOpen);
    } else {
      setSidebarCollapsed(!sidebarCollapsed);
    }
  };

  const sidebarWidth = sidebarCollapsed ? 'w-16' : 'w-64';
  const initials = profile?.full_name?.charAt(0)?.toUpperCase() || '?';

  return (
    <div className="min-h-app bg-gray-50">
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity animate-fade-in"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex h-app overflow-hidden">
        <aside
          className={`${
            isMobile
              ? `fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 ease-out ${
                  sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`
              : `${sidebarWidth} transition-all duration-300 ease-out`
          } bg-brand-950 text-white flex-shrink-0 flex flex-col overflow-hidden pt-safe pb-safe pl-safe`}
        >
          <div className={`${isMobile ? 'w-64' : sidebarWidth} flex flex-col h-full transition-all duration-300`}>
            <div className={`${sidebarCollapsed && !isMobile ? 'p-2' : 'p-4 pb-3'}`}>
              {sidebarCollapsed && !isMobile ? (
                <div className="flex items-center justify-center mb-4">
                  <img
                    src={`${import.meta.env.BASE_URL}logo-mark.png`}
                    alt="LC Store"
                    className="w-10 h-10 object-contain drop-shadow-md"
                  />
                </div>
              ) : (
                <div className="mb-4 bg-white rounded-xl px-3 py-2 shadow-md">
                  <h1 className="sr-only">LC Store</h1>
                  <img
                    src={`${import.meta.env.BASE_URL}logo-wordmark.webp`}
                    alt="LC Store"
                    className="h-11 w-auto mx-auto object-contain"
                  />
                </div>
              )}
              {(!sidebarCollapsed || isMobile) ? (
                <div className="flex items-center gap-2.5 bg-white/5 rounded-xl p-2.5 ring-1 ring-white/5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white text-sm font-bold flex-shrink-0 ring-2 ring-white/10">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{profile?.full_name}</p>
                    <p className="text-xs text-brand-300 truncate">{profile?.email}</p>
                  </div>
                </div>
              ) : (
                <div className="w-9 h-9 mx-auto rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white text-sm font-bold ring-2 ring-white/10">
                  {initials}
                </div>
              )}
            </div>

            <nav className={`flex-1 ${sidebarCollapsed && !isMobile ? 'px-1.5' : 'px-2.5'} py-2 space-y-1 overflow-y-auto sidebar-scrollbar`}>
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => handleTabClick(tab.id)}
                    title={sidebarCollapsed && !isMobile ? tab.label : undefined}
                    className={`relative w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-3 px-3'} py-2.5 rounded-xl transition-all duration-150 ${
                      isActive
                        ? 'bg-brand-600 text-white shadow-md shadow-brand-950/40'
                        : 'text-brand-200 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-brand-300'}`} />
                    {(!sidebarCollapsed || isMobile) && (
                      <span className="truncate text-sm font-medium">{tab.label}</span>
                    )}
                    {(!sidebarCollapsed || isMobile) && 'badge' in tab && (tab as any).badge > 0 && (
                      <span className="ml-auto bg-red-500 text-white text-xs font-bold min-w-[20px] h-5 rounded-full flex items-center justify-center px-1.5">
                        {(tab as any).badge}
                      </span>
                    )}
                    {sidebarCollapsed && !isMobile && 'badge' in tab && (tab as any).badge > 0 && (
                      <span className="absolute top-1 right-1 bg-red-500 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-brand-950">
                        {(tab as any).badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className={`${sidebarCollapsed && !isMobile ? 'p-1.5' : 'p-2.5'} border-t border-white/10 space-y-1`}>
              {isAdmin && (
                <button
                  onClick={toggleView}
                  title={sidebarCollapsed && !isMobile ? (viewMode === 'admin' ? t('nav.switchToUser') : t('nav.switchToAdmin')) : undefined}
                  className={`w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-3 px-3'} py-2.5 text-brand-200 hover:bg-white/5 hover:text-white rounded-xl transition-all duration-150`}
                >
                  {viewMode === 'admin' ? (
                    <>
                      <UserCircle className="w-5 h-5 flex-shrink-0 text-brand-300" />
                      {(!sidebarCollapsed || isMobile) && (
                        <span className="truncate text-sm font-medium">{t('nav.switchToUser')}</span>
                      )}
                    </>
                  ) : (
                    <>
                      <Shield className="w-5 h-5 flex-shrink-0 text-brand-300" />
                      {(!sidebarCollapsed || isMobile) && (
                        <span className="truncate text-sm font-medium">{t('nav.switchToAdmin')}</span>
                      )}
                    </>
                  )}
                </button>
              )}
              <button
                onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
                title={sidebarCollapsed && !isMobile ? (language === 'en' ? 'Francais' : 'English') : undefined}
                className={`w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-3 px-3'} py-2.5 text-brand-200 hover:bg-white/5 hover:text-white rounded-xl transition-all duration-150`}
              >
                <Globe className="w-5 h-5 flex-shrink-0 text-brand-300" />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="truncate text-sm font-medium">{language === 'en' ? 'Francais' : 'English'}</span>
                )}
              </button>
              <button
                onClick={handleSignOut}
                title={sidebarCollapsed && !isMobile ? t('nav.logout') : undefined}
                className={`w-full flex items-center ${sidebarCollapsed && !isMobile ? 'justify-center px-2' : 'gap-3 px-3'} py-2.5 text-brand-300 hover:bg-red-500/10 hover:text-red-300 rounded-xl transition-all duration-150`}
              >
                <LogOut className="w-5 h-5 flex-shrink-0" />
                {(!sidebarCollapsed || isMobile) && (
                  <span className="truncate text-sm font-medium">{t('nav.logout')}</span>
                )}
              </button>
            </div>
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <header className="bg-white/90 backdrop-blur-sm border-b border-gray-100 flex-shrink-0 z-10 pt-safe px-safe">
            <div className="px-4 lg:px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={toggleSidebar}
                className="p-2 hover:bg-gray-100 rounded-lg transition flex-shrink-0"
              >
                <Menu className="w-5 h-5 text-gray-500" />
              </button>

              <h2 className="text-base font-semibold text-gray-900 hidden sm:block truncate">
                {tabs.find((t) => t.id === activeTab)?.label}
              </h2>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
              {isAdmin && (
                <span className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                  viewMode === 'admin'
                    ? 'bg-brand-100 text-brand-800'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {viewMode === 'admin' ? t('common.admin') : t('common.user')}
                </span>
              )}
              <NotificationBell
                unreadCount={unreadCount}
                onViewAll={() => handleTabClick('notifications')}
                onNavigate={navigateToNotificationTarget}
              />
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white text-sm font-bold ring-2 ring-brand-100">
                {initials}
              </div>
            </div>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto overscroll-contain bg-gray-50 main-scrollbar px-safe pb-safe">
            <div className="p-3 sm:p-4 lg:p-6 max-w-[1600px] mx-auto w-full">
              {showAdminView ? (
                <AdminDashboard activeTab={activeTab} onNavigate={navigateToNotificationTarget} />
              ) : (
                <UserDashboard activeTab={activeTab} onNavigate={navigateToNotificationTarget} />
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
