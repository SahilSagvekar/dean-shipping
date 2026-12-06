"use client";

// ============================================
// AUTH CONTEXT - Global authentication state
// ============================================
// Provides user info, token, login/logout helpers,
// and an apiFetch() wrapper that auto-attaches JWT.

import {
    createContext,
    useContext,
    useState,
    useEffect,
    useCallback,
    useRef,
    type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { queuePendingCount } from "@/lib/offline-db";

// ============================================
// TYPES
// ============================================

export type UserRole =
    | "USER"
    | "AGENT"
    | "ADMIN"
    | "SENIOR_MANAGER"
    | "FREIGHT_SUPERVISOR"
    | "FREIGHT_AGENT"
    | "DOCK_MANAGER"
    | "CASHIER_TICKETING_AGENT"
    | "ACCOUNTS";

export interface AuthUser {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    mobileNumber: string;
    countryCode: string;
    role: UserRole;
    agentCode?: string | null;
    avatarUrl?: string | null;
    designation?: string | null;
}

interface AuthContextType {
    user: AuthUser | null;
    token: string | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    login: (token: string, user: AuthUser) => void;
    logout: () => void;
    /** fetch() wrapper that auto-attaches Authorization header */
    apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

// ============================================
// CONTEXT
// ============================================

const AuthContext = createContext<AuthContextType>({
    user: null,
    token: null,
    isLoading: true,
    isAuthenticated: false,
    login: () => { },
    logout: () => { },
    apiFetch: () => Promise.reject("AuthContext not initialised"),
});

export function useAuth() {
    return useContext(AuthContext);
}

// ============================================
// LOGOUT WARNING MODAL
// ============================================

function LogoutWarningModal({
    pendingCount,
    onConfirm,
    onCancel,
}: {
    pendingCount: number;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    return (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />

            {/* Modal */}
            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 z-10">
                {/* Icon */}
                <div className="flex justify-center mb-4">
                    <div className="w-14 h-14 bg-amber-50 rounded-full flex items-center justify-center text-3xl">
                        ⚠️
                    </div>
                </div>

                <h2 className="text-[18px] font-black text-gray-900 text-center mb-2">
                    Unsynced Bookings
                </h2>

                <p className="text-gray-500 text-[14px] text-center mb-6 leading-relaxed">
                    You have <span className="font-black text-amber-600">{pendingCount} booking{pendingCount > 1 ? "s" : ""}</span> waiting to sync.
                    Logging out now may cause them to be <span className="font-black text-red-600">permanently lost</span>.
                    <br /><br />
                    Connect to the internet first and let them sync before logging out.
                </p>

                <div className="flex flex-col gap-3">
                    <button
                        onClick={onCancel}
                        className="w-full bg-[#296341] text-white py-3 rounded-xl font-bold text-[15px] hover:bg-[#1e4d31] transition-colors"
                    >
                        Stay Logged In
                    </button>
                    <button
                        onClick={onConfirm}
                        className="w-full bg-red-50 text-red-600 border border-red-200 py-3 rounded-xl font-bold text-[15px] hover:bg-red-100 transition-colors"
                    >
                        Logout Anyway (lose data)
                    </button>
                </div>
            </div>
        </div>
    );
}

// ============================================
// PROVIDER
// ============================================

export function AuthProvider({ children }: { children: ReactNode }) {
    const router = useRouter();
    const [user, setUser] = useState<AuthUser | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [logoutModal, setLogoutModal] = useState<{ show: boolean; pendingCount: number }>({
        show: false,
        pendingCount: 0,
    });

    // Track a debounced "is offline" flag so that brief network flickers
    // (e.g. tab switching firing a spurious offline event) don't cause
    // apiFetch to bail out or trigger auto-logout mid-session.
    const sustainedOfflineRef = useRef(false);
    useEffect(() => {
        let offlineTimer: ReturnType<typeof setTimeout> | null = null;
        const goOnline = () => {
            if (offlineTimer) { clearTimeout(offlineTimer); offlineTimer = null; }
            sustainedOfflineRef.current = false;
        };
        const goOffline = () => {
            offlineTimer = setTimeout(() => {
                if (!navigator.onLine) sustainedOfflineRef.current = true;
                offlineTimer = null;
            }, 2000);
        };
        window.addEventListener("online", goOnline);
        window.addEventListener("offline", goOffline);
        return () => {
            window.removeEventListener("online", goOnline);
            window.removeEventListener("offline", goOffline);
            if (offlineTimer) clearTimeout(offlineTimer);
        };
    }, []);

    // Hydrate from localStorage on mount.
    // IMPORTANT: Never clear stored credentials on a parse error while offline —
    // the user cannot re-authenticate without a network connection.
    useEffect(() => {
        try {
            const storedToken = localStorage.getItem("token");
            const storedUser = localStorage.getItem("user");

            if (storedToken && storedUser) {
                try {
                    const parsedUser = JSON.parse(storedUser);
                    setToken(storedToken);
                    setUser(parsedUser);
                } catch (parseErr) {
                    // Corrupted user JSON — only clear if online (can re-login)
                    console.error("Failed to parse stored user:", parseErr);
                    if (navigator.onLine) {
                        localStorage.removeItem("token");
                        localStorage.removeItem("user");
                    }
                    // If offline, leave token/user as null — isLoading will become
                    // false and the page will show the offline state without redirecting.
                }
            }
        } catch (err) {
            // localStorage itself unavailable (private browsing, storage full, etc.)
            console.error("Failed to read auth state from localStorage:", err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Login — store credentials & update state
    const login = useCallback((newToken: string, newUser: AuthUser) => {
        localStorage.setItem("token", newToken);
        localStorage.setItem("user", JSON.stringify(newUser));
        setToken(newToken);
        setUser(newUser);
    }, []);

    // Perform the actual logout
    const doLogout = useCallback(() => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setToken(null);
        setUser(null);
        setLogoutModal({ show: false, pendingCount: 0 });
        // Don't redirect to login if offline — they can't sign back in anyway.
        if (!sustainedOfflineRef.current) {
            router.push("/login");
        }
    }, [router]);

    // Logout — check pending queue first, warn if needed
    const logout = useCallback(async () => {
        try {
            const pending = await queuePendingCount();
            if (pending > 0) {
                setLogoutModal({ show: true, pendingCount: pending });
                return;
            }
        } catch {
            // IndexedDB not available — proceed with logout
        }
        doLogout();
    }, [doLogout]);

    // Authenticated fetch wrapper
    const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}): Promise<Response> => {
        const headers = new Headers(options.headers);

        // Use the in-memory token, or fall back to the saved one. Pages often
        // fetch data in their first effect, before the token state has loaded.
        let authToken = token;
        if (!authToken && typeof window !== "undefined") {
            try { authToken = localStorage.getItem("token"); } catch { /* ignore */ }
        }
        if (authToken) {
            headers.set("Authorization", `Bearer ${authToken}`);
        }

        // Default to JSON content-type for non-FormData bodies
        if (options.body && !(options.body instanceof FormData)) {
            if (!headers.has("Content-Type")) {
                headers.set("Content-Type", "application/json");
            }
        }

        // Don't attempt API calls when offline — throw network error
        // so callers can fall back to cache gracefully.
        // Use the debounced ref so tab-switch flickers don't abort real requests.
        if (sustainedOfflineRef.current && url.startsWith("/api/")) {
            throw new TypeError("Network request failed (offline)");
        }

        let response: Response;
        try {
            response = await fetch(url, { ...options, headers });
        } catch (networkErr) {
            // Network error (fetch itself failed) — treat as offline
            throw new TypeError("Network request failed (offline)");
        }

        // Auto-logout on 401 — but ONLY if we're clearly online (not a transient flicker).
        // Don't auto-logout on GET requests — these fire on page load and
        // an expired token offline would kick the user out inadvertently.
        // Only logout on mutating requests (POST/PATCH/PUT/DELETE) where
        // a 401 means the session is genuinely invalid.
        if (response.status === 401 && !sustainedOfflineRef.current) {
            const method = ((options as RequestInit).method || "GET").toUpperCase();
            if (method !== "GET") {
                logout();
            }
        }

        return response;
    },
    [token, logout]
);

    return (
        <AuthContext.Provider
            value={{
                user,
                token,
                isLoading,
                isAuthenticated: !!token && !!user,
                login,
                logout,
                apiFetch,
            }}
        >
            {children}

            {/* Logout warning modal */}
            {logoutModal.show && (
                <LogoutWarningModal
                    pendingCount={logoutModal.pendingCount}
                    onConfirm={doLogout}
                    onCancel={() => setLogoutModal({ show: false, pendingCount: 0 })}
                />
            )}
        </AuthContext.Provider>
    );
}