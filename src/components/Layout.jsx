import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import { useApp } from '../context/AppContext';
import { useChurch } from '../context/ChurchContext';
import avatarImg from '../assets/avatar.png';

// Identidade visual do site da igreja (fundo preto, cartões escuros, DM Sans, destaque branco)
// em todo o sistema: a classe .theme-site (index.css) vai no <body> enquanto o Layout está na tela,
// para valer também em modais e listas abertas via portal, e no conteúdo principal.
const SITE_THEME_CLASS = 'theme-site';

// Letra do site (DM Sans), a mesma do login e do /register
const SITE_FONT = "@import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&display=swap');";

const Layout = () => {
  const { loading } = useApp();
  const { activeChurch, loadingChurches } = useChurch();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);
  const location = useLocation();

  React.useLayoutEffect(() => {
    document.body.classList.add(SITE_THEME_CLASS);
    return () => document.body.classList.remove(SITE_THEME_CLASS);
  }, []);

  React.useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location]);

  if (loadingChurches || loading) {
    return (
      <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0a', flexDirection: 'column', gap: '1rem', zIndex: 9999 }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '50%', border: '4px solid #262626', borderTopColor: '#ffffff', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ color: '#a3a3a3' }}>Carregando dados...</p>
      </div>
    );
  }

  const churchShortName = activeChurch?.name?.replace('Chama Church - ', '') ?? 'Chama Church';

  return (
    <div className="layout">
      <style>{SITE_FONT}</style>

      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="sidebar-overlay"
        />
      )}

      <div className={`sidebar-container ${isMobileMenuOpen ? 'open' : ''}`}>
        <Sidebar />
      </div>

      <div className={`main-content ${SITE_THEME_CLASS}`}>
        <header className="header site-topbar justify-between">
          <div className="flex items-center gap-4" style={{ minWidth: 0 }}>
            <button
              className="mobile-menu-btn"
              aria-label="Abrir menu"
              onClick={() => setIsMobileMenuOpen(true)}
            >
              <span />
              <span />
              <span />
            </button>

            {/* Badge da Igreja Ativa (visível no header mobile/desktop) */}
            {activeChurch && (
              <div className="site-topbar-church">
                <span className="site-topbar-dot" />
                <span>{churchShortName}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div className="site-topbar-avatar">
                <img src={avatarImg} alt="Avatar" />
              </div>
              <div className="user-info-desktop">
                <div className="site-topbar-name">Admin</div>
                <div className="site-topbar-sub">{activeChurch?.network_name ?? 'Chama Church'}</div>
              </div>
            </div>
          </div>
        </header>
        <main className="page-content animate-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
