export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  ok?: string;
  /** Muda a cada resposta para remontar o formulário com os valores enviados. */
  nonce?: number;
};

export const initialFormState: FormState = {};
