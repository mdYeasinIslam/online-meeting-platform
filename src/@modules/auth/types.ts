export interface AuthUser { id: string; displayName: string; email: string; hasLocalPassword: boolean; }
export type AuthStatus = "loading" | "ready" | "error";
