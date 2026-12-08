package cz.jpmad.springprojecttemplate.service.team;

import static cz.jpmad.springprojecttemplate.service.PageValidation.validatePage;

import cz.jpmad.springprojecttemplate.api.ApiException;
import cz.jpmad.springprojecttemplate.api.team.dto.TeamDtos.*;
import cz.jpmad.springprojecttemplate.repository.AuditRepository;
import cz.jpmad.springprojecttemplate.repository.TeamDomainRepository;
import cz.jpmad.springprojecttemplate.repository.TeamMembershipRepository;
import cz.jpmad.springprojecttemplate.service.user.ClubAccessService;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

@Service
@Transactional
@RequiredArgsConstructor
public class TeamMembershipService {
    private final ClubAccessService access;
    private final TeamDomainRepository teams;
    private final TeamMembershipRepository memberships;
    private final AuditRepository audit;
    private final Clock clock;

    private void conflict(String code, String message) {
        throw new ApiException(HttpStatus.CONFLICT, code, message);
    }

    private TeamSeasonResponse membershipTeam(UUID id) {
        var ts = teams.teamSeason(id);
        if (ts.archived()) {
            conflict("CONFIGURATION_LOCKED", "Sezóna je archivovaná.");
        }
        if (!ts.isClubTeam()) {
            conflict("STATE_CONFLICT", "Externí tým nemůže mít interní členství.");
        }
        return ts;
    }

    private void interval(TeamSeasonResponse ts, LocalDate from, LocalDate to) {
        if (from == null || from.isBefore(ts.startsOn()) || !from.isBefore(ts.endsOn())) {
            throw ApiException.invalidField("validFrom", "Začátek musí ležet v sezóně.");
        }
        if (to != null && (!to.isAfter(from) || to.isAfter(ts.endsOn()))) {
            throw ApiException.invalidField(
                    "validTo", "Konec musí následovat po začátku a nepřesáhnout sezónu.");
        }
    }

    public Page<PlayerMembershipResponse> playerMemberships(
            UUID actor, UUID ts, int page, int size) {
        access.requireAdminForRead(actor);
        teams.teamSeason(ts);
        validatePage(page, size);
        return memberships.playerMemberships(ts, page, size);
    }

    public Page<CoachMembershipResponse> coachMemberships(UUID actor, UUID ts, int page, int size) {
        access.requireAdminForRead(actor);
        teams.teamSeason(ts);
        validatePage(page, size);
        return memberships.coachMemberships(ts, page, size);
    }

    public PlayerMembershipResponse createPlayerMembership(
            UUID actor, UUID ts, PlayerMembershipRequest r) {
        access.requireAdminForWrite(actor);
        var team = membershipTeam(ts);
        teams.player(r.playerId());
        interval(team, r.validFrom(), r.validTo());
        UUID id = UUID.randomUUID();
        if (memberships.playerOverlap(ts, r.playerId(), id, r.validFrom(), r.validTo())) {
            conflict("MEMBERSHIP_OVERLAP", "Členství se překrývá se stávajícím intervalem.");
        }
        memberships.insertPlayerMembership(id, ts, r.playerId(), r.validFrom(), r.validTo());
        audit.record(actor, "PLAYER_MEMBERSHIP_CREATED", "player_team_memberships", id);
        return memberships.playerMembership(id);
    }

    public CoachMembershipResponse createCoachMembership(
            UUID actor, UUID ts, CoachMembershipRequest r) {
        access.requireAdminForWrite(actor);
        var team = membershipTeam(ts);
        interval(team, r.validFrom(), r.validTo());
        if (!memberships.eligibleCoach(r.coachUserId())) {
            conflict("STATE_CONFLICT", "Účet nelze přiřadit jako trenéra.");
        }
        UUID id = UUID.randomUUID();
        if (memberships.coachOverlap(ts, r.coachUserId(), id, r.validFrom(), r.validTo())) {
            conflict("MEMBERSHIP_OVERLAP", "Přiřazení se překrývá se stávajícím intervalem.");
        }
        memberships.insertCoachMembership(id, ts, r.coachUserId(), r.validFrom(), r.validTo());
        audit.record(actor, "COACH_MEMBERSHIP_CREATED", "coach_team_memberships", id);
        return memberships.coachMembership(id);
    }

    public PlayerMembershipResponse updatePlayerMembership(UUID actor, UUID id, MembershipPatch r) {
        access.requireAdminForWrite(actor);
        var old = memberships.playerMembership(id);
        var team = membershipTeam(old.teamSeasonId());
        interval(team, r.validFrom(), r.validTo());
        if (memberships.playerOverlap(
                old.teamSeasonId(), old.playerId(), id, r.validFrom(), r.validTo())) {
            conflict("MEMBERSHIP_OVERLAP", "Členství se překrývá se stávajícím intervalem.");
        }
        if (memberships.blocksMembershipChange(
                id,
                old.teamSeasonId(),
                old.playerId(),
                r.validFrom(),
                r.validTo(),
                clock.instant().atOffset(ZoneOffset.UTC))) {
            conflict(
                    "EVENT_MEMBERSHIP_CONFLICT",
                    "Nejprve vyřaďte hráče z dotčených budoucích akcí.");
        }
        memberships.updatePlayerMembership(id, r.validFrom(), r.validTo());
        audit.record(actor, "PLAYER_MEMBERSHIP_UPDATED", "player_team_memberships", id);
        return memberships.playerMembership(id);
    }

    public CoachMembershipResponse updateCoachMembership(UUID actor, UUID id, MembershipPatch r) {
        access.requireAdminForWrite(actor);
        var old = memberships.coachMembership(id);
        var team = membershipTeam(old.teamSeasonId());
        interval(team, r.validFrom(), r.validTo());
        if (!memberships.eligibleCoach(old.coachUserId())) {
            conflict("STATE_CONFLICT", "Účet nelze přiřadit jako trenéra.");
        }
        if (memberships.coachOverlap(
                old.teamSeasonId(), old.coachUserId(), id, r.validFrom(), r.validTo())) {
            conflict("MEMBERSHIP_OVERLAP", "Přiřazení se překrývá se stávajícím intervalem.");
        }
        memberships.updateCoachMembership(id, r.validFrom(), r.validTo());
        audit.record(actor, "COACH_MEMBERSHIP_UPDATED", "coach_team_memberships", id);
        return memberships.coachMembership(id);
    }

    public Page<CoachCandidateResponse> coachCandidates(UUID actor, int page, int size) {
        access.requireAdminForRead(actor);
        validatePage(page, size);
        return memberships.coachCandidates(page, size);
    }
}
