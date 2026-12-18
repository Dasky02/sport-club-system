const paths = {
  home: "M3 10.5 12 3l9 7.5V21H3zM9 21v-7h6v7",
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 4h2m3 0h2m-7 4h2",
  bell: "M18 8a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 20a2 2 0 0 0 4 0",
  chat: "M4 5h16v12H9l-5 4V5m4 5h8m-8 3h5",
  wallet: "M20 8V5H6a3 3 0 0 0 0 6h15v9H6a3 3 0 0 1-3-3V8m18 6h-5v3h5",
  team: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-6-8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-4a4 4 0 0 1 0 8",
  settings: "M4 6h5m4 0h7M4 12h10m4 0h2M4 18h3m4 0h9M9 4v4m5 2v4m-7 2v4",
  person: "M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2m-4-14a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  field: "M2 5h20v14H2zM12 5v14M2 9h3v6H2m20-6h-3v6h3m-4-3a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  logout: "M10 17v3H4V4h6v3m5 1 4 4-4 4m4-4H8",
  check: "m5 12 4 4L19 6",
  error: "M12 8v4m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z",
  chevron: "m9 6 6 6-6 6",
  chevronDown: "m6 9 6 6 6-6",
  pencil: "m15 5 4 4M4 20l5-1 11-11a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0L5 15l-1 5Z",
  plus: "M12 5v14M5 12h14",
  search: "M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
  send: "m3 4 18 8-18 8 4-8-4-8Zm4 8h14",
  back: "m12 6-6 6 6 6m-6-6h14",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-13-3a3 3 0 1 1 4.7 2.5c-1.1.7-1.7 1.4-1.7 2.5m0 3h.01",
} as const;

export type ClubIconName = keyof typeof paths;

export function ClubIcon({ name }: { name: ClubIconName }) {
  return (
    <svg className="club-icon" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
