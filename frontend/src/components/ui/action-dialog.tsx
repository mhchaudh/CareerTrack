import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function ActionDialog({ label, title = label, description, submit = "Save", onSave, children, destructive = false, disabled = false }: {
  label: string;
  title?: string;
  description: string;
  submit?: string;
  onSave: (data: FormData) => Promise<void>;
  children?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      await onSave(data);
      setOpen(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the changes.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (pending) return;
      setError("");
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button disabled={disabled} variant={destructive ? "ghost" : "secondary"} size="small" className={destructive ? "text-destructive" : undefined}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-9">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form className="mt-5 space-y-4" onSubmit={submitForm}>
          {children && <fieldset disabled={pending} className="space-y-3">{children}</fieldset>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending} className={destructive ? "bg-destructive text-white hover:bg-destructive/85" : undefined}>
              {pending ? "Working…" : submit}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
