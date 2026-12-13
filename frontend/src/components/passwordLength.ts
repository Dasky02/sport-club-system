export const passwordLengthHint = "Alespoň 6 znaků.";

export function passwordLengthError(password: string, isNew = true): string | undefined {
  // Existing passwords used UTF-16 length. Only new passwords must have six code points.
  if (isNew && Array.from(password).length < 6) return "Heslo musí mít alespoň 6 znaků.";
  if (new TextEncoder().encode(password).length > 72) {
    return "Heslo je příliš dlouhé. Zkraťte ho o několik znaků a zkuste to znovu.";
  }
}
