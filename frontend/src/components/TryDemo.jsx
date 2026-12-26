import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth as authApi } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { friendlyAuthError } from "../lib/authErrors";
import Button from "../ui/Button";

/*
 * "Try the demo account", shown only when the server offers one (DEMO_MODE). While the server is
 * asleep the question waits, so the button appears once it wakes.
 */
export default function TryDemo({ className = "" }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => authApi.demoStatus())
      .then((status) => { if (live) setEnabled(Boolean(status?.enabled)); })
      .catch(() => {}); // no answer: no button
    return () => { live = false; };
  }, []);

  return enabled ? <DemoButton className={className} /> : null;
}

function DemoButton({ className }) {
  const { demoLogin } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const open = async () => {
    setError(null);
    setBusy(true);
    try {
      await demoLogin();
      navigate("/app");
    } catch (err) {
      setError(friendlyAuthError(err, "login"));
      setBusy(false);
    }
  };

  return (
    <div className={`text-center ${className}`}>
      <Button variant="ghost" loading={busy} onClick={open}>Try the demo account</Button>
      {error && <p role="alert" className="mt-2 text-sm text-gap-text">{error}</p>}
    </div>
  );
}
