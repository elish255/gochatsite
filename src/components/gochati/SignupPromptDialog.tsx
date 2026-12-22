import { ArrowRight, Mail, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useActivationFee } from "@/lib/use-activation-fee";

export function SignupPromptDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { amount: activationFee, isLoading, retry } = useActivationFee(open);
  const amount = activationFee?.toLocaleString("en-US");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="bg-overlay/75 backdrop-blur-md"
        className="w-[calc(100%-2rem)] max-w-md gap-0 rounded-[2rem] border-primary/25 bg-card p-6 text-card-foreground shadow-2xl sm:p-8"
      >
        <div className="mb-5 flex size-14 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
          <Mail className="size-6" aria-hidden="true" />
        </div>
        <p className="text-left text-[0.7rem] font-black tracking-[0.22em] text-primary">
          KABLA YA KUENDELEA
        </p>
        <DialogTitle className="sr-only">Kabla ya kuendelea na usajili</DialogTitle>
        <DialogDescription className="mt-3 text-left text-sm leading-relaxed text-muted-foreground">
          Ili kujisajili na kuanza kulipwa kwa kuwafundisha wazungu Kiswahili, unahitaji kuwa na
          mtaji wa kuanzia wa:
        </DialogDescription>
        <div className="mt-5 rounded-[1.5rem] border border-primary/30 bg-primary/5 px-5 py-4 text-left">
          <p className="text-[0.68rem] font-black tracking-[0.18em] text-primary">
            MTAJI UNAOHITAJIKA
          </p>
          <div className="mt-1 flex items-end gap-2">
            <span className="mb-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[0.65rem] font-black tracking-wider text-primary">
              TSH
            </span>
            {amount ? (
              <strong
                className="text-4xl font-black leading-none tracking-tight text-foreground"
                aria-live="polite"
              >
                {amount}
              </strong>
            ) : isLoading ? (
              <span role="status" className="text-sm text-muted-foreground">
                Inapakia ada ya sasa...
              </span>
            ) : (
              <span role="alert" className="text-sm text-muted-foreground">
                Kiasi hakipatikani.{" "}
                <button
                  type="button"
                  onClick={() => void retry()}
                  className="font-semibold text-primary underline"
                >
                  Jaribu tena
                </button>
              </span>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-border bg-secondary/60 p-4 text-left">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-muted-foreground">
            Hakikisha una kiasi hiki tayari kabla ya kuendelea na hatua za usajili.
          </p>
        </div>
        <a
          href="/register"
          className="grad-brand mt-5 flex min-h-16 w-full items-center justify-between rounded-2xl px-5 py-3 text-left text-sm font-black tracking-[0.12em] text-on-color shadow-lg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99]"
        >
          <span>
            JISAJILI SASA
            <span className="mt-1 block text-[0.68rem] font-medium tracking-normal text-on-color/80">
              Endelea kwenye fomu ya usajili
            </span>
          </span>
          <span className="flex size-10 items-center justify-center rounded-full bg-on-color/15">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </a>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="mt-3 min-h-10 w-full text-center text-sm font-medium text-muted-foreground transition hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Rudi nyuma
        </button>
      </DialogContent>
    </Dialog>
  );
}
