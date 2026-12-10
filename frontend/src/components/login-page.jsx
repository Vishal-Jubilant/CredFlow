import { useId, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Sun,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CredFlowLogo } from "@/components/credflow-logo";
import { loginWithPassword } from "@/lib/api";

export default function LoginPage({
  workspaceName = "CredFlow",
  accent = "#1d7347",
  theme = "light",
  onToggleTheme,
  onLogin,
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [showHelp, setShowHelp] = useState(false);

  const idInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const formId = useId();
  const dark = theme === "dark";

  const clearFieldError = (field) => {
    setError(null);
    setFieldErrors((prev) =>
      prev[field] ? { ...prev, [field]: undefined } : prev
    );
  };

  const handleSubmit = async (event) => {
    event?.preventDefault?.();
    if (submitting) return;
    const cleanId = identifier.trim();
    const nextErrors = {};

    if (!cleanId) {
      nextErrors.identifier = "Email ID or Employee Code is required.";
    }
    if (!password) {
      nextErrors.password = "Password is required.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(nextErrors.identifier || nextErrors.password);
      if (nextErrors.identifier) idInputRef.current?.focus();
      else passwordInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    setError(null);
    try {
      const authenticatedUser = await loginWithPassword(cleanId, password, true);
      onLogin(authenticatedUser, true);
    } catch (err) {
      const msg =
        err?.status === 401
          ? "Invalid Email ID / Emp Code or password."
          : err?.message || "Unable to sign in. Please try again.";
      setFieldErrors({
        identifier: undefined,
        password: err?.status === 401 ? msg : undefined,
      });
      setError(msg);
      passwordInputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const fieldShell = (hasError) =>
    `relative flex h-11 items-center overflow-hidden rounded-xl border bg-card px-3.5 shadow-[0_1px_2px_0_rgb(13_24_17/0.04)] transition-[border-color,box-shadow] ${
      hasError
        ? "border-[var(--fy-rose)] focus-within:border-[var(--fy-rose)] focus-within:ring-0"
        : "border-input hover:border-[color-mix(in_srgb,var(--foreground)_22%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]"
    }`;
  const innerInputCls =
    "h-full rounded-none border-0 bg-transparent px-0 text-[14px] font-medium text-foreground shadow-none outline-none ring-0 placeholder:font-normal placeholder:text-muted-foreground/65 focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0 dark:bg-transparent";

  return (
    <div
      className={`fy-root ${dark ? "fy-dark" : ""} relative flex min-h-[100dvh] w-full flex-col justify-between overflow-x-hidden bg-background p-3 text-foreground min-[400px]:p-4 sm:p-6 lg:p-8`}
      style={{ "--fy-a": accent }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_70%_at_50%_0%,color-mix(in_srgb,var(--fy-600)_12%,transparent),transparent_72%)]"
      />

      {/* Top Navigation Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1080px] items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 lg:invisible">
          <CredFlowLogo className="size-9 flex-none drop-shadow-[0_6px_14px_color-mix(in_srgb,var(--fy-950)_28%,transparent)]" />
          <div className="min-w-0 leading-tight">
            <span className="block truncate text-[17px] font-bold tracking-[-0.03em] text-foreground">
              {workspaceName}
            </span>
            <span className="block truncate text-[10px] font-medium tracking-[0.06em] text-muted-foreground">
              WORKSPACE PORTAL
            </span>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onToggleTheme}
          aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
          className="fy-focus size-10 rounded-full border-border bg-card text-foreground shadow-[var(--fy-shadow)] hover:bg-muted"
        >
          {dark ? (
            <Sun className="size-[18px]" strokeWidth={1.85} />
          ) : (
            <Moon className="size-[18px]" strokeWidth={1.85} />
          )}
        </Button>
      </header>

      {/* Main Auth Card */}
      <main className="relative z-10 mx-auto my-auto w-full max-w-[1080px] py-4 sm:py-8">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <Card className="mx-auto grid max-w-[540px] gap-0 overflow-hidden rounded-[22px] border-border/80 bg-card p-0 shadow-[0_32px_90px_-42px_rgb(13_24_17/0.42),0_2px_8px_rgb(13_24_17/0.06)] sm:rounded-[28px] lg:min-h-[520px] lg:max-w-none lg:grid-cols-[1fr_0.96fr]">
            {/* Left Workspace Overview Panel */}
            <aside
              className="fy-swirl hidden min-h-[520px] flex-col items-center justify-center gap-3 lg:flex"
            >
              <CredFlowLogo className="size-20 drop-shadow-[0_10px_24px_rgb(0_0_0/0.28)]" />
              <div className="flex flex-col items-center leading-tight">
                <span className="text-[30px] font-bold tracking-[-0.04em] text-[#f6fcf8]">
                  {workspaceName}
                </span>
                <span className="mt-1.5 text-[12px] font-medium tracking-[0.08em] text-[#d7efe1]/80">
                  WORKSPACE PORTAL
                </span>
              </div>
            </aside>

            {/* Right Sign-In Form */}
            <div className="flex flex-col justify-center p-4 min-[400px]:p-5 sm:p-9 lg:px-12 lg:py-10">
              <div className="mx-auto w-full max-w-[420px]">
              <CardHeader className="gap-1.5 px-0 pb-5 sm:pb-6">
                <div className="mb-1 flex items-center gap-2 lg:hidden">
                  <Badge className="h-6 rounded-full border border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] px-2.5 text-[11px] font-semibold text-[var(--fy-text)]">
                    Secure workspace access
                  </Badge>
                </div>
                <CardTitle className="text-[24px] font-semibold tracking-[-0.04em] text-foreground sm:text-[30px]">
                  Welcome back
                </CardTitle>
                <CardDescription className="text-[13.5px] text-muted-foreground">
                  Sign in with your Email ID or Emp Code to open {workspaceName}. Fields marked{" "}
                  <span className="font-semibold text-[var(--fy-rose)]">*</span> are required.
                </CardDescription>
              </CardHeader>

              <CardContent className="px-0">
                <div
                  className="space-y-4"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target?.tagName === "INPUT") {
                      handleSubmit(e);
                    }
                  }}
                >
                  <div className="grid gap-1.5">
                    <Label
                      htmlFor={`${formId}-identifier`}
                      className="gap-1 text-[12.5px] font-medium text-foreground/85"
                    >
                      Email ID or Emp Code{" "}
                      <span className="text-[var(--fy-rose)]">*</span>
                    </Label>
                    <div className={fieldShell(Boolean(fieldErrors.identifier))}>
                      <Mail
                        className="mr-2.5 size-4 flex-none text-muted-foreground/75"
                        strokeWidth={1.8}
                      />
                      <Input
                        ref={idInputRef}
                        id={`${formId}-identifier`}
                        name="fy-login-identifier"
                        type="text"
                        aria-required="true"
                        aria-invalid={Boolean(fieldErrors.identifier)}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        placeholder="Enter email ID or emp code"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          clearFieldError("identifier");
                        }}
                        className={innerInputCls}
                      />
                    </div>
                    {fieldErrors.identifier ? (
                      <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">
                        {fieldErrors.identifier}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor={`${formId}-password`}
                        className="gap-1 text-[12.5px] font-medium text-foreground/85"
                      >
                        Password <span className="text-[var(--fy-rose)]">*</span>
                      </Label>
                      <button
                        type="button"
                        onClick={() => setShowHelp((prev) => !prev)}
                        className="fy-focus rounded-md px-1 py-0.5 text-[12px] font-medium text-[var(--fy-text)] transition-colors hover:underline hover:underline-offset-3"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className={fieldShell(Boolean(fieldErrors.password))}>
                      <Lock
                        className="mr-2.5 size-4 flex-none text-muted-foreground/75"
                        strokeWidth={1.8}
                      />
                      <Input
                        ref={passwordInputRef}
                        id={`${formId}-password`}
                        name="fy-login-password"
                        type="text"
                        aria-required="true"
                        aria-invalid={Boolean(fieldErrors.password)}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        placeholder="Enter password"
                        value={password}
                        onCopy={(e) => {
                          if (!showPassword) e.preventDefault();
                        }}
                        onCut={(e) => {
                          if (!showPassword) e.preventDefault();
                        }}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          clearFieldError("password");
                        }}
                        className={`${innerInputCls} pr-2 ${!showPassword ? "fy-masked-secret" : ""}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="fy-focus ml-1 inline-flex size-8 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" strokeWidth={1.85} />
                        ) : (
                          <Eye className="size-4" strokeWidth={1.85} />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password &&
                    fieldErrors.password !==
                      "Invalid Email ID / Emp Code or password." ? (
                      <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">
                        {fieldErrors.password}
                      </p>
                    ) : null}
                  </div>

                  {showHelp ? (
                    <div className="rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground">
                      Ask your workspace <strong className="text-foreground">Admin</strong> to
                      create or update your account in{" "}
                      <strong className="text-foreground">Users</strong>.
                    </div>
                  ) : null}

                  {error ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--fy-rose)]"
                    >
                      {error}
                    </p>
                  ) : null}

                  <Button
                    type="button"
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="fy-primary fy-focus h-11 w-full gap-2 rounded-xl border-0 text-[14.5px] font-semibold text-[#f2f8f4] shadow-[0_6px_18px_-6px_color-mix(in_srgb,var(--fy-950)_55%,transparent)] disabled:opacity-70"
                  >
                    {submitting ? "Signing in..." : "Sign in"}
                    <ArrowRight className="size-4" strokeWidth={2.1} />
                  </Button>
                </div>
              </CardContent>
              </div>
            </div>
          </Card>
        </motion.div>
      </main>
    </div>
  );
}
