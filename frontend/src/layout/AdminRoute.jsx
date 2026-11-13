import { Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";

/*
 * Wraps the admin page. Signed-out visitors go to sign in, signed-in non-admins go back to
 * their dashboard. This only decides what to show: every admin request is checked again by
 * the server, which answers 403 to anyone who is not an admin.
 */
export default function AdminRoute({ children }) {
  const { user, checking } = useAuth();

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper" role="status" aria-label="Loading">
        <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-helix-teal" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") return <Navigate to="/app" replace />;
  return children;
}
