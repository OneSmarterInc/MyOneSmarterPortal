import React, { useEffect, useRef, useState } from 'react';
import './AdminNavigation.css';
import { PortalLogo } from './PortalBrand';

export default function WorkspaceNavigation({ isSidebarOpen, setIsSidebarOpen, title, children }) {
  const menuRef = useRef(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const toggle = () => setIsSidebarOpen(value => !value);
    window.addEventListener('toggleMobileMenu', toggle);
    return () => window.removeEventListener('toggleMobileMenu', toggle);
  }, [setIsSidebarOpen]);
  useEffect(() => {
    const menu = menuRef.current;
    window.dispatchEvent(new CustomEvent('adminMenuState', { detail: isSidebarOpen }));
    if (!isSidebarOpen) { if (menu.open) menu.close(); return; }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    menu.showModal();
    const breakpoint = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (breakpoint.matches) setIsSidebarOpen(false); };
    breakpoint.addEventListener('change', closeOnDesktop);
    return () => { document.body.style.overflow = previous; if (menu.open) menu.close(); breakpoint.removeEventListener('change', closeOnDesktop); };
  }, [isSidebarOpen, setIsSidebarOpen]);
  const brand = <><PortalLogo className="stitch-brand-mark" /><span className="stitch-brand-copy"><strong>OneSmarter</strong><small>{title}</small></span></>;
  return <>
    <aside className={'stitch-sidebar' + (collapsed ? ' is-collapsed' : '')} aria-label={title}>
      <div className="stitch-sidebar-brand">{brand}<button className="stitch-collapse" type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(v => !v)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg></button></div>
      {children}
      <div className="stitch-sidebar-foot">OneSmarter Inc.<small>Employee management portal</small></div>
    </aside>
    <dialog ref={menuRef} id="workspace-navigation" className="admin-navigation stitch-drawer" aria-label={title} onCancel={e => { e.preventDefault(); setIsSidebarOpen(false); }} onClick={e => { if(e.target === e.currentTarget) { const r=e.currentTarget.getBoundingClientRect(); if(e.clientX > r.right || e.clientX < r.left) setIsSidebarOpen(false); } }}>
      <div className="stitch-sidebar-brand">{brand}<button type="button" className="stitch-collapse" aria-label="Close navigation" onClick={() => setIsSidebarOpen(false)}>×</button></div>
      {children}
    </dialog>
  </>;
}
