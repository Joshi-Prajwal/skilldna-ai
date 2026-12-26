import { useContext } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/authContextValue";

/* Says, on every page, that this account is shared and cannot be changed. */
export default function DemoBanner() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();
  if (!auth?.user?.is_demo) return null;
  return (
    <aside aria-label="Demo account" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-line bg-certificate-soft px-4 py-2 text-center text-sm text-ink">
      <p><strong className="font-medium">Demo account (read-only)</strong> · everything here is sample data.</p>
      <button type="button" className="min-h-8 rounded underline underline-offset-4"
              onClick={() => { auth.logout(); navigate("/login"); }}>
        Leave the demo
      </button>
    </aside>
  );
}
