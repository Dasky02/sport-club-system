import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { completeUser, userContext } from "@/test/fixtures";
import type { UserResponse } from "@/api/types";
import { getUnreadMessages } from "@/api/conversations";
import { getUnreadCount } from "@/api/events";
import { refreshBadge } from "./useInboxRefresh";
import { SiteHeader } from "./SiteHeader";

let user: UserResponse | null = completeUser;
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/calendar" }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ initialized: true, user, context: userContext }) }));
vi.mock("@/api/events", () => ({ getUnreadCount: vi.fn() }));
vi.mock("@/api/conversations", () => ({ getUnreadMessages: vi.fn() }));
afterEach(() => { vi.useRealTimers(); user = completeUser; });

it("aktualizuje nezávislé odznaky a zahodí pozdní odpověď předchozího účtu", async () => {
  vi.useFakeTimers();
  vi.mocked(getUnreadCount).mockResolvedValue(0);
  vi.mocked(getUnreadMessages).mockResolvedValue(2);
  const view = render(<SiteHeader />);
  await act(async () => {});
  fireEvent.click(screen.getByRole("button", { name: "Menu" }));
  expect(screen.getByRole("link", { name: "Oznámení" })).toBeVisible();
  expect(screen.getByRole("link", { name: /Zprávy.*Nepřečteno 2/ })).toBeVisible();
  vi.mocked(getUnreadCount).mockResolvedValueOnce(3);
  await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
  expect(screen.getByRole("link", { name: /Oznámení.*Nepřečteno 3/ })).toBeVisible();
  await act(async () => refreshBadge("notifications"));
  expect(screen.getByRole("link", { name: "Oznámení" })).toBeVisible();

  const late = Promise.withResolvers<number>();
  vi.mocked(getUnreadCount).mockReturnValueOnce(late.promise);
  await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
  user = { ...completeUser, id: "another", accountType: "CHILD" };
  vi.mocked(getUnreadMessages).mockResolvedValue(0);
  await act(async () => view.rerender(<SiteHeader />));
  await act(async () => late.resolve(42));
  expect(screen.getByRole("link", { name: "Oznámení" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Zprávy" })).toBeVisible();
  user = null;
  view.rerender(<SiteHeader />);
  expect(screen.queryByRole("link", { name: /Oznámení|Zprávy/ })).toBeNull();
});
