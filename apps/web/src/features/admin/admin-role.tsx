'use client';

import { createContext, useContext, type ReactNode } from 'react';

/*
 * Yöneticinin platform rolü.
 *
 * Bazı yönetim eylemleri yalnız süper yöneticiye açıktır (kalıcı kapatma
 * yaptırımı, premium iptali). Bu eylemler arayüzde de gösterilirse, yetkisi
 * olmayan yönetici her denemede 403 alır ve "işlem yapılamadı"dan başka bir
 * şey öğrenemez. Rol, sunucudaki `AdminShell`ten bu bağlamla taşınır;
 * zorunlu uygulama yine arka uçtadır.
 */

export type AdminPlatformRole =
  'standard_user' | 'super_admin' | 'province_admin' | 'district_admin';

const AdminRoleContext = createContext<AdminPlatformRole>('standard_user');

export function AdminRoleProvider({
  role,
  children,
}: {
  role: AdminPlatformRole;
  children: ReactNode;
}) {
  return <AdminRoleContext.Provider value={role}>{children}</AdminRoleContext.Provider>;
}

export function useAdminPlatformRole(): AdminPlatformRole {
  return useContext(AdminRoleContext);
}

export function useIsSuperAdmin(): boolean {
  return useContext(AdminRoleContext) === 'super_admin';
}
