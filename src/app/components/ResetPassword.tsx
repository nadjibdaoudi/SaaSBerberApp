import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, CheckCircle2, ArrowLeft } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { supabase } from "../../lib/supabase";
import { useI18n } from "../../i18n";

interface ResetPasswordProps {
  onDone: () => void;
  onCancel: () => void;
}

export function ResetPassword({ onDone, onCancel }: ResetPasswordProps) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError(t("The password must be at least 6 characters long."));
      return;
    }
    if (password !== confirm) {
      setError(t("The two passwords do not match."));
      return;
    }

    try {
      setBusy(true);
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setDone(true);
      // Remove the recovery tokens from the URL so a refresh does not re-open this screen.
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (err: any) {
      const message: string = err?.message || t("Could not update the password.");
      if (message.toLowerCase().includes("session")) {
        setError(t("This reset link has expired or was already used. Request a new one."));
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 text-white flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-md border-emerald-500/20 bg-slate-900/75 backdrop-blur-xl shadow-2xl rounded-2xl">
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-medium">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{t("New Password")}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{t("Choose a new password")}</h1>
            <p className="text-sm text-emerald-200/70">
              {t("Set a new password for your Barber Hub account, then sign in with it.")}
            </p>
          </div>

          {done ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-100 text-sm flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
                <span>{t("Password updated successfully. You can continue to your workspace.")}</span>
              </div>
              <Button
                type="button"
                onClick={onDone}
                className="w-full h-12 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold rounded-xl"
              >
                {t("Continue")}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-sm">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="new-password" className="text-xs font-semibold text-emerald-100">
                  {t("New password")}
                </Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("At least 6 characters")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                  required
                  minLength={6}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password" className="text-xs font-semibold text-emerald-100">
                  {t("Confirm password")}
                </Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("Repeat the password")}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="bg-slate-800/70 border-emerald-500/25 focus:border-emerald-400 text-white placeholder:text-slate-500 rounded-xl"
                  required
                  minLength={6}
                />
              </div>

              <Button
                type="submit"
                disabled={busy}
                className="w-full h-12 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold rounded-xl"
              >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : t("Update password")}
              </Button>
            </form>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="w-full flex items-center justify-center gap-2 text-xs text-emerald-300/70 hover:text-emerald-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t("Back to sign in")}
          </button>
        </div>
      </Card>
    </div>
  );
}
