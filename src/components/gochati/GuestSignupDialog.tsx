import { useState } from "react";
import { ArrowRight, Check, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SignupPromptDialog } from "./SignupPromptDialog";

const benefits = [
  "Uendelee kuchat na wageni wanaotaka kujifunza Kiswahili.",
  "Uanze kulipwa kwa kila mazungumzo unayofanya.",
  "Upate huduma zote za GOCHATI.",
];

export function GuestSignupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [signupPromptOpen, setSignupPromptOpen] = useState(false);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] gap-0 overflow-y-auto rounded-[2rem] border-primary/30 bg-card p-6 text-center sm:max-w-sm sm:p-7">
          <div className="grad-brand mx-auto flex size-16 items-center justify-center rounded-2xl text-on-color shadow-lg">
            <Lock className="size-7" aria-hidden="true" />
          </div>
          <DialogTitle className="mt-5 text-balance text-2xl font-black leading-tight">
            Endelea Kuchat <span className="block text-primary">na Kulipwa</span>
          </DialogTitle>
          <DialogDescription className="mt-3 text-pretty text-sm leading-relaxed text-muted-foreground">
            Umefikia mwisho wa mazungumzo ya bure. Jisajili bila malipo ili uendelee kuchat na
            wageni. Kama tayari una akaunti, ingia kuendelea.
          </DialogDescription>
          <ul className="mt-5 flex flex-col gap-3 text-left text-sm leading-relaxed">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              setSignupPromptOpen(true);
            }}
            className="grad-brand mt-6 flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-extrabold tracking-widest text-on-color shadow-lg transition active:scale-95"
          >
            JISAJILI SASA <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <a
            href="/login"
            className="mt-3 flex w-full items-center justify-center rounded-full border border-border bg-background px-5 py-3 text-sm font-bold text-foreground transition hover:bg-muted"
          >
            Tayari una akaunti? Ingia
          </a>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="mt-3 py-1 text-sm text-muted-foreground"
          >
            Funga
          </button>
        </DialogContent>
      </Dialog>
      <SignupPromptDialog open={signupPromptOpen} onOpenChange={setSignupPromptOpen} />
    </>
  );
}
