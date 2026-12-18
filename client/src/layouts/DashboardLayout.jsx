import React,{useState} from 'react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
export default function DashboardLayout({children}){const [sidebarOpen,setSidebarOpen]=useState(false);return <div className="min-h-screen bg-slate-50 text-slate-800"><Navbar onToggleSidebar={()=>setSidebarOpen(!sidebarOpen)}/><div className="relative flex"><Sidebar isOpen={sidebarOpen}/>{sidebarOpen&&<button aria-label="Close navigation" onClick={()=>setSidebarOpen(false)} className="fixed inset-0 z-20 bg-slate-950/30 md:hidden"/>}<main className="mx-auto min-w-0 w-full max-w-[1600px] p-5 md:p-8">{children}</main></div></div>}
