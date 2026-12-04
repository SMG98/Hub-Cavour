import { ActionForm, SubmitButton, TextArea, TextField } from "@/components/form";
import type { FormState } from "@/lib/form-state";

export function CustomerForm({
  action,
  defaults = {},
  submitLabel,
  showNext = false,
}: {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  defaults?: Record<string, string | number | null | undefined>;
  submitLabel: string;
  showNext?: boolean;
}) {
  return (
    <ActionForm action={action} defaults={defaults} className="card space-y-4 p-5">
      {defaults.id != null && <input type="hidden" name="id" value={String(defaults.id)} />}
      <TextField name="name" label="Nome do cliente" required autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="birthDate" label="Data de nascimento" type="date" />
        <TextField name="company" label="Empresa onde trabalha" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="phone" label="WhatsApp ou telefone" type="tel" placeholder="(11) 90000-0000" />
        <TextField name="instagram" label="Instagram" placeholder="@cliente" />
      </div>
      <TextField name="email" label="E-mail" type="email" />
      <TextArea name="address" label="Endereço" hint="Rua, número, complemento, bairro, cidade, CEP." />
      <TextArea name="notes" label="Observações" hint="Ex.: número do sapato, cores preferidas, como conheceu a Cavour." />
      {showNext && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="next" value="pedido" className="h-4 w-4" />
          Em seguida, lançar um pedido para este cliente
        </label>
      )}
      <SubmitButton>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
