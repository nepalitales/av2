"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import type { AdminRole } from "@/lib/api";
import { OrderEventsProvider } from "@/hooks/use-order-events";
import { OrderAudioControl } from "@/components/order-audio-control";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LayoutDashboard,
  ShoppingBag,
  Ban,
  BarChart3,
  Users,
  ChefHat,
  UtensilsCrossed,
  FolderOpen,
  Clock,
  Truck,
  CalendarOff,
  CalendarDays,
  HelpCircle,
  PlusCircle,
  Store,
  LogOut,
  ChevronsUpDown,
  ReceiptText,
  ClipboardList,
} from "lucide-react";
import Link from "next/link";

const navItems: Array<{
  title: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles: AdminRole[];
}> = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard, roles: ["admin"] },
  { title: "Counter POS", href: "/kot", icon: ReceiptText, roles: ["admin", "counter"] },
  { title: "Orders (Live)", href: "/orders", icon: ShoppingBag, roles: ["admin", "kitchen"] },
  { title: "POS Orders", href: "/orders/pos", icon: ClipboardList, roles: ["admin", "kitchen", "counter"] },
  { title: "Cancelled Orders", href: "/orders/cancelled", icon: Ban, roles: ["admin"] },
  { title: "Reports", href: "/reports", icon: BarChart3, roles: ["admin"] },
  { title: "Customers", href: "/customers", icon: Users, roles: ["admin"] },
  { title: "Kitchen Prep", href: "/inventory-prep", icon: ChefHat, roles: ["admin"] },
  { title: "Products", href: "/products", icon: UtensilsCrossed, roles: ["admin"] },
  { title: "Add-ons", href: "/addons", icon: PlusCircle, roles: ["admin"] },
  { title: "Categories", href: "/categories", icon: FolderOpen, roles: ["admin"] },
  { title: "Order Windows", href: "/order-windows", icon: Clock, roles: ["admin"] },
  { title: "Dispatch Windows", href: "/dispatch-windows", icon: Truck, roles: ["admin"] },
  { title: "Order types", href: "/order-settings", icon: Store, roles: ["admin"] },
  { title: "Weekly Off", href: "/weekly-off", icon: CalendarOff, roles: ["admin"] },
  { title: "Holidays", href: "/holidays", icon: CalendarDays, roles: ["admin"] },
  { title: "FAQs", href: "/faqs", icon: HelpCircle, roles: ["admin"] },
];

function getDefaultRouteForRole(role: AdminRole): string {
  if (role === "counter") return "/kot";
  if (role === "kitchen") return "/orders";
  return "/";
}

function isRouteAllowedForRole(pathname: string, role: AdminRole): boolean {
  if (role === "admin") return true;
  if (role === "counter") return pathname === "/kot" || pathname === "/orders/pos";
  if (role === "kitchen") return pathname === "/orders" || pathname === "/orders/pos";
  return false;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { admin, isLoading, isAuthenticated, logout } = useAuth();
  const role: AdminRole = admin?.role || "admin";
  const homeRoute = getDefaultRouteForRole(role);
  const visibleNavItems = navItems.filter((item) => item.roles.includes(role));
  const isRouteAllowed = isRouteAllowedForRole(pathname, role);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    } else if (!isLoading && isAuthenticated && !isRouteAllowed) {
      router.replace(homeRoute);
    }
  }, [isLoading, isAuthenticated, isRouteAllowed, homeRoute, router]);

  if (isLoading || !isAuthenticated || !isRouteAllowed) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <OrderEventsProvider>
      <SidebarProvider>
        <Sidebar variant="inset">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" render={<Link href={homeRoute} />}>
                  <div className="grid flex-1 text-left text-sm leading-tight px-1">
                    <span className="truncate font-bold text-base text-foreground tracking-tight">Nepali Tales</span>
                    <span className="truncate text-xs text-muted-foreground capitalize">
                      {role === "admin" ? "Admin Panel" : `${role} Panel`}
                    </span>
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Management</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleNavItems.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        render={<Link href={item.href} />}
                        isActive={pathname === item.href}
                        tooltip={item.title}
                      >
                        <item.icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter>
            <SidebarMenu>
              <SidebarMenuItem>
                <DropdownMenu>
                  <DropdownMenuTrigger className="flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-none transition-[width,height,padding] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground h-12 cursor-pointer">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                        {admin?.name?.split(" ").map((n) => n[0]).join("").toUpperCase() || "A"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-sm leading-tight">
                      <span className="truncate font-semibold">{admin?.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{admin?.email}</span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    className="w-[--radix-dropdown-menu-trigger-width] min-w-56"
                    side="bottom"
                    align="end"
                    sideOffset={4}
                  >
                    <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6">
            <div className="flex items-center gap-2">
              <SidebarTrigger className="-ml-1" />
              <Separator orientation="vertical" className="mr-2 h-4" />
              <h1 className="text-sm font-medium">
                {navItems.find((item) => item.href === pathname)?.title || "Dashboard"}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <OrderAudioControl />
            </div>
          </header>
          <main className="flex-1 p-4 md:p-6">
            <div className="mx-auto w-full max-w-[1440px]">{children}</div>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </OrderEventsProvider>
  );
}
