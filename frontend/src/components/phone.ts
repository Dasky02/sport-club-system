export const phoneHelp = "Zadejte + a předvolbu země. Na rozdělení číslic do skupin nezáleží. Číslo můžete napsat jako +420777122536, +420 777 122 536 nebo +420 777 12 25 36.";

export function normalizePhone(value: string) {
  return value.replace(/[ \u00a0\u202f]/g, "") || null;
}

export function phoneError(phone?: string | null) {
  if (phone == null) return;
  if (!/^\+[1-9][0-9]{6,14}$/.test(phone))
    return "Zadejte + a předvolbu země, například +420 777 12 25 36. Použijte jen číslice a mezery.";
  if (phone.startsWith("+420") && phone.length !== 13)
    return "Za předvolbou +420 musí být 9 číslic. Na rozmístění mezer nezáleží.";
}
