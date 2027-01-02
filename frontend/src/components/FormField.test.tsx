import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { FormField } from "./FormField";
import { SelectField } from "./club/Fields";

it("propojí popisky, původní popis, nápovědu a chyby samostatně pro každé pole", () => {
  render(<>
    <p id="external">Společný popis</p>
    <FormField name="phone" label="Telefon" type="tel" aria-describedby="external" hint="Kontakt" error="Chyba čísla" />
    <SelectField name="team" label="Tým" aria-describedby="external" hint="Výběr" error="Chybí tým" disabled>
      <option>Hosté</option>
    </SelectField>
  </>);
  const phone = screen.getByLabelText("Telefon");
  const team = screen.getByLabelText("Tým");
  expect(phone.id).not.toBe(team.id);
  expect(phone).toHaveAccessibleDescription("Společný popis Kontakt Chyba čísla");
  expect(team).toHaveAccessibleDescription("Společný popis Výběr Chybí tým");
  expect(phone).toBeInvalid();
  expect(team).toBeDisabled();
  expect(phone).toHaveAttribute("placeholder");
});
