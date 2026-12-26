import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import Helix from "../components/Helix";
import AmbientBackground from "../components/AmbientBackground";
import StrengthMeter from "../components/StrengthMeter";
import TryDemo from "../components/TryDemo";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import { PasswordField, TextField } from "../ui/Field";
import { api } from "../lib/api";
import { checkFullName, checkGmail, passwordChecks } from "../lib/accountRules";
import { friendlyAuthError } from "../lib/authErrors";
import { destinationAfterSignIn } from "../lib/onboarding";
import { useAuth } from "../context/useAuth";

const PROMISES = [
  { icon: "shield", text: "Only documents that carry your name are counted." },
  { icon: "check", text: "A skill is a claim until a second source agrees with it." },
  { icon: "document", text: "The admin screens show file names and results, never the text inside your documents." },
];

export default function Login() {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();
  const registering = mode === "register";

  // The rules are the ones in lib/accountRules.js, which mirror the server's.
  const gmailCheck = checkGmail(email);
  const nameCheck = checkFullName(name);
  const checks = passwordChecks(password, email);
  const passwordOk = checks.every((c) => c.ok);
  const confirmOk = confirm === password && confirm.length > 0;
  const formValid = registering
    ? gmailCheck.ok && nameCheck.ok && passwordOk && confirmOk
    : gmailCheck.ok && password.length > 0;

  // A field complains once you leave it, or as soon as what you typed looks finished.
  const touch = (field) => () => setTouched((t) => ({ ...t, [field]: true }));
  const nameError = name && !nameCheck.ok && (touched.name || name.trim().includes(" ")) ? nameCheck.message : null;
  const emailError = email && !gmailCheck.ok && (touched.email || /@[^@]+\.[a-z]{2,}$/i.test(email.trim())) ? gmailCheck.message : null;
  const confirmError = confirm && !confirmOk && (touched.confirm || confirm.length >= password.length)
    ? "The two passwords do not match." : null;

  const switchMode = () => {
    setError(null);
    setTouched({});
    setMode(registering ? "login" : "register");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!formValid) return setTouched({ name: true, email: true, confirm: true });
    setSubmitting(true);
    try {
      if (registering) {
        await register(nameCheck.value, gmailCheck.value, password);
        navigate("/app/onboarding");
      } else {
        const user = await login(gmailCheck.value, password);
        navigate(await destinationAfterSignIn(user?.id, () => api.profileGet()));
      }
    } catch (err) {
      setError(friendlyAuthError(err, mode));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper font-body text-ink lg:grid-cols-2">
      <div className="relative overflow-hidden">
        <AmbientBackground className="z-0 opacity-60" />
        <div className="relative z-10 flex h-full flex-col justify-between gap-10 px-6 py-8 md:px-14 md:py-10">
          <header>
          <Link to="/" className="flex w-fit items-center gap-2 font-display text-lg font-semibold tracking-tight">
            <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-github" />
            <span>SkillDNA<span className="text-github-text">.AI</span></span>
          </Link>
          </header>

          <main key={mode} className="reveal mx-auto w-full max-w-sm">
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-github-text">
              {registering ? "Get started" : "Welcome back"}
            </p>
            <h1 className="mb-2 font-display text-3xl font-medium tracking-tight">
              {registering ? "Create your SkillDNA profile" : "Sign in to your sequence"}
            </h1>
            <p className="mb-8 text-sm text-ink-soft">
              {registering ? "One profile, cross-checked across everything you upload." : "Pick up right where your evidence left off."}
            </p>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {registering && (
                <TextField label="Name" value={name} autoComplete="name" placeholder="Your full name"
                           onChange={(e) => setName(e.target.value)} onBlur={touch("name")} error={nameError}
                           hint="Use the name on your resume and certificates. Documents are checked against it." />
              )}
              <TextField label="Email" type="email" value={email} autoComplete="email" placeholder="yourname@gmail.com"
                         onChange={(e) => setEmail(e.target.value)} onBlur={touch("email")} error={emailError} />
              <PasswordField label="Password" value={password}
                             autoComplete={registering ? "new-password" : "current-password"}
                             placeholder={registering ? "Choose a strong password" : "Your password"}
                             onChange={(e) => setPassword(e.target.value)} />
              {registering && password.length > 0 && (
                <div className="space-y-2">
                  <StrengthMeter checks={checks} />
                  <ul className="grid gap-x-3 gap-y-1 font-mono text-[11px] sm:grid-cols-2" aria-label="Password rules">
                    {checks.map((c) => (
                      <li key={c.label} className={`flex items-start gap-1.5 ${c.ok ? "text-github-text" : "text-ink-soft"}`}>
                        <Icon name={c.ok ? "check" : "minus"} className="mt-px h-3 w-3 shrink-0" />
                        <span>{c.label}<span className="sr-only">{c.ok ? ": done" : ": still needed"}</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {registering && (
                <PasswordField label="Confirm password" value={confirm} autoComplete="new-password" placeholder="Type it again"
                               onChange={(e) => setConfirm(e.target.value)} onBlur={touch("confirm")} error={confirmError} />
              )}

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-control border border-gap/50 bg-gap-soft px-4 py-3 text-sm text-gap-text">
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </p>
              )}

              <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting} disabled={!formValid}>
                {submitting ? (registering ? "Creating profile…" : "Signing in…") : registering ? "Create my profile" : "Sign in"}
              </Button>
            </form>

            {!registering && <TryDemo className="mt-4" />}

            <p className="mt-6 text-center text-sm text-ink-soft">
              {registering ? "Already have a profile?" : "New here?"}{" "}
              <button type="button" onClick={switchMode} className="rounded font-medium text-github-text underline underline-offset-4">
                {registering ? "Sign in instead" : "Create an account"}
              </button>
            </p>
          </main>

          <footer className="font-mono text-[11px] text-ink-soft">
            SkillDNA AI — Basaveshwar Engineering College Bagalkote, DISE, 22UIS717P · <a href="https://github.com/Joshi-Prajwal/skilldna-ai/issues" target="_blank" rel="noreferrer" className="rounded underline underline-offset-4">Report an issue</a>
          </footer>
        </div>
      </div>

      <aside aria-label="About SkillDNA"
             className="relative flex flex-col items-center justify-center gap-8 overflow-hidden bg-navy px-6 py-8 text-on-navy lg:py-12">
        <div aria-hidden="true" className="hidden lg:block">
          <Helix variant="hero" height={340} width={240} spin speed={0.5} />
        </div>
        <ul className="relative max-w-sm space-y-3 text-sm">
          {PROMISES.map((p, i) => (
            <li key={p.text} className={`items-start gap-3 ${i === 1 ? "flex" : "hidden lg:flex"}`}>
              <Icon name={p.icon} className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{p.text}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
