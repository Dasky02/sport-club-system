export const passwordLengthHint = "Alespoň 6 znaků.";

export function passwordLengthError(password: string): string | undefined {
  if (new TextEncoder().encode(password).length > 72) {
    return "Heslo je příliš dlouhé. Zkraťte ho o několik znaků a zkuste to znovu.";
  }
}
