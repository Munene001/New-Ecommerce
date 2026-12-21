"use client";
import BaseLeftMenu from "@/app/components/layout/leftNav";
import DashHeader from "@/app/components/layout/dashHeader";
import { AdminProvider, useAdmin } from "../adminContext";
import { ToastProvider } from "@/context/toastContext";
import * as React from 'react'
import { useState, useEffect, useRef } from 'react'
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Users, Store, ChartNoAxesCombined, Settings, Shield, LogOut, ClipboardList, Megaphone } from "lucide-react";

// Admin nav items
const adminNavItems = [
  {
    href: "/view",
    title: "Dashboard",
    icon: LayoutDashboard
  },
  {
    href: "/view/tenants",
    title: "Tenants",
    icon: Users
  },
  {
    href: "/view/shops",
    title: "Shops",
    icon: Store
  },
  {
    href: "/view/analytics",
    title: "Analytics",
    icon: ChartNoAxesCombined
  },
  {
    href: "/view/affiliates",
    title: "Affiliates",
    icon: ChartNoAxesCombined
  },
  {
    href: "/view/prospects",
    title: "Prospects",
    icon: ClipboardList
  },
  {
    href: "/view/outreach",
    title: "Outreach",
    icon: Megaphone
  },
  {
    href: "/view/settings",
    title: "Settings",
    icon: Settings
  },
  {
    href: "/view/permissions",
    title: "Permissions",
    icon: Shield
  },
];

// Create a separate component for the content that needs admin data
function AdminContent({ children }: { children: React.ReactNode }) {
  const { isAdmin, adminLogout } = useAdmin(); // Add admin logout
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const previousPathnameRef = useRef("");
  const pathname = usePathname();

  const getPageTitle = (path: string) => {
    if (path.includes('/tenants')) return 'Tenants';
    if (path.includes('/shops')) return 'Shops';
    if (path.includes('/analytics')) return 'Analytics';
    if (path.includes('/prospects')) return 'Prospects';
    if (path.includes('/outreach')) return 'Outreach';
    if (path.includes('/settings')) return 'Settings';
     if (path.includes('/affiliates')) return 'Affiliates';
    if (path.includes('/permissions')) return 'Permissions';
    return 'Admin Dashboard';
  };

  const pageTitle = getPageTitle(pathname);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768); 
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (previousPathnameRef.current !== pathname) {
      setIsMobileMenuOpen(false);
      previousPathnameRef.current = pathname;
    }
  }, [pathname]);

  const handleMenuClick = (bool: boolean) => {
    
    if (isMobile) {
      setIsMobileMenuOpen(false);
    }
  };

  const handleAdminLogout = () => {
    adminLogout(); 
    router.push("/admin/login");
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 h-[85px] bg-white z-50 shadow-sm">
        <DashHeader 
          shopSlug={undefined} 
          isMobile={isMobile}
          isMobileMenuOpen={isMobileMenuOpen}
          onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          title={pageTitle}
        />
      </header>
      
      <div className="pt-[85px] flex min-h-screen relative">
        {isMobile && isMobileMenuOpen && (
          <div 
            className="fixed inset-0 bg-opacity-50 z-40"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
        
        <aside 
          className={`
            ${isMobile 
              ? `fixed left-0 top-[85px] bottom-0 w-[85%] z-50 transform transition-transform duration-300 ease-in-out ${
                  isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
                }`
              : 'sticky top-16 w-64'
            } 
            h-[calc(100vh-85px)] md:h-[100vh] 
            bg-[url('/assets/mazehex4.svg')] 
            bg-black 
            text-white 
            overflow-y-auto
            md:sticky
          `}
        >
          <BaseLeftMenu 
            onMenuClicked={handleMenuClick}  
            navItems={adminNavItems}
            unviewedCount={0}
          />
        </aside>
        
        <main className={`
          flex-1 md:p-6 px-1 bg-gray-50 overflow-y-auto
          ${isMobile ? 'w-full' : ''}
        `}>
          {children}
        </main>
      </div>
    </>
  );
}

// Main layout component
export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AdminProvider>
      <ToastProvider>
        <div className="min-h-screen">
          <AdminContent>{children}</AdminContent>
        </div>
      </ToastProvider>
    </AdminProvider>
  );
}