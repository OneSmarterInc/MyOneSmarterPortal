import {CheckoutProvider} from './Checkout'
import PortalSettings from './PortalSettings';
import AttendanceCorrections from './AttendanceCorrections';
import Documents from './Documents';
import React, { useState } from 'react';
import { useWorkspacePage } from '../utils/useWorkspacePage';
import WorkspaceNavigation from './WorkspaceNavigation';
import './AdminUI.css';
import { Icon } from './AdminUI';
import EmployeeDashboard from './EmployeeDashboard';
import EmployeeProfile from './EmployeeProfile';
import EmployeeLeave from './EmployeeLeave';
import EmployeeWFH from './EmployeeWFH';
import EmployeePolicies from './EmployeePolicies';

export default function EmployeeLayout({ user }) {
  const [activeTab, navigatePage] = useWorkspacePage('employee', ['dashboard', 'leave', 'wfh', 'profile', 'policies', 'recommendations', 'settings', 'corrections']);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const navigate = tab => {
    navigatePage(tab);
    setIsSidebarOpen(false);
  };

  const navigation = [
    { id: 'dashboard', label: 'My overview', icon: 'dashboard' },
    { id: 'corrections', label: 'Attendance corrections', icon: 'edit' },
    { id: 'leave', label: 'Leave & time off', icon: 'calendar' },
    { id: 'wfh', label: 'Work from home', icon: 'home' },
    { id: 'policies', label: 'Policies & Procedures', icon: 'shield' },
    { id: 'profile', label: 'My profile', icon: 'people' },
    { id: 'recommendations', label: 'Documents', icon: 'mail' },
    { id: 'settings', label: 'Settings', icon: 'settings' }
  ];

  return (
    <div className="admin-workspace flex w-full min-w-0 min-h-[calc(100dvh-64px)] overflow-x-clip">
      <WorkspaceNavigation isSidebarOpen={isSidebarOpen} setIsSidebarOpen={setIsSidebarOpen} title="My workspace">
        <nav aria-label="Employee navigation" className="flex min-h-0 flex-col gap-1 overflow-y-auto px-4 py-3">
          {navigation.map((item,index) => <React.Fragment key={item.id}>{index === 0 && <span className="stitch-nav-group">My workspace</span>}{item.id === 'policies' && <span className="stitch-nav-group">Organization</span>}<button type="button"
            aria-current={activeTab === item.id ? 'page' : undefined}
            title={item.label}
            aria-label={item.label}
            onClick={() => navigate(item.id)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition-colors ${activeTab === item.id ? 'bg-red-50 text-red-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
            <Icon name={item.icon}/><span>{item.label}</span>
          </button></React.Fragment>)}
        </nav>
      </WorkspaceNavigation>
      <CheckoutProvider key={user.user_id}>
      <div className="stitch-content min-w-0 flex-1 bg-[#f7f7f8] px-3 py-4 sm:px-5 sm:py-6 lg:px-8 lg:py-8 print:p-0 print:bg-white flex justify-center w-full">
        {activeTab === 'settings' && <PortalSettings user={user} />}
        {activeTab === 'corrections' && <AttendanceCorrections user={user} />}
        {activeTab === 'recommendations' && <Documents />}
        {activeTab === 'dashboard' && <EmployeeDashboard user={user} onNavigate={navigate} />}
        {activeTab === 'profile' && <EmployeeProfile user={user} />}
        {activeTab === 'leave' && <EmployeeLeave user={user} />}
        {activeTab === 'wfh' && <EmployeeWFH user={user} />}
        {activeTab === 'policies' && <EmployeePolicies />}
      </div>
      </CheckoutProvider>
    </div>
  );
}

