package cz.jpmad.springprojecttemplate.service.person;

import cz.jpmad.springprojecttemplate.api.ApiException;

public final class Phone {
    private Phone() {}

    public static String normalize(String input) {
        if (input == null) return null;
        String phone = input.replace(" ", "").replace("\u00a0", "").replace("\u202f", "");
        if (phone.isEmpty()) return null;
        if (!phone.matches("[+][1-9][0-9]{6,14}") || (phone.startsWith("+420") && phone.length() != 13))
            throw ApiException.invalidField("phone", "Zadejte + a předvolbu země. Po +420 následuje 9 číslic. Na rozmístění mezer nezáleží.");
        return phone;
    }
}
