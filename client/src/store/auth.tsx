import React, { createContext, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type UserRole = "CUSTOMER" | "ORGANIZER";

export type AuthState = {
  token: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  setAuth: (token: string, user: AuthState["user"]) => void;
  clear: () => void;
};

const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setAuth: (token, user) => set({ token, user }),
      clear: () => set({ token: null, user: null }),
    }),
    { name: "ticket-auth" },
  ),
);

const Context = createContext(false);
export function SignInStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready] = useState(true);
  return <Context.Provider value={ready}>{children}</Context.Provider>;
}

export default useAuthStore;
