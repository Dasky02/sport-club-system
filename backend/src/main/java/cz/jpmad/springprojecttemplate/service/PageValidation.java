package cz.jpmad.springprojecttemplate.service;

import cz.jpmad.springprojecttemplate.api.ApiException;

public final class PageValidation {
    private PageValidation() {}

    public static void validatePage(int page, int size) {
        if (page < 0) {
            throw ApiException.invalidField("page", "Stránka nesmí být záporná.");
        }
        if (size < 1 || size > 100) {
            throw ApiException.invalidField("size", "Velikost stránky musí být 1–100.");
        }
    }
}
