"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { AuthProvider } from "@/components/auth/auth-provider";
import { Suspense } from "react";
import { SearchLinker } from "@/components/search/search-linker";
import { MailProvider } from "@/components/correo/mail-notifier";

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isLoginPage = pathname === "/login" || pathname === "/privacidad";

  if (isLoginPage) {
        return <AuthProvider>{children}</AuthProvider>;
  }

  return (
        <AuthProvider>
              <MailProvider>
              <div className="flex min-h-screen">
                      <Sidebar />
                      <div className="flex min-w-0 flex-1 flex-col">
                                <Topbar />
                                <main className="flex-1 overflow-y-auto">{children}</main>
                                <Suspense fallback={null}><SearchLinker /></Suspense>
                      </div>
              </div>
              </MailProvider>
            </AuthProvider>
                          );
                        }
                        
