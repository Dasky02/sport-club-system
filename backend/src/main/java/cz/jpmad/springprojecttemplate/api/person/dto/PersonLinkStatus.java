package cz.jpmad.springprojecttemplate.api.person.dto;

import cz.jpmad.springprojecttemplate.model.user.enums.PersonLinkRequestState;

public record PersonLinkStatus(boolean linked, PersonLinkRequestState requestState) {}
